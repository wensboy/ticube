package serviceQuestionTypeImpl

import (
	"fmt"
	"log/slog"
	"strings"
	"sync"

	domainContext "github.com/wensboy/ticube/backend/domain/context"
	domainEngine "github.com/wensboy/ticube/backend/domain/engine"
	engineSetting "github.com/wensboy/ticube/backend/domain/engine/setting"
	engineStore "github.com/wensboy/ticube/backend/domain/engine/store"
	domainService "github.com/wensboy/ticube/backend/domain/service"
	serviceQuestionType "github.com/wensboy/ticube/backend/domain/service/biz/questiontype"
	"github.com/wensboy/ticube/backend/internal/cast"
	interError "github.com/wensboy/ticube/backend/internal/error"
)

var (
	_ domainService.Service      = (*QuestionTypeService)(nil)
	_ serviceQuestionType.Client = (*QuestionTypeService)(nil)
)

// QuestionTypeService manages the user owned question type rows and maps the configured internal types into the list
// when the enableInternal setting is on.
type QuestionTypeService struct {
	mu       sync.RWMutex
	store    engineStore.DBStore
	setting  engineSetting.Client
	internal []serviceQuestionType.InternalQuestionTypeConfig
}

// NewQuestionTypeService builds an uninitialised service.
func NewQuestionTypeService() *QuestionTypeService {
	return &QuestionTypeService{}
}

// Group implements domainService.Service.
func (s *QuestionTypeService) Group() string { return domainService.GroupQuestionType }

// Deps implements domainService.Service: rows live in the shared database store and the enableInternal switch is read
// from the setting engine.
func (s *QuestionTypeService) Deps() []string {
	return []string{domainEngine.StoreDb, domainEngine.Setting}
}

// Init resolves the database and configuration the service works from.
//
// The internal list is decoded straight from configContext and the enableInternal switch is resolved on the setting
// engine; neither goes through another service's interface.
func (s *QuestionTypeService) Init(sCtx domainService.ServiceContext) error {
	if sCtx.AppCtx != nil {
		interError.RegisterAll(sCtx.AppCtx.ErrorContext, serviceQuestionType.Errors...)
	}

	engine, found := sCtx.Engines[domainEngine.StoreDb]
	if !found {
		return interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("engine %q is not ready", domainEngine.StoreDb))
	}
	registry, ok := cast.As[engineStore.DbClient](engine)
	if !ok {
		return interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("engine %q is not a database store", domainEngine.StoreDb))
	}

	var cfg domainContext.ConfigContext
	if sCtx.AppCtx != nil {
		cfg = sCtx.AppCtx.ConfigContext
	}
	store, databaseKey, ok := databaseOf(registry, cfg)
	if !ok {
		return interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("database %q is not registered", databaseKey))
	}

	var configured serviceQuestionType.Config
	if cfg != nil {
		configured = domainContext.Decode[serviceQuestionType.Config](cfg, serviceQuestionType.ConfigKey)
	}

	var setting engineSetting.Client
	if settingEngine, found := sCtx.Engines[domainEngine.Setting]; found {
		if instance, castOK := cast.As[engineSetting.Client](settingEngine); castOK {
			setting = instance
		}
	}

	s.mu.Lock()
	s.store = store
	s.setting = setting
	s.internal = configured.Internal
	s.mu.Unlock()

	slog.Default().Warn("question type service ready",
		"group", "questiontype", "database", databaseKey, "internal", len(configured.Internal))
	return nil
}

// Deinit implements domainService.Service. The database and setting engine belong to the runtime.
func (s *QuestionTypeService) Deinit() error { return nil }

// ListQuestionTypes implements serviceQuestionType.Client.
//
// The answer always aggregates the configured internal types and the user's rows in one DTO. The setting only says
// whether the interface shows the internal group, which is why it travels with the list.
func (s *QuestionTypeService) ListQuestionTypes(query serviceQuestionType.QuestionTypeListQueryDto) (serviceQuestionType.QuestionTypeListDto, error) {
	owner, err := requireUID(query.UID)
	if err != nil {
		return serviceQuestionType.QuestionTypeListDto{}, err
	}
	store := s.db()
	if store == nil {
		return serviceQuestionType.QuestionTypeListDto{}, interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing)
	}

	rows, err := s.listQuestionTypeDaos(store, owner)
	if err != nil {
		return serviceQuestionType.QuestionTypeListDto{}, interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing).Wrap(err)
	}
	userKeys := make(map[string]struct{}, len(rows))
	for _, row := range rows {
		userKeys[row.Key] = struct{}{}
	}

	s.mu.RLock()
	internal := make([]serviceQuestionType.InternalQuestionTypeConfig, len(s.internal))
	copy(internal, s.internal)
	s.mu.RUnlock()

	types := make([]serviceQuestionType.QuestionTypeDto, 0, len(internal)+len(rows))
	for _, entry := range internal {
		key := strings.TrimSpace(entry.Key)
		if key == "" {
			continue
		}
		// A user row with the same key overrides the configured entry, so the list never repeats a key.
		if _, overridden := userKeys[key]; overridden {
			continue
		}
		types = append(types, serviceQuestionType.QuestionTypeDto{
			Key:         key,
			Name:        entry.Name,
			Description: entry.Description,
			Icon:        entry.Icon,
			Shortcut:    entry.Shortcut,
			Internal:    true,
		})
	}
	for _, row := range rows {
		types = append(types, dtoOf(row))
	}
	return serviceQuestionType.QuestionTypeListDto{
		QuestionTypes:  types,
		EnableInternal: s.includeInternal(),
	}, nil
}

// CreateQuestionType implements serviceQuestionType.Client.
func (s *QuestionTypeService) CreateQuestionType(input serviceQuestionType.QuestionTypeInputDto) (serviceQuestionType.QuestionTypeDto, error) {
	owner, err := requireUID(input.UID)
	if err != nil {
		return serviceQuestionType.QuestionTypeDto{}, err
	}
	store := s.db()
	if store == nil {
		return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing)
	}

	key := strings.TrimSpace(input.Key)
	name := strings.TrimSpace(input.Name)
	if err := validKey(key); err != nil {
		return serviceQuestionType.QuestionTypeDto{}, err
	}
	if err := validName(name); err != nil {
		return serviceQuestionType.QuestionTypeDto{}, err
	}

	existing, err := s.findQuestionTypeDao(store, owner, key)
	if err != nil {
		return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing).Wrap(err)
	}
	if existing != nil {
		return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyKeyExists).
			Wrap(fmt.Errorf("question type %q is already in use", key))
	}
	if s.includeInternal() && s.isInternalKey(key) {
		return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyKeyExists).
			Wrap(fmt.Errorf("question type %q is already in use", key))
	}

	now := stamp(0)
	row := QuestionTypeDao{
		UID:         owner,
		Icon:        input.Icon,
		Key:         key,
		Name:        name,
		Description: strings.TrimSpace(input.Description),
		Shortcut:    strings.TrimSpace(input.Shortcut),
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	id, err := s.insertQuestionTypeDao(store, row)
	if err != nil {
		return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing).Wrap(err)
	}
	row.ID = id
	return dtoOf(row), nil
}

// UpdateQuestionType implements serviceQuestionType.Client.
func (s *QuestionTypeService) UpdateQuestionType(input serviceQuestionType.QuestionTypeUpdateInputDto) (serviceQuestionType.QuestionTypeDto, error) {
	owner, err := requireUID(input.UID)
	if err != nil {
		return serviceQuestionType.QuestionTypeDto{}, err
	}
	store := s.db()
	if store == nil {
		return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing)
	}

	currentKey := strings.TrimSpace(input.CurrentKey)
	nextKey := strings.TrimSpace(input.Key)
	name := strings.TrimSpace(input.Name)
	if err := validKey(currentKey); err != nil {
		return serviceQuestionType.QuestionTypeDto{}, err
	}
	if err := validKey(nextKey); err != nil {
		return serviceQuestionType.QuestionTypeDto{}, err
	}
	if err := validName(name); err != nil {
		return serviceQuestionType.QuestionTypeDto{}, err
	}

	existing, err := s.findQuestionTypeDao(store, owner, currentKey)
	if err != nil {
		return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing).Wrap(err)
	}
	if existing == nil {
		return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyQuestionTypeNotFound).
			Wrap(fmt.Errorf("question type %q is not in use", currentKey))
	}
	if nextKey != currentKey {
		conflict, err := s.findQuestionTypeDao(store, owner, nextKey)
		if err != nil {
			return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing).Wrap(err)
		}
		if conflict != nil {
			return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyKeyExists).
				Wrap(fmt.Errorf("question type %q is already in use", nextKey))
		}
		if s.includeInternal() && s.isInternalKey(nextKey) {
			return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyKeyExists).
				Wrap(fmt.Errorf("question type %q is already in use", nextKey))
		}
	}

	icon := input.Icon
	if icon == "" {
		// An edit that does not upload a new file keeps the stored mark.
		icon = existing.Icon
	}
	row := *existing
	row.Key = nextKey
	row.Icon = icon
	row.Name = name
	row.Description = strings.TrimSpace(input.Description)
	row.Shortcut = strings.TrimSpace(input.Shortcut)
	row.UpdatedAt = stamp(existing.CreatedAt)
	if err := s.updateQuestionTypeDao(store, owner, currentKey, row); err != nil {
		return serviceQuestionType.QuestionTypeDto{}, interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing).Wrap(err)
	}
	return dtoOf(row), nil
}

// DeleteQuestionType implements serviceQuestionType.Client: a missing key is a no-op, which keeps a repeated removal
// from reporting a row that is already gone.
func (s *QuestionTypeService) DeleteQuestionType(query serviceQuestionType.QuestionTypeQueryDto) error {
	owner, err := requireUID(query.UID)
	if err != nil {
		return err
	}
	store := s.db()
	if store == nil {
		return interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing)
	}
	key := strings.TrimSpace(query.Key)
	if err := validKey(key); err != nil {
		return err
	}
	existing, err := s.findQuestionTypeDao(store, owner, key)
	if err != nil {
		return interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing).Wrap(err)
	}
	if existing == nil {
		return nil
	}
	if err := s.softDeleteQuestionTypeDao(store, owner, key, stamp(existing.CreatedAt)); err != nil {
		return interError.Retrieve(serviceQuestionType.ErrKeyDatabaseMissing).Wrap(err)
	}
	return nil
}

// db answers the configured database store, or nil while Init has not completed.
func (s *QuestionTypeService) db() engineStore.DBStore {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.store
}

// includeInternal reports whether the enableInternal setting maps configured internal types into the list.
func (s *QuestionTypeService) includeInternal() bool {
	s.mu.RLock()
	setting := s.setting
	s.mu.RUnlock()
	if setting == nil {
		return false
	}
	raw, found := setting.Resolve(settingEnableInternalKey)
	if !found {
		return false
	}
	// The setting engine answers the winning contribution wrapped in Entry, so unwrap it before reading the value.
	value := raw
	if entry, ok := cast.As[engineSetting.Entry[any]](raw); ok {
		value = entry.Value
	}
	enabled, ok := cast.As[bool](value)
	return ok && enabled
}

// isInternalKey reports whether key names one of the configured internal types.
func (s *QuestionTypeService) isInternalKey(key string) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, entry := range s.internal {
		if strings.TrimSpace(entry.Key) == key {
			return true
		}
	}
	return false
}

// dtoOf turns one stored row into the shape the interface reads.
func dtoOf(row QuestionTypeDao) serviceQuestionType.QuestionTypeDto {
	return serviceQuestionType.QuestionTypeDto{
		Key:         row.Key,
		Name:        row.Name,
		Description: row.Description,
		Icon:        row.Icon,
		Shortcut:    row.Shortcut,
		Internal:    false,
	}
}
