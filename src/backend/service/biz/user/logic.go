package serviceUserImpl

import (
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"

	domainContext "github.com/wensboy/lightpc/backend/domain/context"
	domainEngine "github.com/wensboy/lightpc/backend/domain/engine"
	engineStore "github.com/wensboy/lightpc/backend/domain/engine/store"
	domainService "github.com/wensboy/lightpc/backend/domain/service"
	serviceUser "github.com/wensboy/lightpc/backend/domain/service/biz/user"
	serviceSession "github.com/wensboy/lightpc/backend/domain/service/session"
	"github.com/wensboy/lightpc/backend/internal/cast"
	interError "github.com/wensboy/lightpc/backend/internal/error"
)

var (
	_ domainService.Service  = (*UserService)(nil)
	_ serviceUser.UserClient = (*UserService)(nil)
)

// UserService reads and writes the account rows the session service created.
//
// The accounts, their profiles and the history were declared by the session migration, so this service shares the
// database entry instead of opening one of its own, and it never decides whether a pair is still signed in: the
// session service owns that question. What is here is the account's own content.
type UserService struct {
	mu    sync.RWMutex
	store engineStore.DBStore
}

// NewUserService builds the service. Init resolves the database the account tables live in.
func NewUserService() *UserService {
	return &UserService{}
}

// Group implements domainService.Service.
func (s *UserService) Group() string { return domainService.GroupUser }

// Deps implements domainService.Service: the accounts are rows of the database the store already opened.
func (s *UserService) Deps() []string { return []string{domainEngine.StoreDb} }

// Init resolves the database the account tables live in.
//
// Resolving here and nothing else is what keeps the service stateless: the pool is already open and migrated by the
// store, so this call only decides which entry the account rows live in.
func (s *UserService) Init(sCtx domainService.ServiceContext) error {
	if sCtx.AppCtx != nil {
		interError.RegisterAll(sCtx.AppCtx.ErrorContext, serviceUser.Errors...)
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	engine, found := sCtx.Engines[domainEngine.StoreDb]
	if !found {
		return interError.Retrieve(serviceUser.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("engine %q is not ready", domainEngine.StoreDb))
	}
	registry, ok := cast.As[engineStore.DbClient](engine)
	if !ok {
		return interError.Retrieve(serviceUser.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("engine %q is not a database store", domainEngine.StoreDb))
	}

	var cfg domainContext.ConfigContext
	if sCtx.AppCtx != nil {
		cfg = sCtx.AppCtx.ConfigContext
	}
	store, key, ok := databaseOf(registry, cfg)
	if !ok {
		return interError.Retrieve(serviceUser.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("database %q is not registered", key))
	}

	s.store = store
	slog.Default().Warn("user service ready", "group", "user", "database", key)
	return nil
}

// Deinit implements domainService.Service.
//
// The database belongs to the store, so there is nothing to release here.
func (s *UserService) Deinit() error {
	return nil
}

// Profile implements serviceUser.UserClient.
func (s *UserService) Profile(auth serviceSession.AuthMetaDto) (serviceUser.UserProfileDto, error) {
	if err := requirePair(auth); err != nil {
		return serviceUser.UserProfileDto{}, err
	}
	store := s.db()
	if store == nil {
		return serviceUser.UserProfileDto{}, interError.Retrieve(serviceUser.ErrKeyDatabaseMissing)
	}

	account, err := s.findAccountByUID(store, auth)
	if err != nil {
		return serviceUser.UserProfileDto{}, err
	}
	if account == nil {
		return serviceUser.UserProfileDto{}, interError.Retrieve(serviceUser.ErrKeyNotAuthenticated)
	}
	profile, err := s.findProfile(store, auth.UID)
	if err != nil {
		return serviceUser.UserProfileDto{}, err
	}
	if profile == nil {
		return serviceUser.UserProfileDto{}, interError.Retrieve(serviceUser.ErrKeyProfileMissing)
	}

	return serviceUser.UserProfileDto{
		UID:       account.UID,
		Uname:     account.Uname,
		Account:   account.Account,
		Nickname:  profile.Nickname,
		Phone:     profile.Phone,
		Email:     profile.Email,
		Avatar:    profile.Avatar,
		Gender:    profile.Gender,
		Signature: profile.Signature,
	}, nil
}

// SaveProfile implements serviceUser.UserClient.
//
// The answer is built from the input rather than read back: the write just stored those exact values, so a second
// query would only confirm what the transaction already committed.
func (s *UserService) SaveProfile(auth serviceSession.AuthMetaDto, input serviceUser.UserProfileInputDto) (serviceUser.UserProfileDto, error) {
	if err := requirePair(auth); err != nil {
		return serviceUser.UserProfileDto{}, err
	}
	store := s.db()
	if store == nil {
		return serviceUser.UserProfileDto{}, interError.Retrieve(serviceUser.ErrKeyDatabaseMissing)
	}

	// uname carries a check constraint of its own, so a blank name is refused here with a message the form can show
	// instead of surfacing as a failed write.
	input.Uname = strings.TrimSpace(input.Uname)
	if input.Uname == "" {
		return serviceUser.UserProfileDto{}, interError.Retrieve(serviceUser.ErrKeyInvalidInput).
			Wrap(errors.New("uname is blank"))
	}
	if _, ok := allowedGenders[input.Gender]; !ok {
		return serviceUser.UserProfileDto{}, interError.Retrieve(serviceUser.ErrKeyInvalidInput).
			Wrap(fmt.Errorf("gender %q is not one of the allowed values", input.Gender))
	}
	if len([]rune(input.Signature)) > maxSignatureLength {
		return serviceUser.UserProfileDto{}, interError.Retrieve(serviceUser.ErrKeyInvalidInput).
			Wrap(fmt.Errorf("signature is longer than %d characters", maxSignatureLength))
	}

	account, err := s.findAccountByUID(store, auth)
	if err != nil {
		return serviceUser.UserProfileDto{}, err
	}
	if account == nil {
		return serviceUser.UserProfileDto{}, interError.Retrieve(serviceUser.ErrKeyNotAuthenticated)
	}
	if err := s.saveProfile(store, auth.UID, input); err != nil {
		return serviceUser.UserProfileDto{}, err
	}

	return serviceUser.UserProfileDto{
		UID:       auth.UID,
		Uname:     input.Uname,
		Account:   auth.Account,
		Nickname:  input.Nickname,
		Phone:     input.Phone,
		Email:     input.Email,
		Avatar:    input.Avatar,
		Gender:    input.Gender,
		Signature: input.Signature,
	}, nil
}

// ChangePassword implements serviceUser.UserClient.
//
// The current password is checked before anything is written: a session that is still open is not proof of knowing
// the password, so the form asks for both.
func (s *UserService) ChangePassword(auth serviceSession.AuthMetaDto, input serviceUser.UserPasswordInputDto) error {
	if err := requirePair(auth); err != nil {
		return err
	}
	store := s.db()
	if store == nil {
		return interError.Retrieve(serviceUser.ErrKeyDatabaseMissing)
	}

	if input.OldPassword == "" || len([]rune(input.NewPassword)) < minPasswordLength {
		return interError.Retrieve(serviceUser.ErrKeyInvalidInput).
			Wrap(fmt.Errorf("replacement password must be at least %d characters", minPasswordLength))
	}

	account, err := s.findAccountByUID(store, auth)
	if err != nil {
		return err
	}
	if account == nil {
		return interError.Retrieve(serviceUser.ErrKeyNotAuthenticated)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(account.Password), []byte(input.OldPassword)); err != nil {
		return interError.Retrieve(serviceUser.ErrKeyPasswordMismatch)
	}

	hashed, err := bcrypt.GenerateFromPassword([]byte(input.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		return err
	}
	if err := s.savePassword(store, auth.UID, string(hashed)); err != nil {
		return err
	}

	slog.Default().Warn("user password changed", "group", "user", "pair", pairOf(auth))
	return nil
}

// SessionRecords implements serviceUser.UserClient.
func (s *UserService) SessionRecords(auth serviceSession.AuthMetaDto, input serviceUser.UserSessionRecordsInputDto) ([]serviceUser.UserSessionRecordDto, error) {
	if err := requirePair(auth); err != nil {
		return nil, err
	}
	store := s.db()
	if store == nil {
		return nil, interError.Retrieve(serviceUser.ErrKeyDatabaseMissing)
	}

	limit := input.Limit
	if limit <= 0 {
		limit = defaultRecordLimit
	}
	if limit > maxRecordLimit {
		limit = maxRecordLimit
	}

	rows, err := s.sessionRecords(store, auth, limit)
	if err != nil {
		return nil, err
	}
	// The numbering belongs to the account, not to the table: the first row a person ever produced is 1, whatever the
	// auto increment handed out. Counting the whole history first is what lets a window of the newest rows still carry
	// the numbers those rows hold in that history.
	total, err := s.countSessions(store, auth)
	if err != nil {
		return nil, err
	}

	records := make([]serviceUser.UserSessionRecordDto, 0, len(rows))
	for index, row := range rows {
		action := ""
		if row.Action.Valid {
			action = row.Action.String
		}
		records = append(records, serviceUser.UserSessionRecordDto{
			ID:     total - int64(index),
			Action: action,
			Time:   instantOf(row.CreatedAt).Format(timeLayout),
		})
	}
	return records, nil
}

// OnlineAnalysis implements serviceUser.UserClient.
//
// Every day of the year is answered, including the ones still ahead: the heatmap draws a calendar, so a missing day
// would collapse the grid rather than show an empty cell. The total is the same rows counted once, so the footer and
// the grid can never disagree.
func (s *UserService) OnlineAnalysis(auth serviceSession.AuthMetaDto, input serviceUser.UserOnlineAnalysisInputDto) (serviceUser.UserOnlineAnalysisDto, error) {
	if err := requirePair(auth); err != nil {
		return serviceUser.UserOnlineAnalysisDto{}, err
	}
	store := s.db()
	if store == nil {
		return serviceUser.UserOnlineAnalysisDto{}, interError.Retrieve(serviceUser.ErrKeyDatabaseMissing)
	}

	year := input.Year
	if year <= 0 {
		year = time.Now().Year()
	}

	from, to := yearWindow(year)
	instants, err := s.signInInstants(store, auth, from, to)
	if err != nil {
		return serviceUser.UserOnlineAnalysisDto{}, err
	}

	counts := make(map[string]int64, len(instants))
	for _, instant := range instants {
		counts[instantOf(instant).Format(dateLayout)]++
	}

	days := make([]serviceUser.UserOnlineDayDto, 0, 366)
	for cursor := time.Date(year, time.January, 1, 0, 0, 0, 0, time.Local); cursor.Unix() < to; cursor = cursor.AddDate(0, 0, 1) {
		key := cursor.Format(dateLayout)
		days = append(days, serviceUser.UserOnlineDayDto{Date: key, Count: counts[key]})
	}
	return serviceUser.UserOnlineAnalysisDto{Total: int64(len(instants)), Days: days}, nil
}

// requirePair refuses a call that carries no identifier at all.
//
// It is not a sign in check: a pair that no longer matches a live row is caught by the account lookup, which reports
// the same key with the reason in its own query.
func requirePair(auth serviceSession.AuthMetaDto) error {
	if auth.UID == "" || auth.Account == "" {
		return interError.Retrieve(serviceUser.ErrKeyNotAuthenticated)
	}
	return nil
}
