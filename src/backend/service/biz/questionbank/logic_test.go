package serviceQuestionBankImpl

import (
	"archive/zip"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jmoiron/sqlx"

	domainContext "github.com/wensboy/ticube/backend/domain/context"
	domainEngine "github.com/wensboy/ticube/backend/domain/engine"
	engineStore "github.com/wensboy/ticube/backend/domain/engine/store"
	domainService "github.com/wensboy/ticube/backend/domain/service"
	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
	serviceQuestionType "github.com/wensboy/ticube/backend/domain/service/biz/questiontype"
	engineStoreImpl "github.com/wensboy/ticube/backend/engine/store"
)

// stubConfig answers a configuration subtree the way the runtime does, so a test can build a service without a file.
type stubConfig map[string]any

func (s stubConfig) Kind() uint8 { return 1 }

func (s stubConfig) Lookup(key string) (any, bool) {
	value, found := s[key]
	return value, found
}

// testConfig builds the configuration a test runs with: a temporary root and export directory, the standard types the
// real document carries, and the document rules the checks below rely on.
const (
	// testUID is the owner the service tests act for.
	testUID = "uid-fixture"
	// testDatabaseKey is the ref key the service configuration names and the store engine registers.
	testDatabaseKey = "sqlite3.devSqlite.sql.db.store.engines"
	// questionBankMigration is applied by the tests themselves so the rows the service writes land in real tables.
	questionBankMigration = "../../../../data/migrate/sqlite/3_question_bank.up.sql"
	// questionStateMigration converts the state columns to the shared numeric scale.
	questionStateMigration = "../../../../data/migrate/sqlite/6_question_bank_state_numeric.up.sql"
	// questionSourceMigration creates the source and chunk tables the service aligns during import and sync.
	questionSourceMigration = "../../../../data/migrate/sqlite/5_question_source.up.sql"
	// questionConfigMigration adds the sync config column to question_bank_configs.
	questionConfigMigration = "../../../../data/migrate/sqlite/7_question_bank_config_sync.up.sql"
)

var testQuestionTypeInternal = []map[string]any{
	{"icon": "circle-dot", "key": "single.choice", "name": "单选", "description": "有且仅有一个正确选项", "shortcut": ""},
	{"icon": "list-checks", "key": "multiple.choice", "name": "多选", "description": "有多个正确选项", "shortcut": ""},
	{"icon": "check-check", "key": "judgement.choice", "name": "判断", "description": "true or false问题", "shortcut": ""},
	{"icon": "text-cursor-input", "key": "fill", "name": "填空", "description": "填入正确答案", "shortcut": ""},
	{"icon": "align-left", "key": "descriptive", "name": "表述", "description": "简答, 计算, 陈述", "shortcut": ""},
	{"icon": "code", "key": "program", "name": "程序", "description": "编写符合要求的程序", "shortcut": ""},
}

func testConfig(root string) stubConfig {
	internal := make([]any, 0, len(testQuestionTypeInternal))
	for _, entry := range testQuestionTypeInternal {
		internal = append(internal, entry)
	}
	return stubConfig{
		configKey: map[string]any{
			"root":     "local://" + root,
			"database": "ref://" + testDatabaseKey,
			"export": map[string]any{
				"dir": "local://" + filepath.Join(root, "exports"),
				"format": map[string]any{
					"available": []any{"zip", "tar.gz", "tar"},
					"default":   "tar",
				},
			},
			"verify": map[string]any{
				"requiredDocuments":   []any{"preceding", "question", "following", "answer"},
				"requireDocumentJSON": true,
			},
		},
		serviceQuestionType.ConfigKey: map[string]any{
			"internal": internal,
		},
	}
}

// newService builds a service over a fresh database and root and, when bankPath is not empty, imports that bank into
// the index so the tests below can ask about it.
func newService(t *testing.T, bankPath string) *QuestionBankService {
	t.Helper()

	service, _ := newServiceWithDB(t, bankPath)
	return service
}

// newServiceWithDB is newService plus the pool behind it, so a test can seed or inspect the question bank tables.
func newServiceWithDB(t *testing.T, bankPath string) (*QuestionBankService, *sqlx.DB) {
	t.Helper()

	return newServiceAt(t, filepath.Join(t.TempDir(), "qbank"), bankPath)
}

// newServiceAt builds the service over a chosen root, which is what lets a test assert the directory was created.
func newServiceAt(t *testing.T, root, bankPath string) (*QuestionBankService, *sqlx.DB) {
	t.Helper()

	db, engine := openTestDatabase(t)
	service := NewQuestionBankService()
	appCtx := &domainContext.AppContext{ConfigContext: testConfig(root)}
	if err := service.Init(domainService.ServiceContext{
		AppCtx:  appCtx,
		Engines: map[string]domainEngine.Engine{domainEngine.StoreDb: engine},
	}); err != nil {
		t.Fatalf("init: %v", err)
	}
	if bankPath != "" {
		if _, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: bankPath}); err != nil {
			t.Fatalf("import %s: %v", bankPath, err)
		}
	}
	return service, db
}

// openTestDatabase opens a fresh database with the question bank migration applied and registers it under the key the
// service configuration names.
func openTestDatabase(t *testing.T) (*sqlx.DB, domainEngine.Engine) {
	t.Helper()

	db, err := sqlx.Open("sqlite3", filepath.Join(t.TempDir(), "qbank.db"))
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	applyMigration(t, db, questionBankMigration)
	applyMigration(t, db, questionStateMigration)
	applyMigration(t, db, questionSourceMigration)
	applyMigration(t, db, questionConfigMigration)

	engine := engineStoreImpl.NewSQL()
	if !engine.Register(testDatabaseKey, engineStore.DriverSQLite3, db) {
		t.Fatal("register database")
	}
	return db, engine
}

// applyMigration runs the statements of a migration file, dropping the prose notes before splitting on semicolons.
func applyMigration(t *testing.T, db *sqlx.DB, path string) {
	t.Helper()

	content, err := os.ReadFile(path)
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

// exampleBank answers the bank that ships with the repository, found by walking up from the package directory.
func exampleBank(t *testing.T) string {
	t.Helper()

	dir, err := os.Getwd()
	if err != nil {
		t.Fatalf("working directory: %v", err)
	}
	for depth := 0; depth < 6; depth++ {
		candidate := filepath.Join(dir, "docs/biz/exampleqb")
		if info, statErr := os.Stat(candidate); statErr == nil && info.IsDir() {
			return candidate
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	t.Fatal("example bank not found above the package directory")
	return ""
}

// TestInitPreparesRoot checks that Init creates the configured root directory and keeps the export values and the
// question type set the rest of the service judges against.
func TestInitPreparesRoot(t *testing.T) {
	root := filepath.Join(t.TempDir(), "nested", "qbank")
	service, _ := newServiceAt(t, root, "")

	info, err := os.Stat(root)
	if err != nil || !info.IsDir() {
		t.Fatalf("root directory was not created: %v", err)
	}
	for _, entry := range testQuestionTypeInternal {
		qtype, _ := entry["key"].(string)
		if _, known := service.qtypes[qtype]; !known {
			t.Errorf("qtype %q was not kept by the service", qtype)
		}
	}

	exportConfig, err := service.ExportConfig()
	if err != nil {
		t.Fatalf("export config: %v", err)
	}
	if exportConfig.Dir != filepath.Join(root, "exports") {
		t.Errorf("export dir = %q, want %q", exportConfig.Dir, filepath.Join(root, "exports"))
	}
	if exportConfig.Format.Default != "tar" {
		t.Errorf("default format = %q, want tar", exportConfig.Format.Default)
	}
	if len(exportConfig.Format.Available) != 3 {
		t.Errorf("available formats = %v", exportConfig.Format.Available)
	}
}

// TestIndexAnswersImportedBank checks that the index answers what the imported manifest declared.
func TestIndexAnswersImportedBank(t *testing.T) {
	service := newService(t, exampleBank(t))

	list, err := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	if err != nil {
		t.Fatalf("list banks: %v", err)
	}
	if len(list.Banks) != 1 {
		t.Fatalf("banks = %d, want 1", len(list.Banks))
	}

	bank := list.Banks[0]
	if bank.Name != "exampleqb" {
		t.Errorf("name = %q", bank.Name)
	}
	if bank.Sources != 5 {
		t.Errorf("sources = %d, want 5", bank.Sources)
	}
	if bank.Chunks != 8 {
		t.Errorf("chunks = %d, want 8", bank.Chunks)
	}
	if bank.VerifyStatus != serviceQuestionBank.StatusSuccess {
		t.Errorf("verify status = %d", bank.VerifyStatus)
	}
}

// TestListSourcesAndChunks checks the type mapping and that the four documents arrive as the files hold them.
func TestListSourcesAndChunks(t *testing.T) {
	service := newService(t, exampleBank(t))
	bank, _ := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	key := bank.Banks[0].Key

	sources, err := service.ListSources(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("list sources: %v", err)
	}
	if len(sources) != 5 {
		t.Fatalf("sources = %d, want 5", len(sources))
	}
	// The manifest spells it single_choice; the map turns it into the value the parser supports.
	if sources[0].Qtype != "single.choice" {
		t.Errorf("first source qtype = %q", sources[0].Qtype)
	}

	chunks, err := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: key, SourceKey: sources[0].Key})
	if err != nil {
		t.Fatalf("list chunks: %v", err)
	}
	if len(chunks) == 0 {
		t.Fatal("first source has no chunks")
	}
	chunk := chunks[0]
	if chunk.Question == "" {
		t.Error("chunk has no question text")
	}
	for name, document := range map[string]string{
		"preceding": chunk.Preceding,
		"prompt":    chunk.Prompt,
		"following": chunk.Following,
		"answer":    chunk.Answer,
	} {
		if document == "" {
			t.Errorf("%s: %s document is empty", chunk.ID, name)
		}
	}
}

// TestUnknownKeysAnswerErrors checks that a key the index does not hold answers the published error rather than an
// empty answer.
func TestUnknownKeysAnswerErrors(t *testing.T) {
	service := newService(t, exampleBank(t))
	bank, _ := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	key := bank.Banks[0].Key

	if _, err := service.BankMeta(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: "no-such-bank"}); err == nil {
		t.Error("unknown bank answered no error")
	}
	if _, err := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: key, SourceKey: "no-such-source"}); err == nil {
		t.Error("unknown source answered no error")
	}
	if _, err := service.CollectChunk(serviceQuestionBank.ChunkMarkInputDto{UID: testUID,
		BankKey: key, SourceKey: "no-such-source", ChunkID: "QC-001", On: true,
	}); err == nil {
		t.Error("unknown source accepted a mark")
	}
}

// TestImportExportRoundTrip copies the example bank into a temporary directory, imports it, exports it as an archive,
// and imports the archive's content again: the index has to answer the same questions both times.
func TestImportExportRoundTrip(t *testing.T) {
	source := exampleBank(t)
	copyRoot := copyBank(t, source)

	// A service with no configured root: everything it holds comes from the import below.
	service := newService(t, "")

	meta, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: copyRoot})
	if err != nil {
		t.Fatalf("import: %v", err)
	}
	if meta.Sources != 5 {
		t.Errorf("imported sources = %d, want 5", meta.Sources)
	}

	// A second import of the same bank is refused unless it is asked to replace.
	if _, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: copyRoot}); err == nil {
		t.Error("importing the same bank twice answered no error")
	}
	if _, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: copyRoot, Replace: true}); err != nil {
		t.Errorf("replace import: %v", err)
	}

	target := t.TempDir()
	result, err := service.ExportBank(serviceQuestionBank.ExportInputDto{UID: testUID,
		BankKey: meta.Key,
		Path:    target,
		Name:    "exported",
		Format:  "zip",
	})
	if err != nil {
		t.Fatalf("export: %v", err)
	}
	if !strings.HasSuffix(result.Path, "exported.zip") {
		t.Errorf("archive path = %q", result.Path)
	}
	if result.Chunks != meta.Chunks {
		t.Errorf("exported chunks = %d, want %d", result.Chunks, meta.Chunks)
	}

	// The archive has to be readable by the importer: unpack it and read the manifest back.
	unpacked := unpackZip(t, result.Path, t.TempDir())
	reimported := newService(t, "")
	again, err := reimported.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: unpacked})
	if err != nil {
		t.Fatalf("import exported bank: %v", err)
	}
	if again.Name != meta.Name || again.Chunks != meta.Chunks || again.Sources != meta.Sources {
		t.Errorf("reimported %+v, want %+v", again, meta)
	}

	sources, _ := reimported.ListSources(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: again.Key})
	first, _ := reimported.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: again.Key, SourceKey: sources[0].Key})
	original, _ := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: meta.Key, SourceKey: "example-qsource-1"})
	if len(first) != len(original) {
		t.Fatalf("chunks after round trip = %d, want %d", len(first), len(original))
	}
	if first[0].Question != original[0].Question {
		t.Errorf("question text changed: %q vs %q", first[0].Question, original[0].Question)
	}
}

// TestVerifyReportsBrokenQuestion checks that a bank with a missing document imports and reports the gap instead of
// being refused outright.
func TestVerifyReportsBrokenQuestion(t *testing.T) {
	copyRoot := copyBank(t, exampleBank(t))

	// Remove one of the four documents from the first question.
	broken := filepath.Join(copyRoot, "qsources", "emp_1", "qc-001", "following.json")
	if err := os.Remove(broken); err != nil {
		t.Fatalf("remove document: %v", err)
	}

	service := newService(t, "")
	meta, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: copyRoot})
	if err != nil {
		t.Fatalf("import: %v", err)
	}
	if meta.VerifyStatus != serviceQuestionBank.StatusPartial {
		t.Errorf("verify status = %d, want partial", meta.VerifyStatus)
	}

	result, err := service.VerifyBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: meta.Key})
	if err != nil {
		t.Fatalf("verify: %v", err)
	}
	if result.Status != serviceQuestionBank.StatusPartial || len(result.Findings) == 0 {
		t.Errorf("verify result = %+v", result)
	}
	found := false
	for _, finding := range result.Findings {
		if finding.Key == "QC-001" && strings.Contains(finding.Message, "following") {
			found = true
		}
	}
	if !found {
		t.Errorf("no finding names the missing document: %+v", result.Findings)
	}
}

// TestVerifyReportsUnknownQtype checks that a source whose mapped type is not in the configured set is reported.
func TestVerifyReportsUnknownQtype(t *testing.T) {
	copyRoot := copyBank(t, exampleBank(t))
	manifestPath := filepath.Join(copyRoot, "manifest.yaml")
	content, err := os.ReadFile(manifestPath)
	if err != nil {
		t.Fatalf("read manifest: %v", err)
	}
	updated := strings.Replace(string(content), `qtype: "single_choice"`, `qtype: "unknown.type"`, 1)
	if updated == string(content) {
		t.Fatal("example manifest does not carry the expected source type")
	}
	if err := os.WriteFile(manifestPath, []byte(updated), 0o644); err != nil {
		t.Fatalf("write manifest: %v", err)
	}

	service := newService(t, "")
	meta, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: copyRoot})
	if err != nil {
		t.Fatalf("import: %v", err)
	}
	if meta.VerifyStatus != serviceQuestionBank.StatusPartial {
		t.Errorf("verify status = %d, want partial", meta.VerifyStatus)
	}

	result, err := service.VerifyBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: meta.Key})
	if err != nil {
		t.Fatalf("verify: %v", err)
	}
	found := false
	for _, finding := range result.Findings {
		if finding.Scope == "source" && strings.Contains(finding.Message, "unknown qtype") {
			found = true
		}
	}
	if !found {
		t.Errorf("no finding names the unknown qtype: %+v", result.Findings)
	}
}

// TestMarksAndAnalysis checks that the marks a reader puts on questions survive and are counted.
func TestMarksAndAnalysis(t *testing.T) {
	service := newService(t, exampleBank(t))
	bank, _ := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	key := bank.Banks[0].Key
	sources, _ := service.ListSources(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	chunks, _ := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: key, SourceKey: sources[0].Key})
	id := chunks[0].ID

	if _, err := service.CollectChunk(serviceQuestionBank.ChunkMarkInputDto{UID: testUID,
		BankKey: key, SourceKey: sources[0].Key, ChunkID: id, On: true,
	}); err != nil {
		t.Fatalf("collect: %v", err)
	}
	marked, err := service.MarkChunk(serviceQuestionBank.ChunkMarkInputDto{UID: testUID,
		BankKey: key, SourceKey: sources[0].Key, ChunkID: id, On: true,
	})
	if err != nil {
		t.Fatalf("mark: %v", err)
	}
	if !marked.Collected || !marked.Marked {
		t.Errorf("marks lost: %+v", marked)
	}

	listed, err := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: key, SourceKey: sources[0].Key})
	if err != nil {
		t.Fatalf("list chunks: %v", err)
	}
	if !listed[0].Collected || !listed[0].Marked {
		t.Errorf("listed marks lost: %+v", listed[0])
	}
	split, err := service.RetrievePractisedVsUnpractised(serviceQuestionBank.RetrieveOptionDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("coverage: %v", err)
	}
	if split.Practised != 0 || split.Unpractised != bank.Banks[0].Chunks {
		t.Errorf("coverage = %+v, want 0 / %d", split, bank.Banks[0].Chunks)
	}
}

// TestReloadKeepsMarks checks that re-reading a bank from disk keeps the practice state a reader put on it.
func TestReloadKeepsMarks(t *testing.T) {
	service := newService(t, exampleBank(t))
	bank, _ := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	key := bank.Banks[0].Key
	sources, _ := service.ListSources(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	chunks, _ := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: key, SourceKey: sources[0].Key})

	if _, err := service.CollectChunk(serviceQuestionBank.ChunkMarkInputDto{UID: testUID,
		BankKey: key, SourceKey: sources[0].Key, ChunkID: chunks[0].ID, On: true,
	}); err != nil {
		t.Fatalf("collect: %v", err)
	}

	if _, err := service.ReloadBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key}); err != nil {
		t.Fatalf("reload: %v", err)
	}
	reloaded, err := service.ListChunks(serviceQuestionBank.ChunkQueryDto{UID: testUID, BankKey: key, SourceKey: sources[0].Key})
	if err != nil {
		t.Fatalf("list chunks: %v", err)
	}
	if !reloaded[0].Collected {
		t.Error("reload dropped the collection mark")
	}
}

// TestBankConfig checks the grouped configuration document: the schema, defaults and stored values an import starts
// with, and the refusals for values the service does not accept.
func TestBankConfig(t *testing.T) {
	service := newService(t, exampleBank(t))
	bank, _ := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	key := bank.Banks[0].Key

	config, err := service.BankConfig(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("config: %v", err)
	}
	if len(config.Schema) == 0 {
		t.Error("config schema is empty")
	}
	syncValues := config.Values["sync"]
	if syncValues["mode"] != serviceQuestionBank.SyncModeAuto ||
		syncValues["interval"] != "12 h" ||
		syncValues["overlayMode"] != serviceQuestionBank.OverlayModeStacked {
		t.Errorf("default values = %+v", syncValues)
	}
	wantSource := bank.Banks[0].Path
	if syncValues["source"] != wantSource {
		t.Errorf("default source = %v, want %s", syncValues["source"], wantSource)
	}
	if config.Defaults["sync"]["mode"] != serviceQuestionBank.SyncModeAuto {
		t.Errorf("defaults = %+v", config.Defaults)
	}

	updated, err := service.UpdateBankConfig(serviceQuestionBank.BankConfigInputDto{
		UID: testUID, BankKey: key, Group: "sync",
		Values: map[string]any{
			"mode":        serviceQuestionBank.SyncModeManual,
			"source":      "/tmp/upstream-bank",
			"interval":    "30 m",
			"overlayMode": serviceQuestionBank.OverlayModeMerge,
		},
	})
	if err != nil {
		t.Fatalf("update config: %v", err)
	}
	if updated.Values["sync"]["mode"] != serviceQuestionBank.SyncModeManual ||
		updated.Values["sync"]["source"] != "/tmp/upstream-bank" ||
		updated.Values["sync"]["interval"] != "30 m" ||
		updated.Values["sync"]["overlayMode"] != serviceQuestionBank.OverlayModeMerge {
		t.Errorf("updated = %+v", updated.Values)
	}

	if _, err := service.UpdateBankConfig(serviceQuestionBank.BankConfigInputDto{
		UID: testUID, BankKey: key, Group: "sync", Values: map[string]any{"mode": "whatever"},
	}); err == nil {
		t.Error("unknown sync mode accepted")
	}
	if _, err := service.UpdateBankConfig(serviceQuestionBank.BankConfigInputDto{
		UID: testUID, BankKey: key, Group: "sync", Values: map[string]any{"interval": "soon"},
	}); err == nil {
		t.Error("invalid interval accepted")
	}
	if _, err := service.UpdateBankConfig(serviceQuestionBank.BankConfigInputDto{
		UID: testUID, BankKey: key, Group: "sync", Values: map[string]any{"overlayMode": "whatever"},
	}); err == nil {
		t.Error("unknown overlay mode accepted")
	}
	if _, err := service.UpdateBankConfig(serviceQuestionBank.BankConfigInputDto{
		UID: testUID, BankKey: key, Group: "other", Values: map[string]any{},
	}); err == nil {
		t.Error("unknown config group accepted")
	}
}

// TestSyncStampsTheMoment checks that a sync re-reads the bank and records when it happened.
func TestSyncStampsTheMoment(t *testing.T) {
	service := newService(t, exampleBank(t))
	bank, _ := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	key := bank.Banks[0].Key

	synced, err := service.SyncBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("sync: %v", err)
	}
	if synced.SyncStatus != serviceQuestionBank.StatusSuccess || synced.SyncedAt == "" {
		t.Errorf("sync result = %+v", synced)
	}
}

// copyBank copies a bank directory into a temporary one, so a test can break a copy without touching the repository.
func copyBank(t *testing.T, source string) string {
	t.Helper()

	target := t.TempDir()
	err := filepath.Walk(source, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		relative, err := filepath.Rel(source, path)
		if err != nil {
			return err
		}
		destination := filepath.Join(target, relative)
		if info.IsDir() {
			return os.MkdirAll(destination, 0o755)
		}
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		return os.WriteFile(destination, data, 0o644)
	})
	if err != nil {
		t.Fatalf("copy bank: %v", err)
	}
	return target
}

// unpackZip extracts an archive into a directory and answers that directory.
func unpackZip(t *testing.T, archive, target string) string {
	t.Helper()

	reader, err := zip.OpenReader(archive)
	if err != nil {
		t.Fatalf("open archive: %v", err)
	}
	defer reader.Close()

	for _, file := range reader.File {
		destination := filepath.Join(target, file.Name)
		if err := os.MkdirAll(filepath.Dir(destination), 0o755); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
		handle, err := file.Open()
		if err != nil {
			t.Fatalf("open entry: %v", err)
		}
		data, err := io.ReadAll(handle)
		handle.Close()
		if err != nil {
			t.Fatalf("read entry: %v", err)
		}
		if err := os.WriteFile(destination, data, 0o644); err != nil {
			t.Fatalf("write entry: %v", err)
		}
	}
	return target
}

// TestPracticeWritesSurviveConcurrentRequests runs the two writes one board check issues at once - PracticeChunk and
// RecordPassedPerSource - in parallel and checks that every attempt is persisted without a database lock error.
func TestPracticeWritesSurviveConcurrentRequests(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "concurrent.db")
	db, err := engineStoreImpl.OpenDB(engineStoreImpl.DBConfig{
		Name:   "concurrent",
		Driver: engineStore.DriverSQLite3,
		DSN:    "sqlite://" + dbPath,
		Options: []string{
			"_journal_mode=WAL", "_synchronous=NORMAL", "_busy_timeout=5000", "_txlock=immediate", "_foreign_keys=OFF",
		},
	})
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	applyMigration(t, db, questionBankMigration)
	applyMigration(t, db, questionStateMigration)
	applyMigration(t, db, questionSourceMigration)
	applyMigration(t, db, questionConfigMigration)
	engine := engineStoreImpl.NewSQL()
	if !engine.Register(testDatabaseKey, engineStore.DriverSQLite3, db) {
		t.Fatal("register database")
	}

	root := filepath.Join(t.TempDir(), "qbank")
	service := NewQuestionBankService()
	appCtx := &domainContext.AppContext{ConfigContext: testConfig(root)}
	if err := service.Init(domainService.ServiceContext{
		AppCtx:  appCtx,
		Engines: map[string]domainEngine.Engine{domainEngine.StoreDb: engine},
	}); err != nil {
		t.Fatalf("init: %v", err)
	}
	if _, err := service.ImportBank(serviceQuestionBank.ImportInputDto{UID: testUID, Path: exampleBank(t)}); err != nil {
		t.Fatalf("import: %v", err)
	}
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
	var bankID int64
	if err := db.Get(&bankID, `SELECT id FROM question_banks WHERE uid = ? AND deleted_at IS NULL LIMIT 1`, testUID); err != nil {
		t.Fatalf("read bank id: %v", err)
	}

	const attempts = 12
	var group sync.WaitGroup
	failures := make(chan error, attempts*2)
	for index := 0; index < attempts; index++ {
		group.Add(2)
		go func() {
			defer group.Done()
			if _, practiceErr := service.PracticeChunk(serviceQuestionBank.ChunkPracticeInputDto{
				UID: testUID, BankKey: key, SourceKey: sources[0].Key, ChunkID: chunks[0].ID,
			}); practiceErr != nil {
				failures <- practiceErr
			}
		}()
		go func(attempt int) {
			defer group.Done()
			if recordErr := service.RecordPassedPerSource(serviceQuestionBank.PassedPerSourceDto{
				UID: testUID, BankKey: key, Qsource: sources[0].Qsource, Qchunk: chunks[0].Qchunk,
				VerifiedState: serviceQuestionBank.StatusSuccess,
				Timestamp:     time.Now().Unix() + int64(attempt),
			}); recordErr != nil {
				failures <- recordErr
			}
		}(index)
	}
	group.Wait()
	close(failures)
	for failure := range failures {
		t.Errorf("concurrent write failed: %v", failure)
	}

	var practicedCount int64
	if err := db.Get(&practicedCount, `SELECT practiced_count FROM question_chunks WHERE id = ?`, chunks[0].Qchunk); err != nil {
		t.Fatalf("read practiced count: %v", err)
	}
	if practicedCount != attempts {
		t.Errorf("practiced_count = %d, want %d", practicedCount, attempts)
	}
	var passedRows int
	if err := db.Get(&passedRows, `SELECT COUNT(*) FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ?`, bankID, serviceQuestionBank.AnalysisGroupPassedPerSource); err != nil {
		t.Fatalf("count passed rows: %v", err)
	}
	if passedRows != attempts {
		t.Errorf("passed_per_source rows = %d, want %d", passedRows, attempts)
	}
}
