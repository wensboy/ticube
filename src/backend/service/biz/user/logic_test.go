package serviceUserImpl_test

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/jmoiron/sqlx"
	"golang.org/x/crypto/bcrypt"

	domainEngine "github.com/wensboy/lightpc/backend/domain/engine"
	engineStore "github.com/wensboy/lightpc/backend/domain/engine/store"
	domainService "github.com/wensboy/lightpc/backend/domain/service"
	serviceUser "github.com/wensboy/lightpc/backend/domain/service/biz/user"
	serviceSession "github.com/wensboy/lightpc/backend/domain/service/session"
	engineStoreImpl "github.com/wensboy/lightpc/backend/engine/store"
	interError "github.com/wensboy/lightpc/backend/internal/error"
	serviceUserImpl "github.com/wensboy/lightpc/backend/service/biz/user"
)

// The migration lives next to the data directory rather than in this package: the test applies the very file the
// application does, so a column the service reads but the migration does not define fails here first.
const sessionMigration = "../../../../data/migrate/sqlite/1_session.up.sql"

// accountFixture is the pair the test signs in with.
var accountFixture = serviceSession.AuthMetaDto{UID: "uid-fixture", Account: "moty@lightpc.local"}

// fixture is one service over a database of its own, plus the pool behind it so a test can seed rows directly.
type fixture struct {
	service *serviceUserImpl.UserService
	db      *sqlx.DB
}

// newFixture builds the service over a fresh database with the session schema applied.
func newFixture(t *testing.T) fixture {
	t.Helper()

	path := filepath.Join(t.TempDir(), "user.db")
	db, err := sqlx.Open("sqlite3", path)
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	content, err := os.ReadFile(sessionMigration)
	if err != nil {
		t.Fatalf("read migration: %v", err)
	}
	// The migration annotates its columns with `--` notes, one of which carries a semicolon. The notes are the
	// migration's own explanation and are dropped before the split, so only statements reach the driver.
	var statements strings.Builder
	for _, line := range strings.Split(string(content), "\n") {
		if comment := strings.Index(line, "--"); comment >= 0 {
			line = line[:comment]
		}
		statements.WriteString(line)
		statements.WriteString("\n")
	}
	for _, statement := range strings.Split(statements.String(), ";") {
		trimmed := strings.TrimSpace(statement)
		if trimmed == "" {
			continue
		}
		if _, err := db.Exec(trimmed); err != nil {
			t.Fatalf("apply migration: %v", err)
		}
	}

	engine := engineStoreImpl.NewSQL()
	if !engine.Register("user.test", engineStore.DriverSQLite3, db) {
		t.Fatal("register database")
	}

	// The service registers its error keys through the application context, which a test does not build; they are
	// registered here so a comparison against a key can tell one refusal from another.
	interError.RegisterAll(nil, serviceUser.Errors...)

	service := serviceUserImpl.NewUserService()
	if err := service.Init(domainService.ServiceContext{
		Engines: map[string]domainEngine.Engine{domainEngine.StoreDb: engine},
	}); err != nil {
		t.Fatalf("init service: %v", err)
	}

	seedAccount(t, db)
	return fixture{service: service, db: db}
}

// seedAccount writes one account with its profile row, the same pair the session service creates at registration.
func seedAccount(t *testing.T, db *sqlx.DB) {
	t.Helper()

	hashed, err := bcrypt.GenerateFromPassword([]byte("lightpc-secret"), bcrypt.DefaultCost)
	if err != nil {
		t.Fatalf("hash password: %v", err)
	}
	at := time.Now().Unix()
	if _, err := db.Exec(`INSERT INTO users (uid, uname, account, password, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)`, accountFixture.UID, "moty", accountFixture.Account, string(hashed), at, at); err != nil {
		t.Fatalf("insert account: %v", err)
	}
	if _, err := db.Exec(`INSERT INTO user_profiles (uid, nickname, phone, email, gender, signature, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, accountFixture.UID, "moty", "13800000000", accountFixture.Account, "other", "Practice makes progress.", at, at); err != nil {
		t.Fatalf("insert profile: %v", err)
	}
}

// seedOtherAccountHistory writes entries for a pair that is not the fixture account.
func seedOtherAccountHistory(t *testing.T, db *sqlx.DB, count int) {
	t.Helper()

	at := time.Now().Unix()
	for offset := 0; offset < count; offset++ {
		if _, err := db.Exec(`INSERT INTO user_sessions (uid, account, action, expiration, created_at)
			VALUES (?, ?, ?, ?, ?)`, "uid-other", "other@lightpc.local", "sign_in", 7200, at); err != nil {
			t.Fatalf("insert other history: %v", err)
		}
	}
}

// seedHistory writes sign in and sign out rows for the fixture account, all inside today.
//
// The rows share one instant on purpose: the table's own tie break is the id, so the order a reader sees is the one
// the statement decides rather than the one the clock happens to produce.
func seedHistory(t *testing.T, db *sqlx.DB, count int) {
	t.Helper()

	at := time.Now().Unix()
	for offset := 0; offset < count; offset++ {
		action := "sign_in"
		if offset%2 == 1 {
			action = "sign_out"
		}
		if _, err := db.Exec(`INSERT INTO user_sessions (uid, account, action, expiration, created_at)
			VALUES (?, ?, ?, ?, ?)`, accountFixture.UID, accountFixture.Account, action, 7200, at); err != nil {
			t.Fatalf("insert history: %v", err)
		}
	}
}

// TestProfileRoundTrip covers the two cards the dialog renders: reading the rows and writing them back.
func TestProfileRoundTrip(t *testing.T) {
	fixture := newFixture(t)

	profile, err := fixture.service.Profile(accountFixture)
	if err != nil {
		t.Fatalf("profile: %v", err)
	}
	if profile.Uname != "moty" || profile.Nickname != "moty" || profile.Gender != "other" {
		t.Fatalf("profile read back wrong rows: %+v", profile)
	}

	saved, err := fixture.service.SaveProfile(accountFixture, serviceUser.UserProfileInputDto{
		Uname:     "  moty-renamed  ",
		Nickname:  "renamed",
		Phone:     "13900000000",
		Email:     "renamed@lightpc.local",
		Avatar:    "data:image/png;base64,AAAA",
		Gender:    "female",
		Signature: "changed",
	})
	if err != nil {
		t.Fatalf("save profile: %v", err)
	}
	if saved.Uname != "moty-renamed" {
		t.Fatalf("uname was not trimmed: %q", saved.Uname)
	}

	reread, err := fixture.service.Profile(accountFixture)
	if err != nil {
		t.Fatalf("profile after save: %v", err)
	}
	if reread.Nickname != "renamed" || reread.Phone != "13900000000" || reread.Gender != "female" ||
		reread.Signature != "changed" || reread.Email != "renamed@lightpc.local" {
		t.Fatalf("saved columns were not persisted: %+v", reread)
	}
	if reread.Account != accountFixture.Account || reread.UID != accountFixture.UID {
		t.Fatalf("identity columns changed: %+v", reread)
	}
}

// TestSaveProfileRefuses covers the values the table itself would reject.
func TestSaveProfileRefuses(t *testing.T) {
	fixture := newFixture(t)

	cases := []struct {
		name  string
		input serviceUser.UserProfileInputDto
	}{
		{name: "blank name", input: serviceUser.UserProfileInputDto{Uname: "   "}},
		{name: "unknown gender", input: serviceUser.UserProfileInputDto{Uname: "moty", Gender: "unknown"}},
		{name: "long signature", input: serviceUser.UserProfileInputDto{Uname: "moty", Signature: strings.Repeat("a", 81)}},
	}
	for _, testCase := range cases {
		t.Run(testCase.name, func(t *testing.T) {
			if _, err := fixture.service.SaveProfile(accountFixture, testCase.input); !errors.Is(err, interError.Retrieve(serviceUser.ErrKeyInvalidInput)) {
				t.Fatalf("expected invalid input, got %v", err)
			}
		})
	}

	if _, err := fixture.service.SaveProfile(serviceSession.AuthMetaDto{}, serviceUser.UserProfileInputDto{Uname: "moty"}); !errors.Is(err, interError.Retrieve(serviceUser.ErrKeyNotAuthenticated)) {
		t.Fatalf("expected unauthenticated, got %v", err)
	}
}

// TestChangePassword covers the wrong current password, the short replacement and the accepted change.
func TestChangePassword(t *testing.T) {
	fixture := newFixture(t)

	if err := fixture.service.ChangePassword(accountFixture, serviceUser.UserPasswordInputDto{OldPassword: "wrong-pass", NewPassword: "replacement-pass"}); !errors.Is(err, interError.Retrieve(serviceUser.ErrKeyPasswordMismatch)) {
		t.Fatalf("expected password mismatch, got %v", err)
	}
	if err := fixture.service.ChangePassword(accountFixture, serviceUser.UserPasswordInputDto{OldPassword: "lightpc-secret", NewPassword: "short"}); !errors.Is(err, interError.Retrieve(serviceUser.ErrKeyInvalidInput)) {
		t.Fatalf("expected invalid input, got %v", err)
	}
	if err := fixture.service.ChangePassword(accountFixture, serviceUser.UserPasswordInputDto{OldPassword: "lightpc-secret", NewPassword: "replacement-pass"}); err != nil {
		t.Fatalf("change password: %v", err)
	}

	// The stored hash must now match the new password and reject the old one.
	if err := fixture.service.ChangePassword(accountFixture, serviceUser.UserPasswordInputDto{OldPassword: "lightpc-secret", NewPassword: "another-pass"}); !errors.Is(err, interError.Retrieve(serviceUser.ErrKeyPasswordMismatch)) {
		t.Fatalf("old password still accepted: %v", err)
	}
	if err := fixture.service.ChangePassword(accountFixture, serviceUser.UserPasswordInputDto{OldPassword: "replacement-pass", NewPassword: "another-pass"}); err != nil {
		t.Fatalf("new password rejected: %v", err)
	}
}

// TestSessionRecords covers the newest first order, the default and the cap a request larger than the table gets.
func TestSessionRecords(t *testing.T) {
	fixture := newFixture(t)
	seedHistory(t, fixture.db, 8)

	records, err := fixture.service.SessionRecords(accountFixture, serviceUser.UserSessionRecordsInputDto{Limit: 2})
	if err != nil {
		t.Fatalf("session records: %v", err)
	}
	if len(records) != 2 {
		t.Fatalf("limit was not honoured: %d rows", len(records))
	}
	if records[0].ID <= records[1].ID {
		t.Fatalf("records are not newest first: %+v", records)
	}
	// The numbering belongs to the account: the newest of its eight rows is 8, whatever the table's auto increment
	// handed out, and the window keeps the numbers those rows hold in the history.
	if records[0].ID != 8 || records[1].ID != 7 {
		t.Fatalf("expected the account's own numbering, got %+v", records)
	}
	if records[0].Time == "" {
		t.Fatal("record carries no display time")
	}

	defaulted, err := fixture.service.SessionRecords(accountFixture, serviceUser.UserSessionRecordsInputDto{})
	if err != nil {
		t.Fatalf("session records default: %v", err)
	}
	if len(defaulted) != 5 {
		t.Fatalf("default limit is not five: %d rows", len(defaulted))
	}

	oversized, err := fixture.service.SessionRecords(accountFixture, serviceUser.UserSessionRecordsInputDto{Limit: 5000})
	if err != nil {
		t.Fatalf("session records oversized: %v", err)
	}
	if len(oversized) != 8 {
		t.Fatalf("cap should keep every seeded row, got %d", len(oversized))
	}

	// Another account's rows take their own numbers, so the table's shared auto increment never leaks into either.
	seedOtherAccountHistory(t, fixture.db, 3)
	afterOther, err := fixture.service.SessionRecords(accountFixture, serviceUser.UserSessionRecordsInputDto{Limit: 2})
	if err != nil {
		t.Fatalf("session records after another account: %v", err)
	}
	if afterOther[0].ID != 8 || afterOther[1].ID != 7 {
		t.Fatalf("another account shifted the numbering: %+v", afterOther)
	}
}

// TestOnlineAnalysis covers the shape the heatmap draws, the count behind one cell and the year total.
func TestOnlineAnalysis(t *testing.T) {
	fixture := newFixture(t)
	seedHistory(t, fixture.db, 8)

	now := time.Now()
	analysis, err := fixture.service.OnlineAnalysis(accountFixture, serviceUser.UserOnlineAnalysisInputDto{Year: now.Year()})
	if err != nil {
		t.Fatalf("online analysis: %v", err)
	}

	days := analysis.Days
	expected := 365
	if now.Year()%4 == 0 && (now.Year()%100 != 0 || now.Year()%400 == 0) {
		expected = 366
	}
	if len(days) != expected {
		t.Fatalf("expected %d days, got %d", expected, len(days))
	}

	today := now.Format("2006-01-02")
	var count int64
	found := false
	for _, day := range days {
		if day.Date == today {
			found = true
			count = day.Count
		}
	}
	if !found {
		t.Fatalf("today %q is missing from the year", today)
	}
	if count != 4 {
		t.Fatalf("today should count the four seeded sign ins, got %d", count)
	}
	if analysis.Total != 4 {
		t.Fatalf("the year total should count the four sign ins, got %d", analysis.Total)
	}

	// A year without rows still answers a full calendar, every cell at zero and no total.
	empty, err := fixture.service.OnlineAnalysis(accountFixture, serviceUser.UserOnlineAnalysisInputDto{Year: now.Year() - 5})
	if err != nil {
		t.Fatalf("online analysis of an empty year: %v", err)
	}
	if empty.Total != 0 {
		t.Fatalf("empty year reports a total of %d", empty.Total)
	}
	for _, day := range empty.Days {
		if day.Count != 0 {
			t.Fatalf("empty year carries %d sign ins on %s", day.Count, day.Date)
		}
	}
}
