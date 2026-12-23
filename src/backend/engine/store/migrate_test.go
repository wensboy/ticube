package engineStoreImpl

import (
	"database/sql"
	"os"
	"path/filepath"
	"testing"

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
	if version != 5 || dirty {
		t.Fatalf("migration version = %d dirty=%v, want 5 clean", version, dirty)
	}

	for _, table := range []string{"question_banks", "question_types", "question_sources", "question_chunks"} {
		var count int
		if err := db.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?`, table).
			Scan(&count); err != nil {
			t.Fatalf("lookup table %s: %v", table, err)
		}
		if count != 1 {
			t.Errorf("table %s was not created", table)
		}
	}
	for _, index := range []string{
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
