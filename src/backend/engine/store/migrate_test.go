package engineStoreImpl

import (
	"database/sql"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/golang-migrate/migrate/v4"
	"github.com/golang-migrate/migrate/v4/source/iofs"
	_ "github.com/mattn/go-sqlite3"

	engineStore "github.com/wensboy/ticube/backend/domain/engine/store"
)

// TestMigrateAppliesAllSQLiteMigrations runs the embedded migration tree against a fresh database and checks that the
// newest question source migration lands together with its tables and indexes.
func TestMigrateAppliesAllSQLiteMigrations(t *testing.T) {
	root := t.TempDir()
	dsn := filepath.Join(root, "migrations.db")
	assets := os.DirFS("../../..")
	if err := Migrate(dsn, engineStore.DriverSQLite3, []string{"embed://data/migrate/sqlite"}, assets); err != nil {
		t.Fatalf("migrate: %v", err)
	}

	db, err := sql.Open("sqlite3", dsn)
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	defer func() { _ = db.Close() }()

	var version int
	var dirty bool
	if err := db.QueryRow(`SELECT version, dirty FROM schema_migrations LIMIT 1`).Scan(&version, &dirty); err != nil {
		t.Fatalf("read migration version: %v", err)
	}
	if version != 6 || dirty {
		t.Fatalf("migration version = %d dirty=%v, want 6 clean", version, dirty)
	}

	for _, table := range []string{"question_banks", "question_bank_states", "question_types", "question_sources", "question_chunks"} {
		var count int
		if err := db.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?`, table).
			Scan(&count); err != nil {
			t.Fatalf("lookup table %s: %v", table, err)
		}
		if count != 1 {
			t.Errorf("table %s was not created", table)
		}
	}
	for _, column := range []string{"sync_state", "verified_state"} {
		var count int
		if err := db.QueryRow(`SELECT COUNT(*) FROM pragma_table_info('question_bank_states') WHERE name = ?`, column).
			Scan(&count); err != nil {
			t.Fatalf("lookup column %s: %v", column, err)
		}
		if count != 1 {
			t.Errorf("column %s was not created", column)
		}
	}
	for _, index := range []string{
		"idx_question_bank_states_deleted",
		"idx_question_bank_states_bank_live",
		"idx_question_sources_bank_name_live",
		"idx_question_chunks_source_qchunk_live",
	} {
		var count int
		if err := db.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE type = 'index' AND name = ?`, index).
			Scan(&count); err != nil {
			t.Fatalf("lookup index %s: %v", index, err)
		}
		if count != 1 {
			t.Errorf("index %s was not created", index)
		}
	}
}

// TestMigrateConvertsExistingQuestionBankStateRows checks that a database left at migration 5, whose state table still
// uses the old text columns, upgrades to migration 6 with its rows and their mapped statuses intact.
func TestMigrateConvertsExistingQuestionBankStateRows(t *testing.T) {
	root := t.TempDir()
	dsn := filepath.Join(root, "existing.db")
	assets := os.DirFS("../../..")

	source, err := iofs.New(assets, "data/migrate/sqlite")
	if err != nil {
		t.Fatalf("open migration source: %v", err)
	}
	runner, err := migrate.NewWithSourceInstance("iofs", source, databaseURL(dsn, engineStore.DriverSQLite3))
	if err != nil {
		t.Fatalf("create migrate runner: %v", err)
	}
	if err := runner.Steps(5); err != nil {
		_, _ = runner.Close()
		t.Fatalf("migrate to version 5: %v", err)
	}
	if sourceErr, dbErr := runner.Close(); sourceErr != nil || dbErr != nil {
		t.Fatalf("close migrate runner: %v / %v", sourceErr, dbErr)
	}

	db, err := sql.Open("sqlite3", dsn)
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	if _, err := db.Exec(`INSERT INTO question_bank_states
		(id, question_bank_id, verified, synced, created_at, updated_at, deleted_at)
		VALUES (7, 1, 'part', 'success', 100, 100, NULL),
		       (8, 2, 'error', 'fail', 200, 200, NULL)`); err != nil {
		_ = db.Close()
		t.Fatalf("insert old state rows: %v", err)
	}
	if err := db.Close(); err != nil {
		t.Fatalf("close database: %v", err)
	}

	if err := Migrate(dsn, engineStore.DriverSQLite3, []string{"embed://data/migrate/sqlite"}, assets); err != nil {
		t.Fatalf("migrate to latest: %v", err)
	}

	db, err = sql.Open("sqlite3", dsn)
	if err != nil {
		t.Fatalf("reopen database: %v", err)
	}
	defer func() { _ = db.Close() }()

	var version int
	if err := db.QueryRow(`SELECT version FROM schema_migrations LIMIT 1`).Scan(&version); err != nil {
		t.Fatalf("read migration version: %v", err)
	}
	if version != 6 {
		t.Fatalf("migration version = %d, want 6", version)
	}

	type stateRow struct {
		id            int64
		bankID        int64
		syncState     int
		verifiedState int
	}
	rows, err := db.Query(`SELECT id, question_bank_id, sync_state, verified_state
		FROM question_bank_states ORDER BY id`)
	if err != nil {
		t.Fatalf("read converted states: %v", err)
	}
	defer func() { _ = rows.Close() }()
	var states []stateRow
	for rows.Next() {
		var row stateRow
		if err := rows.Scan(&row.id, &row.bankID, &row.syncState, &row.verifiedState); err != nil {
			t.Fatalf("scan converted state: %v", err)
		}
		states = append(states, row)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("iterate converted states: %v", err)
	}
	if len(states) != 2 {
		t.Fatalf("converted rows = %d, want 2", len(states))
	}
	if states[0] != (stateRow{id: 7, bankID: 1, syncState: 3, verifiedState: 2}) {
		t.Errorf("first converted row = %+v", states[0])
	}
	if states[1] != (stateRow{id: 8, bankID: 2, syncState: 1, verifiedState: 0}) {
		t.Errorf("second converted row = %+v", states[1])
	}
}

// TestOpenDBSQLiteSerializesReadWriteTransactions opens a sqlite pool through OpenDB and runs concurrent read then
// write transactions: immediate locking plus the busy timeout must serialize them instead of answering SQLITE_BUSY.
func TestOpenDBSQLiteSerializesReadWriteTransactions(t *testing.T) {
	path := filepath.Join(t.TempDir(), "concurrent.db")
	db, err := OpenDB(DBConfig{
		Name:   "concurrent",
		Driver: engineStore.DriverSQLite3,
		DSN:    "sqlite://" + path,
		Options: []string{
			"_journal_mode=WAL", "_synchronous=NORMAL", "_busy_timeout=5000", "_txlock=immediate", "_foreign_keys=OFF",
		},
	})
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	defer func() { _ = db.Close() }()

	if _, err := db.Exec(`CREATE TABLE counter (id INTEGER PRIMARY KEY, value INTEGER NOT NULL)`); err != nil {
		t.Fatalf("create counter: %v", err)
	}
	if _, err := db.Exec(`INSERT INTO counter (id, value) VALUES (1, 0)`); err != nil {
		t.Fatalf("seed counter: %v", err)
	}

	const workers = 24
	var group sync.WaitGroup
	failures := make(chan error, workers)
	for index := 0; index < workers; index++ {
		group.Add(1)
		go func() {
			defer group.Done()
			tx, beginErr := db.Beginx()
			if beginErr != nil {
				failures <- beginErr
				return
			}
			defer func() { _ = tx.Rollback() }()
			var value int
			if readErr := tx.Get(&value, `SELECT value FROM counter WHERE id = 1`); readErr != nil {
				failures <- readErr
				return
			}
			time.Sleep(2 * time.Millisecond)
			if _, updateErr := tx.Exec(`UPDATE counter SET value = value + 1 WHERE id = 1`); updateErr != nil {
				failures <- updateErr
				return
			}
			if commitErr := tx.Commit(); commitErr != nil {
				failures <- commitErr
			}
		}()
	}
	group.Wait()
	close(failures)
	for failure := range failures {
		t.Errorf("concurrent transaction failed: %v", failure)
	}

	var value int
	if err := db.Get(&value, `SELECT value FROM counter WHERE id = 1`); err != nil {
		t.Fatalf("read counter: %v", err)
	}
	if value != workers {
		t.Errorf("counter = %d, want %d", value, workers)
	}
}
