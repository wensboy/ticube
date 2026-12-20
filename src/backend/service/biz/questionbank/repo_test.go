package serviceQuestionBankImpl

import (
	"path/filepath"
	"strings"
	"testing"
	"time"

	domainContext "github.com/wensboy/ticube/backend/domain/context"
	domainEngine "github.com/wensboy/ticube/backend/domain/engine"
	domainService "github.com/wensboy/ticube/backend/domain/service"
	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
)

// TestQuestionBankDatabaseRows covers the database side of the service: rows seeded into all four question bank tables
// are read back when the service comes up, and the operations below write their results into those tables.
func TestQuestionBankDatabaseRows(t *testing.T) {
	source := copyBank(t, exampleBank(t))
	db, engine := openTestDatabase(t)
	at := time.Now().Unix()

	// Fill every question bank table with test data: the bank row, its state, an analysis record and its reserved
	// configuration row all share the bank id.
	result, err := db.Exec(`INSERT INTO question_banks (uid, name, path, pin, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)`, testUID, "seed-bank", source, 1, at, at)
	if err != nil {
		t.Fatalf("insert bank row: %v", err)
	}
	bankID, err := result.LastInsertId()
	if err != nil {
		t.Fatalf("bank id: %v", err)
	}
	if _, err := db.Exec(`INSERT INTO question_bank_states (question_bank_id, verified, synced, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?)`, bankID, "part", "success", at, at); err != nil {
		t.Fatalf("insert state row: %v", err)
	}
	seeded, err := encodeRecord(map[string]any{"note": "seed"})
	if err != nil {
		t.Fatalf("encode seeded record: %v", err)
	}
	if _, err := db.Exec(`INSERT INTO question_bank_analysis (question_bank_id, "group", record, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?)`, bankID, "seed", seeded, at, at); err != nil {
		t.Fatalf("insert analysis row: %v", err)
	}
	if _, err := db.Exec(`INSERT INTO question_bank_configs (question_bank_id, created_at, updated_at)
		VALUES (?, ?, ?)`, bankID, at, at); err != nil {
		t.Fatalf("insert config row: %v", err)
	}

	root := filepath.Join(t.TempDir(), "qbank")
	service := NewQuestionBankService()
	appCtx := &domainContext.AppContext{ConfigContext: testConfig(root)}
	if err := service.Init(domainService.ServiceContext{
		AppCtx:  appCtx,
		Engines: map[string]domainEngine.Engine{domainEngine.StoreDb: engine},
	}); err != nil {
		t.Fatalf("init service: %v", err)
	}

	// The seeded bank row is what the index loads, and its state row answers the two statuses.
	bank, err := service.BankMeta(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: "seed-bank"})
	if err != nil {
		t.Fatalf("bank meta: %v", err)
	}
	if bank.Name != "seed-bank" || bank.Path != source || !bank.Pin {
		t.Errorf("seeded bank = %+v", bank)
	}
	if bank.VerifyStatus != "partial" || bank.SyncStatus != "ok" {
		t.Errorf("seeded statuses = %q / %q", bank.VerifyStatus, bank.SyncStatus)
	}
	if bank.Sources != 5 || bank.Chunks != 8 {
		t.Errorf("seeded bank counts = %d sources / %d chunks", bank.Sources, bank.Chunks)
	}

	// The seeded analysis payload is the compact JSON the column describes.
	var stored []byte
	if err := db.Get(&stored, `SELECT record FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ?`, bankID, "seed"); err != nil {
		t.Fatalf("read seeded record: %v", err)
	}
	decoded, err := decodeRecord[map[string]any](stored)
	if err != nil {
		t.Fatalf("decode seeded record: %v", err)
	}
	if decoded["note"] != "seed" {
		t.Errorf("seeded record = %v", decoded)
	}

	// Analysing the bank records its practice figures into the analysis table.
	fresh, err := service.Analysis(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: "seed-bank"})
	if err != nil {
		t.Fatalf("analysis: %v", err)
	}
	if fresh.Total != 8 {
		t.Errorf("analysis total = %d, want 8", fresh.Total)
	}
	if err := db.Get(&stored, `SELECT record FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ?`, bankID, analysisGroupPractice); err != nil {
		t.Fatalf("read practice record: %v", err)
	}
	if len(stored) == 0 || stored[0] != '{' || strings.ContainsAny(string(stored), "\n\t\r") {
		t.Errorf("analysis record is not compact JSON: %q", stored)
	}
	reloaded, err := decodeRecord[serviceQuestionBank.AnalysisDto](stored)
	if err != nil {
		t.Fatalf("decode practice record: %v", err)
	}
	if reloaded.Total != fresh.Total || len(reloaded.Sources) != len(fresh.Sources) {
		t.Errorf("stored analysis = %+v, want %+v", reloaded, fresh)
	}

	// Verification writes its outcome to the state row.
	verified, err := service.VerifyBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: "seed-bank"})
	if err != nil {
		t.Fatalf("verify: %v", err)
	}
	if verified.Status != "ok" {
		t.Errorf("verify status = %q", verified.Status)
	}
	var stateVerified, stateSynced string
	if err := db.QueryRow(`SELECT verified, synced FROM question_bank_states
		WHERE question_bank_id = ? AND deleted_at IS NULL`, bankID).Scan(&stateVerified, &stateSynced); err != nil {
		t.Fatalf("read state: %v", err)
	}
	if stateVerified != "success" || stateSynced != "success" {
		t.Errorf("state row = %q / %q", stateVerified, stateSynced)
	}

	// Importing another bank writes its own bank, state and config rows.
	another := copyBank(t, exampleBank(t))
	imported, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: another})
	if err != nil {
		t.Fatalf("import another bank: %v", err)
	}
	if imported.Key == "" {
		t.Fatal("imported bank has no key")
	}
	for _, table := range []string{"question_banks", "question_bank_configs"} {
		var count int
		if err := db.Get(&count, `SELECT COUNT(*) FROM `+table+` WHERE deleted_at IS NULL`); err != nil {
			t.Fatalf("count %s: %v", table, err)
		}
		if count != 2 {
			t.Errorf("%s rows = %d, want 2", table, count)
		}
	}
	var stateCount int
	if err := db.Get(&stateCount, `SELECT COUNT(*) FROM question_bank_states WHERE deleted_at IS NULL`); err != nil {
		t.Fatalf("count states: %v", err)
	}
	if stateCount != 2 {
		t.Errorf("question_bank_states rows = %d, want 2", stateCount)
	}
}

// TestImportPersistsRowsAndPin covers the import contract: every question bank table gains a row for a successful
// import, the pin switch lands in question_banks, and pin updates and removal reach the database too.
func TestImportPersistsRowsAndPin(t *testing.T) {
	source := copyBank(t, exampleBank(t))
	db, engine := openTestDatabase(t)
	root := filepath.Join(t.TempDir(), "qbank")

	service := NewQuestionBankService()
	appCtx := &domainContext.AppContext{ConfigContext: testConfig(root)}
	if err := service.Init(domainService.ServiceContext{
		AppCtx:  appCtx,
		Engines: map[string]domainEngine.Engine{domainEngine.StoreDb: engine},
	}); err != nil {
		t.Fatalf("init service: %v", err)
	}

	meta, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: source, Pin: true})
	if err != nil {
		t.Fatalf("import: %v", err)
	}
	if !meta.Pin {
		t.Error("imported meta did not carry the pin")
	}

	var bankRow struct {
		ID   int64  `db:"id"`
		UID  string `db:"uid"`
		Name string `db:"name"`
		Pin  int64  `db:"pin"`
	}
	if err := db.Get(&bankRow, `SELECT id, uid, name, pin FROM question_banks WHERE deleted_at IS NULL`); err != nil {
		t.Fatalf("read bank row: %v", err)
	}
	if bankRow.Name != meta.Name || bankRow.Pin != 1 || bankRow.UID != testUID {
		t.Errorf("bank row = %+v, want name %q pin 1 uid %q", bankRow, meta.Name, testUID)
	}

	for _, table := range []string{"question_banks", "question_bank_states", "question_bank_analysis", "question_bank_configs"} {
		var count int
		if err := db.Get(&count, `SELECT COUNT(*) FROM `+table+` WHERE deleted_at IS NULL`); err != nil {
			t.Fatalf("count %s: %v", table, err)
		}
		if count != 1 {
			t.Errorf("%s rows after import = %d, want 1", table, count)
		}
	}

	var verified, synced string
	if err := db.QueryRow(`SELECT verified, synced FROM question_bank_states WHERE question_bank_id = ?`, bankRow.ID).
		Scan(&verified, &synced); err != nil {
		t.Fatalf("read state: %v", err)
	}
	if verified != "success" || synced != "success" {
		t.Errorf("import state = %q / %q", verified, synced)
	}
	var record []byte
	if err := db.Get(&record, `SELECT record FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ?`, bankRow.ID, analysisGroupPractice); err != nil {
		t.Fatalf("read analysis: %v", err)
	}
	analysis, err := decodeRecord[serviceQuestionBank.AnalysisDto](record)
	if err != nil {
		t.Fatalf("decode analysis: %v", err)
	}
	if analysis.Total != meta.Chunks || len(analysis.Sources) != 5 {
		t.Errorf("analysis = %+v, want %d chunks and 5 sources", analysis, meta.Chunks)
	}

	unpinned, err := service.UpdateBankPin(serviceQuestionBank.BankPinInputDto{UID: testUID, BankKey: meta.Key, Pin: false})
	if err != nil {
		t.Fatalf("unpin: %v", err)
	}
	if unpinned.Pin {
		t.Error("unpin did not clear the flag")
	}
	var pin int64
	if err := db.Get(&pin, `SELECT pin FROM question_banks WHERE id = ?`, bankRow.ID); err != nil {
		t.Fatalf("read pin: %v", err)
	}
	if pin != 0 {
		t.Errorf("pin row = %d, want 0", pin)
	}

	if err := service.DeleteBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: meta.Key}); err != nil {
		t.Fatalf("delete: %v", err)
	}
	if list, _ := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID}); len(list.Banks) != 0 {
		t.Errorf("deleted bank stayed in the index: %+v", list.Banks)
	}
	var deletedAt int64
	if err := db.Get(&deletedAt, `SELECT deleted_at FROM question_banks WHERE id = ?`, bankRow.ID); err != nil {
		t.Fatalf("read deleted_at: %v", err)
	}
	if deletedAt == 0 {
		t.Error("deleted row has no deleted_at stamp")
	}
}

// TestManualStatesAndUnreadableBank checks that a stored row stays listed even when its directory is unreadable, and
// that sync and verify only move their own status.
func TestManualStatesAndUnreadableBank(t *testing.T) {
	db, engine := openTestDatabase(t)
	at := time.Now().Unix()
	missing := filepath.Join(t.TempDir(), "missing-bank")
	result, err := db.Exec(`INSERT INTO question_banks (uid, name, path, pin, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)`, testUID, "missing-bank", missing, 0, at, at)
	if err != nil {
		t.Fatalf("insert bank: %v", err)
	}
	bankID, _ := result.LastInsertId()
	if _, err := db.Exec(`INSERT INTO question_bank_states (question_bank_id, verified, synced, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?)`, bankID, "part", "fail", at, at); err != nil {
		t.Fatalf("insert state: %v", err)
	}

	service := NewQuestionBankService()
	appCtx := &domainContext.AppContext{ConfigContext: testConfig(filepath.Join(t.TempDir(), "qbank"))}
	if err := service.Init(domainService.ServiceContext{
		AppCtx:  appCtx,
		Engines: map[string]domainEngine.Engine{domainEngine.StoreDb: engine},
	}); err != nil {
		t.Fatalf("init service: %v", err)
	}

	list, err := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	if err != nil {
		t.Fatalf("list banks: %v", err)
	}
	if len(list.Banks) != 1 || list.Banks[0].Key != "missing-bank" {
		t.Fatalf("unreadable bank was not listed: %+v", list.Banks)
	}
	if list.Banks[0].VerifyStatus != "partial" || list.Banks[0].SyncStatus != "failed" {
		t.Errorf("stored states = %q / %q", list.Banks[0].VerifyStatus, list.Banks[0].SyncStatus)
	}

	if _, err := service.SyncBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: "missing-bank"}); err != nil {
		t.Fatalf("sync: %v", err)
	}
	var verified, synced string
	if err := db.QueryRow(`SELECT verified, synced FROM question_bank_states
		WHERE question_bank_id = ? AND deleted_at IS NULL`, bankID).Scan(&verified, &synced); err != nil {
		t.Fatalf("read state: %v", err)
	}
	if verified != "part" || synced != "fail" {
		t.Errorf("sync changed verify or did not keep sync failed: %q / %q", verified, synced)
	}

	checked, err := service.VerifyBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: "missing-bank"})
	if err != nil {
		t.Fatalf("verify: %v", err)
	}
	if checked.Status != "failed" {
		t.Errorf("verify status = %q, want failed", checked.Status)
	}
	if err := db.QueryRow(`SELECT verified, synced FROM question_bank_states
		WHERE question_bank_id = ? AND deleted_at IS NULL`, bankID).Scan(&verified, &synced); err != nil {
		t.Fatalf("read state: %v", err)
	}
	if verified != "fail" || synced != "fail" {
		t.Errorf("verify state = %q / %q", verified, synced)
	}
}

// TestBanksScopedByUID checks that banks are indexed and persisted per owner: two users may import a bank of the same
// name, each sees only their own shelf, and a key owned by another user answers not found.
func TestBanksScopedByUID(t *testing.T) {
	source := copyBank(t, exampleBank(t))
	service, db := newServiceWithDB(t, "")

	first, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: "uid-one", Path: source})
	if err != nil {
		t.Fatalf("import for uid-one: %v", err)
	}
	second, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: "uid-two", Path: source})
	if err != nil {
		t.Fatalf("import for uid-two: %v", err)
	}
	if first.Key != second.Key {
		t.Fatalf("same directory gave different keys: %q vs %q", first.Key, second.Key)
	}

	for uid, meta := range map[string]serviceQuestionBank.BankMetaDto{"uid-one": first, "uid-two": second} {
		list, err := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: uid})
		if err != nil {
			t.Fatalf("list for %s: %v", uid, err)
		}
		if len(list.Banks) != 1 || list.Banks[0].Key != meta.Key {
			t.Errorf("shelf for %s = %+v", uid, list.Banks)
		}
	}
	if _, err := service.BankMeta(serviceQuestionBank.BankQueryDto{UID: "uid-one", BankKey: second.Key}); err != nil {
		// Both owners picked the same key, so uid-one still resolves its own row; check uid-three instead.
		t.Fatalf("own key lookup failed: %v", err)
	}
	if _, err := service.BankMeta(serviceQuestionBank.BankQueryDto{UID: "uid-three", BankKey: first.Key}); err == nil {
		t.Error("another user's key lookup answered no error")
	}

	var rows int
	if err := db.Get(&rows, `SELECT COUNT(*) FROM question_banks WHERE deleted_at IS NULL`); err != nil {
		t.Fatalf("count banks: %v", err)
	}
	if rows != 2 {
		t.Errorf("question_banks rows = %d, want 2", rows)
	}
	var owners int
	if err := db.Get(&owners, `SELECT COUNT(DISTINCT uid) FROM question_banks WHERE deleted_at IS NULL`); err != nil {
		t.Fatalf("count owners: %v", err)
	}
	if owners != 2 {
		t.Errorf("distinct owners = %d, want 2", owners)
	}
}
