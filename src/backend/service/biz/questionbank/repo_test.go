package serviceQuestionBankImpl

import (
	"os"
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
	if _, err := db.Exec(`INSERT INTO question_bank_states (question_bank_id, sync_state, verified_state, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?)`, bankID, serviceQuestionBank.StatusSuccess, serviceQuestionBank.StatusPartial, at, at); err != nil {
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
	if bank.VerifyStatus != serviceQuestionBank.StatusPartial || bank.SyncStatus != serviceQuestionBank.StatusSuccess {
		t.Errorf("seeded statuses = %d / %d", bank.VerifyStatus, bank.SyncStatus)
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

	// Verification writes its outcome to the state row and appends a verification analysis record.
	verified, err := service.VerifyBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: "seed-bank"})
	if err != nil {
		t.Fatalf("verify: %v", err)
	}
	if verified.Status != serviceQuestionBank.StatusSuccess {
		t.Errorf("verify status = %d", verified.Status)
	}
	var stateSynced, stateVerified int64
	if err := db.QueryRow(`SELECT sync_state, verified_state FROM question_bank_states
		WHERE question_bank_id = ? AND deleted_at IS NULL`, bankID).Scan(&stateSynced, &stateVerified); err != nil {
		t.Fatalf("read state: %v", err)
	}
	if stateVerified != serviceQuestionBank.StatusSuccess || stateSynced != serviceQuestionBank.StatusSuccess {
		t.Errorf("state row = %d / %d", stateVerified, stateSynced)
	}
	if err := db.Get(&stored, `SELECT record FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ? AND deleted_at IS NULL`,
		bankID, serviceQuestionBank.AnalysisGroupVerification); err != nil {
		t.Fatalf("read verification analysis record: %v", err)
	}
	if len(stored) == 0 || stored[0] != '{' || strings.ContainsAny(string(stored), "\n\t\r") {
		t.Errorf("verification analysis record is not compact JSON: %q", stored)
	}
	verificationRecord, err := decodeRecord[verificationStateRecord](stored)
	if err != nil {
		t.Fatalf("decode verification analysis record: %v", err)
	}
	if verificationRecord.State != serviceQuestionBank.StatusSuccess || verificationRecord.Timestamp <= 0 {
		t.Errorf("verification analysis record = %+v", verificationRecord)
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

	for _, table := range []string{"question_banks", "question_bank_states", "question_bank_configs"} {
		var count int
		if err := db.Get(&count, `SELECT COUNT(*) FROM `+table+` WHERE deleted_at IS NULL`); err != nil {
			t.Fatalf("count %s: %v", table, err)
		}
		if count != 1 {
			t.Errorf("%s rows after import = %d, want 1", table, count)
		}
	}
	// Import appends the sync and verification state groups.
	for _, group := range []string{
		serviceQuestionBank.AnalysisGroupSync,
		serviceQuestionBank.AnalysisGroupVerification,
	} {
		var record []byte
		if err := db.Get(&record, `SELECT record FROM question_bank_analysis
			WHERE question_bank_id = ? AND "group" = ? AND deleted_at IS NULL`, bankRow.ID, group); err != nil {
			t.Fatalf("read %s analysis: %v", group, err)
		}
		if len(record) == 0 || record[0] != '{' || strings.ContainsAny(string(record), "\n\t\r") {
			t.Errorf("%s record is not compact JSON: %q", group, record)
		}
		decoded, err := decodeRecord[syncStateRecord](record)
		if err != nil {
			t.Fatalf("decode %s record: %v", group, err)
		}
		if decoded.State != serviceQuestionBank.StatusSuccess || decoded.Timestamp <= 0 {
			t.Errorf("%s record = %+v", group, decoded)
		}
	}
	var sourceCount, chunkCount int
	if err := db.Get(&sourceCount, `SELECT COUNT(*) FROM question_sources WHERE question_bank_id = ? AND deleted_at IS NULL`, bankRow.ID); err != nil {
		t.Fatalf("count sources: %v", err)
	}
	if sourceCount != 5 {
		t.Errorf("question_sources rows after import = %d, want 5", sourceCount)
	}
	if err := db.Get(&chunkCount, `SELECT COUNT(*) FROM question_chunks c
		JOIN question_sources s ON s.id = c.question_source_id
		WHERE s.question_bank_id = ? AND s.deleted_at IS NULL AND c.deleted_at IS NULL`, bankRow.ID); err != nil {
		t.Fatalf("count chunks: %v", err)
	}
	if chunkCount != 8 {
		t.Errorf("question_chunks rows after import = %d, want 8", chunkCount)
	}

	var synced, verified int64
	if err := db.QueryRow(`SELECT sync_state, verified_state FROM question_bank_states WHERE question_bank_id = ?`, bankRow.ID).
		Scan(&synced, &verified); err != nil {
		t.Fatalf("read state: %v", err)
	}
	if verified != serviceQuestionBank.StatusSuccess || synced != serviceQuestionBank.StatusSuccess {
		t.Errorf("import state = %d / %d", verified, synced)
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
	for _, table := range []string{"question_sources", "question_chunks"} {
		var live int
		query := `SELECT COUNT(*) FROM question_sources WHERE deleted_at IS NULL`
		if table == "question_chunks" {
			query = `SELECT COUNT(*) FROM question_chunks WHERE deleted_at IS NULL`
		}
		if err := db.Get(&live, query); err != nil {
			t.Fatalf("count live %s: %v", table, err)
		}
		if live != 0 {
			t.Errorf("live %s rows after bank delete = %d, want 0", table, live)
		}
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
	if _, err := db.Exec(`INSERT INTO question_bank_states (question_bank_id, sync_state, verified_state, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?)`, bankID, serviceQuestionBank.StatusFailed, serviceQuestionBank.StatusPartial, at, at); err != nil {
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
	if list.Banks[0].VerifyStatus != serviceQuestionBank.StatusPartial || list.Banks[0].SyncStatus != serviceQuestionBank.StatusFailed {
		t.Errorf("stored states = %d / %d", list.Banks[0].VerifyStatus, list.Banks[0].SyncStatus)
	}

	if _, err := service.SyncBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: "missing-bank"}); err != nil {
		t.Fatalf("sync: %v", err)
	}
	var synced, verified int64
	if err := db.QueryRow(`SELECT sync_state, verified_state FROM question_bank_states
		WHERE question_bank_id = ? AND deleted_at IS NULL`, bankID).Scan(&synced, &verified); err != nil {
		t.Fatalf("read state: %v", err)
	}
	if verified != serviceQuestionBank.StatusPartial || synced != serviceQuestionBank.StatusFailed {
		t.Errorf("sync changed verify or did not keep sync failed: %d / %d", verified, synced)
	}

	checked, err := service.VerifyBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: "missing-bank"})
	if err != nil {
		t.Fatalf("verify: %v", err)
	}
	if checked.Status != serviceQuestionBank.StatusFailed {
		t.Errorf("verify status = %d, want failed", checked.Status)
	}
	if err := db.QueryRow(`SELECT sync_state, verified_state FROM question_bank_states
		WHERE question_bank_id = ? AND deleted_at IS NULL`, bankID).Scan(&synced, &verified); err != nil {
		t.Fatalf("read state: %v", err)
	}
	if verified != serviceQuestionBank.StatusFailed || synced != serviceQuestionBank.StatusFailed {
		t.Errorf("verify state = %d / %d", verified, synced)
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

// TestMarksPersistAcrossRestart checks that the mark columns are written to question_chunks and read back when a new
// service instance loads the same bank.
func TestMarksPersistAcrossRestart(t *testing.T) {
	source := copyBank(t, exampleBank(t))
	db, engine := openTestDatabase(t)
	root := filepath.Join(t.TempDir(), "qbank")

	start := func() *QuestionBankService {
		service := NewQuestionBankService()
		appCtx := &domainContext.AppContext{ConfigContext: testConfig(root)}
		if err := service.Init(domainService.ServiceContext{
			AppCtx:  appCtx,
			Engines: map[string]domainEngine.Engine{domainEngine.StoreDb: engine},
		}); err != nil {
			t.Fatalf("init service: %v", err)
		}
		return service
	}

	service := start()
	meta, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: source})
	if err != nil {
		t.Fatalf("import: %v", err)
	}
	sources, err := service.ListSources(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: meta.Key})
	if err != nil {
		t.Fatalf("list sources: %v", err)
	}
	chunks, err := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: meta.Key, SourceKey: sources[0].Key})
	if err != nil {
		t.Fatalf("list chunks: %v", err)
	}
	chunkID := chunks[0].ID
	if _, err := service.CollectChunk(serviceQuestionBank.ChunkMarkInputDto{
		UID: testUID, BankKey: meta.Key, SourceKey: sources[0].Key, ChunkID: chunkID, On: true,
	}); err != nil {
		t.Fatalf("collect: %v", err)
	}
	if _, err := service.MarkChunk(serviceQuestionBank.ChunkMarkInputDto{
		UID: testUID, BankKey: meta.Key, SourceKey: sources[0].Key, ChunkID: chunkID, On: true,
	}); err != nil {
		t.Fatalf("mark: %v", err)
	}

	var collected, marked, lastPracticed, practicedCount int64
	if err := db.QueryRow(`SELECT c.collected, c.marked, c.last_practiced, c.practiced_count
		FROM question_chunks c
		JOIN question_sources s ON s.id = c.question_source_id
		WHERE s.name = ? AND c.qchunk_id = ? AND c.deleted_at IS NULL`,
		sources[0].Name, chunkID).Scan(&collected, &marked, &lastPracticed, &practicedCount); err != nil {
		t.Fatalf("read chunk marks: %v", err)
	}
	if collected != 1 || marked != 1 || lastPracticed != 0 || practicedCount != 0 {
		t.Errorf("chunk row marks = %d/%d/%d/%d", collected, marked, lastPracticed, practicedCount)
	}

	restarted := start()
	reloaded, err := restarted.ListChunks(serviceQuestionBank.ChunkQueryDto{
		UID: testUID, BankKey: meta.Key, SourceKey: sources[0].Key,
	})
	if err != nil {
		t.Fatalf("list chunks after restart: %v", err)
	}
	if !reloaded[0].Collected || !reloaded[0].Marked {
		t.Errorf("marks did not survive restart: %+v", reloaded[0])
	}
}

// TestPracticeChunkPersistsAttempt checks that recording a practice attempt stamps the chunk row's timestamp and grows
// its practiced count by one, and that the list endpoint answers the updated values.
func TestPracticeChunkPersistsAttempt(t *testing.T) {
	service, db := newServiceWithDB(t, exampleBank(t))
	banks, err := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	if err != nil || len(banks.Banks) == 0 {
		t.Fatalf("list banks: %v %+v", err, banks)
	}
	key := banks.Banks[0].Key
	sources, err := service.ListSources(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil || len(sources) == 0 {
		t.Fatalf("list sources: %v %+v", err, sources)
	}
	chunks, err := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: key, SourceKey: sources[0].Key})
	if err != nil || len(chunks) == 0 {
		t.Fatalf("list chunks: %v %+v", err, chunks)
	}
	chunkID := chunks[0].ID

	first, err := service.PracticeChunk(serviceQuestionBank.ChunkPracticeInputDto{
		UID: testUID, BankKey: key, SourceKey: sources[0].Key, ChunkID: chunkID,
	})
	if err != nil {
		t.Fatalf("practice first: %v", err)
	}
	if first.PracticeCount != 1 || first.LastPracticed == "" {
		t.Errorf("first practice = %+v", first)
	}
	second, err := service.PracticeChunk(serviceQuestionBank.ChunkPracticeInputDto{
		UID: testUID, BankKey: key, SourceKey: sources[0].Key, ChunkID: chunkID,
	})
	if err != nil {
		t.Fatalf("practice second: %v", err)
	}
	if second.PracticeCount != 2 || second.LastPracticed == "" {
		t.Errorf("second practice = %+v", second)
	}

	var lastPracticed, practicedCount int64
	if err := db.QueryRow(`SELECT c.last_practiced, c.practiced_count
		FROM question_chunks c
		JOIN question_sources s ON s.id = c.question_source_id
		WHERE s.question_bank_id = (SELECT id FROM question_banks WHERE uid = ? AND deleted_at IS NULL LIMIT 1)
			AND s.name = ? AND c.qchunk_id = ? AND c.deleted_at IS NULL`,
		testUID, sources[0].Name, chunkID).Scan(&lastPracticed, &practicedCount); err != nil {
		t.Fatalf("read practiced row: %v", err)
	}
	if lastPracticed <= 0 || practicedCount != 2 {
		t.Errorf("stored practice = last %d count %d, want stamped and 2", lastPracticed, practicedCount)
	}

	listed, err := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: key, SourceKey: sources[0].Key})
	if err != nil {
		t.Fatalf("list chunks after practice: %v", err)
	}
	if listed[0].PracticeCount != 2 || listed[0].LastPracticed == "" {
		t.Errorf("listed practiced chunk = %+v", listed[0])
	}

	if _, err := service.PracticeChunk(serviceQuestionBank.ChunkPracticeInputDto{
		UID: testUID, BankKey: key, SourceKey: "no-such-source", ChunkID: chunkID,
	}); err == nil {
		t.Error("practice on an unknown source answered no error")
	}
}

// TestSyncAlignsSourcesAndChunksWithFilesystem edits a bank on disk so a source description and qtype change, a new
// source and chunk appear, a chunk id changes and an old source is removed, then checks that one sync aligns the
// database while preserving the marks of surviving chunks.
func TestSyncAlignsSourcesAndChunksWithFilesystem(t *testing.T) {
	source := copyBank(t, exampleBank(t))
	service, db := newServiceWithDB(t, "")
	meta, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: source})
	if err != nil {
		t.Fatalf("import: %v", err)
	}
	var bankID int64
	if err := db.Get(&bankID, `SELECT id FROM question_banks WHERE uid = ? AND deleted_at IS NULL`, testUID); err != nil {
		t.Fatalf("read bank id: %v", err)
	}

	// Mark QC-002 of source 2 before syncing so we can assert the mark survives the alignment.
	sources, err := service.ListSources(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: meta.Key})
	if err != nil {
		t.Fatalf("list sources: %v", err)
	}
	source2Key := ""
	for _, item := range sources {
		if item.Name == "example_qsource_2" {
			source2Key = item.Key
		}
	}
	if source2Key == "" {
		t.Fatal("source 2 was not indexed")
	}
	if _, err := service.CollectChunk(serviceQuestionBank.ChunkMarkInputDto{
		UID: testUID, BankKey: meta.Key, SourceKey: source2Key, ChunkID: "QC-002", On: true,
	}); err != nil {
		t.Fatalf("collect surviving chunk: %v", err)
	}
	if _, err := service.MarkChunk(serviceQuestionBank.ChunkMarkInputDto{
		UID: testUID, BankKey: meta.Key, SourceKey: source2Key, ChunkID: "QC-002", On: true,
	}); err != nil {
		t.Fatalf("mark surviving chunk: %v", err)
	}

	// Change the directory contents after import.
	manifestPath := filepath.Join(source, "manifest.yaml")
	content, err := os.ReadFile(manifestPath)
	if err != nil {
		t.Fatalf("read manifest: %v", err)
	}
	text := string(content)
	text = strings.Replace(text, `"单选题源, 每题一个正确选项"`, `"更新后的单选题源"`, 1)
	text = strings.Replace(text, `qtype: "descriptive"`, `qtype: "program"`, 1)

	chunkBlock := `        - id: "QC-003"
          path: "/qc-003"
          preceding: "/preceding.json"
          quetion: "/question.json"
          following: "/following.json"
          answer: "/answer.json"
`
	anchor := "      qchunkGroups:"
	if strings.Count(text, anchor) != 1 {
		t.Fatalf("expected one qchunkGroups anchor, got %d", strings.Count(text, anchor))
	}
	text = strings.Replace(text, anchor, chunkBlock+anchor, 1)

	start := strings.Index(text, `    - name: "example_qsource_2"`)
	end := strings.Index(text, `    - name: "example_qsource_3"`)
	if start < 0 || end < 0 || end <= start {
		t.Fatal("could not locate the second source block")
	}
	second := text[start:end]
	second = strings.Replace(second, `        - id: "QC-001"`, `        - id: "QC-100"`, 1)
	text = text[:start] + second + text[end:]

	start5 := strings.Index(text, `    - name: "example_qsource_5"`)
	if start5 < 0 {
		t.Fatal("could not locate source 5")
	}
	text = text[:start5] + `    - name: "example_qsource_6"
      path: "/emp_6"
      description: |
        "新增题源"
      qtype: "fill"
      qchunks:
        - id: "QC-001"
          path: "/qc-001"
          preceding: "/preceding.json"
          quetion: "/question.json"
          following: "/following.json"
          answer: "/answer.json"
`
	if err := os.WriteFile(manifestPath, []byte(text), 0o644); err != nil {
		t.Fatalf("write manifest: %v", err)
	}
	copyChunkDir(t, source, "emp_1", "qc-002", "emp_1", "qc-003")
	copyChunkDir(t, source, "emp_4", "qc-001", "emp_6", "qc-001")

	// Sync after the filesystem changed.
	synced, err := service.SyncBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: meta.Key})
	if err != nil {
		t.Fatalf("sync: %v", err)
	}
	if synced.SyncStatus != serviceQuestionBank.StatusSuccess {
		t.Errorf("sync status = %d", synced.SyncStatus)
	}

	// Source rows: five live sources, updated metadata, old source soft deleted.
	var liveSourceNames []string
	if err := db.Select(&liveSourceNames, `SELECT name FROM question_sources
		WHERE question_bank_id = ? AND deleted_at IS NULL ORDER BY name`, bankID); err != nil {
		t.Fatalf("read live sources: %v", err)
	}
	wantNames := []string{"example_qsource_1", "example_qsource_2", "example_qsource_3", "example_qsource_4", "example_qsource_6"}
	if strings.Join(liveSourceNames, ",") != strings.Join(wantNames, ",") {
		t.Errorf("live sources = %v, want %v", liveSourceNames, wantNames)
	}
	var description, qtype string
	if err := db.QueryRow(`SELECT description, question_type FROM question_sources
		WHERE question_bank_id = ? AND name = ? AND deleted_at IS NULL`,
		bankID, "example_qsource_1").Scan(&description, &qtype); err != nil {
		t.Fatalf("read source 1: %v", err)
	}
	if description != "更新后的单选题源" || qtype != "single.choice" {
		t.Errorf("source 1 = %q / %q", description, qtype)
	}
	if err := db.Get(&qtype, `SELECT question_type FROM question_sources
		WHERE question_bank_id = ? AND name = ? AND deleted_at IS NULL`, bankID, "example_qsource_4"); err != nil {
		t.Fatalf("read source 4: %v", err)
	}
	if qtype != "program" {
		t.Errorf("source 4 qtype = %q, want program", qtype)
	}
	var deletedSource int64
	if err := db.Get(&deletedSource, `SELECT deleted_at FROM question_sources
		WHERE question_bank_id = ? AND name = ?`, bankID, "example_qsource_5"); err != nil {
		t.Fatalf("read removed source: %v", err)
	}
	if deletedSource == 0 {
		t.Error("removed source was not soft deleted")
	}

	// Chunk rows: count matches the filesystem, renamed chunk is added then old soft deleted, marks preserved.
	var liveChunks int
	if err := db.Get(&liveChunks, `SELECT COUNT(*) FROM question_chunks c
		JOIN question_sources s ON s.id = c.question_source_id
		WHERE s.question_bank_id = ? AND s.deleted_at IS NULL AND c.deleted_at IS NULL`, bankID); err != nil {
		t.Fatalf("count live chunks: %v", err)
	}
	if liveChunks != 9 {
		t.Errorf("live chunks = %d, want 9", liveChunks)
	}
	var renamedLive, oldDeleted int
	if err := db.Get(&renamedLive, `SELECT COUNT(*) FROM question_chunks c
		JOIN question_sources s ON s.id = c.question_source_id
		WHERE s.question_bank_id = ? AND s.name = ? AND c.qchunk_id = ? AND c.deleted_at IS NULL`,
		bankID, "example_qsource_2", "QC-100"); err != nil {
		t.Fatalf("read renamed chunk: %v", err)
	}
	if err := db.Get(&oldDeleted, `SELECT COUNT(*) FROM question_chunks c
		JOIN question_sources s ON s.id = c.question_source_id
		WHERE s.question_bank_id = ? AND s.name = ? AND c.qchunk_id = ? AND c.deleted_at IS NOT NULL`,
		bankID, "example_qsource_2", "QC-001"); err != nil {
		t.Fatalf("read old chunk: %v", err)
	}
	if renamedLive != 1 || oldDeleted != 1 {
		t.Errorf("renamed chunk live = %d, old deleted = %d", renamedLive, oldDeleted)
	}
	var collected, marked int64
	if err := db.QueryRow(`SELECT c.collected, c.marked FROM question_chunks c
		JOIN question_sources s ON s.id = c.question_source_id
		WHERE s.question_bank_id = ? AND s.name = ? AND c.qchunk_id = ? AND c.deleted_at IS NULL`,
		bankID, "example_qsource_2", "QC-002").Scan(&collected, &marked); err != nil {
		t.Fatalf("read surviving chunk marks: %v", err)
	}
	if collected != 1 || marked != 1 {
		t.Errorf("surviving chunk marks = %d/%d, want 1/1", collected, marked)
	}
	var newChunkCollected int64
	if err := db.Get(&newChunkCollected, `SELECT c.collected FROM question_chunks c
		JOIN question_sources s ON s.id = c.question_source_id
		WHERE s.question_bank_id = ? AND s.name = ? AND c.qchunk_id = ? AND c.deleted_at IS NULL`,
		bankID, "example_qsource_1", "QC-003"); err != nil {
		t.Fatalf("read new chunk: %v", err)
	}
	if newChunkCollected != 0 {
		t.Error("new chunk was not inserted with empty marks")
	}

	// The in memory index answers the same state the database now holds.
	chunks, err := service.ListChunks(serviceQuestionBank.ChunkQueryDto{
		UID: testUID, BankKey: meta.Key, SourceKey: source2Key,
	})
	if err != nil {
		t.Fatalf("list chunks after sync: %v", err)
	}
	seen := map[string]serviceQuestionBank.ChunkDto{}
	for _, chunk := range chunks {
		seen[chunk.ID] = chunk
	}
	if _, ok := seen["QC-001"]; ok {
		t.Error("old chunk id stayed in the in memory index")
	}
	if q := seen["QC-100"]; q.ID == "" {
		t.Error("renamed chunk is missing from the in memory index")
	}
	if q := seen["QC-002"]; !q.Collected || !q.Marked {
		t.Errorf("surviving in memory marks = %+v", q)
	}
}

// copyChunkDir copies the four documents of one question chunk to another source/chunk directory under root.
func copyChunkDir(t *testing.T, root, fromSource, fromChunk, toSource, toChunk string) {
	t.Helper()

	from := filepath.Join(root, "qsources", fromSource, fromChunk)
	to := filepath.Join(root, "qsources", toSource, toChunk)
	if err := os.MkdirAll(to, 0o755); err != nil {
		t.Fatalf("mkdir chunk dir: %v", err)
	}
	for _, name := range documentNames {
		data, err := os.ReadFile(filepath.Join(from, name+".json"))
		if err != nil {
			t.Fatalf("read %s/%s: %v", from, name, err)
		}
		if err := os.WriteFile(filepath.Join(to, name+".json"), data, 0o644); err != nil {
			t.Fatalf("write %s/%s: %v", to, name, err)
		}
	}
}
