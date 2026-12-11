package serviceSessionImpl_test

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/jmoiron/sqlx"
	"golang.org/x/crypto/bcrypt"

	domainConfig "github.com/wensboy/lightpc/backend/domain/config"
	domainContext "github.com/wensboy/lightpc/backend/domain/context"
	domainEngine "github.com/wensboy/lightpc/backend/domain/engine"
	engineStore "github.com/wensboy/lightpc/backend/domain/engine/store"
	domainService "github.com/wensboy/lightpc/backend/domain/service"
	serviceSession "github.com/wensboy/lightpc/backend/domain/service/session"
	engineStoreImpl "github.com/wensboy/lightpc/backend/engine/store"
	interError "github.com/wensboy/lightpc/backend/internal/error"
	serviceSessionImpl "github.com/wensboy/lightpc/backend/service/session"
)

// The migration lives next to the data directory rather than in this package: the test applies the very file the
// application does, so a column the service reads but the migration does not define fails here first.
const sessionMigration = "../../../data/migrate/sqlite/1_session.up.sql"

// accountFixture is the pair the test acts on.
var accountFixture = serviceSession.AuthMetaDto{UID: "uid-fixture", Account: "moty@lightpc.local"}

// stubConfig answers a dotted lookup from one flat map, which is all the service asks of the document.
type stubConfig map[string]any

// Kind implements domainConfig.Source.
func (c stubConfig) Kind() uint8 { return domainConfig.SourceConfig }

// Lookup implements domainConfig.Source.
func (c stubConfig) Lookup(key string) (any, bool) {
	value, found := c[key]
	return value, found
}

// fixture is one service over a database of its own, plus the pool behind it so a test can seed rows directly.
type fixture struct {
	service *serviceSessionImpl.SessionService
	db      *sqlx.DB
}

// newFixture builds the service over a fresh database with the session schema applied, with the account of the
// fixture seeded and signed in once so the history has a window to restore.
func newFixture(t *testing.T, softDelete bool) fixture {
	t.Helper()

	path := filepath.Join(t.TempDir(), "session.db")
	db, err := sqlx.Open("sqlite3", path)
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	apply(t, db)

	engine := engineStoreImpl.NewSQL()
	if !engine.Register("session.test", engineStore.DriverSQLite3, db) {
		t.Fatal("register database")
	}

	appCtx := &domainContext.AppContext{}
	appCtx.ConfigContext = stubConfig{
		"default.runtime.services.session": map[string]any{"expiration": "7200 s"},
		"default.runtime.services":         map[string]any{"softDelete": softDelete},
	}

	service := serviceSessionImpl.NewSessionService()
	if err := service.Init(domainService.ServiceContext{
		AppCtx:  appCtx,
		Engines: map[string]domainEngine.Engine{domainEngine.StoreDb: engine},
	}); err != nil {
		t.Fatalf("init service: %v", err)
	}
	// The service arms a countdown once a pair is restored, so the timer is released with the test.
	t.Cleanup(func() { _ = service.Deinit() })

	seedAccount(t, db)
	return fixture{service: service, db: db}
}

// apply runs the migration file against the pool.
//
// The migration annotates its columns with `--` notes, one of which carries a semicolon. The notes are the
// migration's own explanation and are dropped before the split, so only statements reach the driver.
func apply(t *testing.T, db *sqlx.DB) {
	t.Helper()

	content, err := os.ReadFile(sessionMigration)
	if err != nil {
		t.Fatalf("read migration: %v", err)
	}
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
}

// seedAccount writes one account with its profile row and one sign in entry, which is what a signed in account
// leaves behind.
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
	if _, err := db.Exec(`INSERT INTO user_profiles (uid, nickname, created_at, updated_at) VALUES (?, ?, ?, ?)`,
		accountFixture.UID, "moty", at, at); err != nil {
		t.Fatalf("insert profile: %v", err)
	}
	if _, err := db.Exec(`INSERT INTO user_sessions (uid, account, action, expiration, created_at)
		VALUES (?, ?, 'sign_in', 7200, ?)`, accountFixture.UID, accountFixture.Account, at); err != nil {
		t.Fatalf("insert history: %v", err)
	}
}

// countRows answers one COUNT(*) query, which is how a test asks what the tables hold.
func countRows(t *testing.T, db *sqlx.DB, query string) int {
	t.Helper()

	var count int
	if err := db.Get(&count, query); err != nil {
		t.Fatalf("count rows: %v", err)
	}
	return count
}

// TestUnregister covers the password check and both shapes of the removal.
func TestUnregister(t *testing.T) {
	t.Run("a refusal leaves the account signed in", func(t *testing.T) {
		fixture := newFixture(t, true)

		if _, err := fixture.service.Unregister(accountFixture, serviceSession.UnregisterInputDto{Password: "wrong-pass"}); !errors.Is(err, interError.Retrieve(serviceSession.ErrKeyCredentials)) {
			t.Fatalf("expected credentials rejected, got %v", err)
		}
		if _, err := fixture.service.Unregister(accountFixture, serviceSession.UnregisterInputDto{Password: ""}); err == nil {
			t.Fatal("expected a refusal for a blank password")
		}
		if _, err := fixture.service.Unregister(serviceSession.AuthMetaDto{}, serviceSession.UnregisterInputDto{Password: "lightpc-secret"}); !errors.Is(err, interError.Retrieve(serviceSession.ErrKeyNotAuthenticated)) {
			t.Fatalf("expected unauthenticated, got %v", err)
		}

		if count := countRows(t, fixture.db, `SELECT COUNT(*) FROM users WHERE deleted_at IS NULL`); count != 1 {
			t.Fatalf("account was removed: %d live rows", count)
		}
		if count := countRows(t, fixture.db, `SELECT COUNT(*) FROM user_sessions WHERE action = 'sign_down'`); count != 0 {
			t.Fatalf("a refused removal recorded %d rows", count)
		}

		// A refused removal must not have dropped the live pair either: the stored sign in still restores it.
		status, err := fixture.service.Current(accountFixture)
		if err != nil {
			t.Fatalf("current after refusal: %v", err)
		}
		if !status.Authenticated {
			t.Fatal("the pair was dropped by a refused removal")
		}
	})

	t.Run("soft delete keeps the rows and records the action", func(t *testing.T) {
		fixture := newFixture(t, true)

		if _, err := fixture.service.Unregister(accountFixture, serviceSession.UnregisterInputDto{Password: "lightpc-secret"}); err != nil {
			t.Fatalf("unregister: %v", err)
		}

		if count := countRows(t, fixture.db, `SELECT COUNT(*) FROM users WHERE deleted_at IS NOT NULL`); count != 1 {
			t.Fatalf("account row was not stamped: %d", count)
		}
		if count := countRows(t, fixture.db, `SELECT COUNT(*) FROM user_profiles WHERE deleted_at IS NOT NULL`); count != 1 {
			t.Fatalf("profile row was not stamped: %d", count)
		}
		if count := countRows(t, fixture.db, `SELECT COUNT(*) FROM user_sessions WHERE action = 'sign_down'`); count != 1 {
			t.Fatalf("removal recorded %d history rows", count)
		}

		status, err := fixture.service.Current(accountFixture)
		if err != nil {
			t.Fatalf("current after removal: %v", err)
		}
		if status.Authenticated {
			t.Fatal("a removed account is still reported as signed in")
		}
	})

	t.Run("hard delete drops the rows and keeps the history", func(t *testing.T) {
		fixture := newFixture(t, false)

		if _, err := fixture.service.Unregister(accountFixture, serviceSession.UnregisterInputDto{Password: "lightpc-secret"}); err != nil {
			t.Fatalf("unregister: %v", err)
		}

		if count := countRows(t, fixture.db, `SELECT COUNT(*) FROM users`); count != 0 {
			t.Fatalf("account row survived: %d", count)
		}
		if count := countRows(t, fixture.db, `SELECT COUNT(*) FROM user_profiles`); count != 0 {
			t.Fatalf("profile row survived: %d", count)
		}
		// The history is the record of what happened, so it outlives the rows it describes.
		if count := countRows(t, fixture.db, `SELECT COUNT(*) FROM user_sessions WHERE action = 'sign_down'`); count != 1 {
			t.Fatalf("removal recorded %d history rows", count)
		}
	})
}
