package serviceQuestionBankImpl

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	domainContext "github.com/wensboy/ticube/backend/domain/context"
	domainEngine "github.com/wensboy/ticube/backend/domain/engine"
	engineStore "github.com/wensboy/ticube/backend/domain/engine/store"
	domainService "github.com/wensboy/ticube/backend/domain/service"
	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
	engineStoreImpl "github.com/wensboy/ticube/backend/engine/store"
)

// rewriteManifestVersion updates the version and optional description of a copied bank manifest.
func rewriteManifestVersion(t *testing.T, directory, version, description string) {
	t.Helper()
	path := filepath.Join(directory, "manifest.yaml")
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read manifest: %v", err)
	}
	text := string(raw)
	lines := strings.Split(text, "\n")
	for index, line := range lines {
		if strings.HasPrefix(strings.TrimSpace(line), "version:") {
			lines[index] = `  version: "` + version + `"`
			break
		}
	}
	text = strings.Join(lines, "\n")
	if description != "" {
		text = strings.Replace(text, `description: "示例题库描述, 用于作为标准演示定义结构"`, `description: "`+description+`"`, 1)
	}
	if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
		t.Fatalf("write manifest: %v", err)
	}
}

// setSyncConfig writes the sync group of a bank so tests can choose the source and overlay mode explicitly.
func setSyncConfig(t *testing.T, service *QuestionBankService, key, source, mode, interval, overlayMode string) {
	t.Helper()
	if _, err := service.UpdateBankConfig(serviceQuestionBank.BankConfigInputDto{
		UID: testUID, BankKey: key, Group: "sync",
		Values: map[string]any{
			"mode":        mode,
			"source":      source,
			"interval":    interval,
			"overlayMode": overlayMode,
		},
	}); err != nil {
		t.Fatalf("update sync config: %v", err)
	}
}

// TestBankConfigPersistsSyncGroupAndRestartLoadsIt checks that the sync group is stored as compact JSON in its own
// column, the raw source template survives an edit of a sibling field, and a restarted service reads it from the DB.
func TestBankConfigPersistsSyncGroupAndRestartLoadsIt(t *testing.T) {
	root := filepath.Join(t.TempDir(), "qbank")
	service, db := newServiceAt(t, root, copyBank(t, exampleBank(t)))
	banks, err := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	if err != nil || len(banks.Banks) == 0 {
		t.Fatalf("list banks: %v %+v", err, banks)
	}
	key := banks.Banks[0].Key

	initial, err := service.BankConfig(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("initial config: %v", err)
	}
	renderedSource, _ := initial.Values["sync"]["source"].(string)
	if renderedSource == "" {
		t.Fatal("initial source is empty")
	}
	if _, err := service.UpdateBankConfig(serviceQuestionBank.BankConfigInputDto{
		UID: testUID, BankKey: key, Group: "sync",
		Values: map[string]any{
			"mode":        serviceQuestionBank.SyncModeAuto,
			"source":      renderedSource,
			"interval":    "45 m",
			"overlayMode": serviceQuestionBank.OverlayModeBackup,
		},
	}); err != nil {
		t.Fatalf("update config: %v", err)
	}

	var stored []byte
	if err := db.Get(&stored, `SELECT sync FROM question_bank_configs WHERE deleted_at IS NULL LIMIT 1`); err != nil {
		t.Fatalf("read sync column: %v", err)
	}
	if len(stored) == 0 || stored[0] != '{' || strings.ContainsAny(string(stored), "\n\t\r") {
		t.Errorf("sync payload is not compact JSON: %q", stored)
	}
	record, err := decodeRecord[syncConfigRecord](stored)
	if err != nil {
		t.Fatalf("decode sync payload: %v", err)
	}
	if record.Mode != serviceQuestionBank.SyncModeAuto || record.Source != renderedSource ||
		record.Interval != "45 m" || record.OverlayMode != serviceQuestionBank.OverlayModeBackup {
		t.Errorf("stored sync record = %+v", record)
	}

	if err := service.Deinit(); err != nil {
		t.Fatalf("deinit first service: %v", err)
	}
	engine := engineStoreImpl.NewSQL()
	if !engine.Register(testDatabaseKey, engineStore.DriverSQLite3, db) {
		t.Fatal("register database")
	}
	restarted := NewQuestionBankService()
	if err := restarted.Init(domainService.ServiceContext{
		AppCtx:  &domainContext.AppContext{ConfigContext: testConfig(root)},
		Engines: map[string]domainEngine.Engine{domainEngine.StoreDb: engine},
	}); err != nil {
		t.Fatalf("init restarted service: %v", err)
	}
	t.Cleanup(func() { _ = restarted.Deinit() })

	reloaded, err := restarted.BankConfig(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("reloaded config: %v", err)
	}
	if reloaded.Values["sync"]["interval"] != "45 m" ||
		reloaded.Values["sync"]["overlayMode"] != serviceQuestionBank.OverlayModeBackup ||
		reloaded.Values["sync"]["mode"] != serviceQuestionBank.SyncModeAuto ||
		reloaded.Values["sync"]["source"] != renderedSource {
		t.Errorf("reloaded sync values = %+v", reloaded.Values["sync"])
	}
}

// TestAutoSyncMonitorSyncsDueBankAndRecordsAnalysis switches a bank to auto with a short interval and waits for the
// monitor started in Init to append a sync analysis record.
func TestAutoSyncMonitorSyncsDueBankAndRecordsAnalysis(t *testing.T) {
	service, db := newServiceWithDB(t, copyBank(t, exampleBank(t)))
	t.Cleanup(func() { _ = service.Deinit() })
	banks, err := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	if err != nil || len(banks.Banks) == 0 {
		t.Fatalf("list banks: %v %+v", err, banks)
	}
	key := banks.Banks[0].Key
	bankID := testBankID(t, db)

	var before int
	if err := db.Get(&before, `SELECT COUNT(*) FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ?`, bankID, serviceQuestionBank.AnalysisGroupSync); err != nil {
		t.Fatalf("count initial sync records: %v", err)
	}
	config, err := service.BankConfig(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("config: %v", err)
	}
	source, _ := config.Values["sync"]["source"].(string)
	setSyncConfig(t, service, key, source, serviceQuestionBank.SyncModeAuto, "40 ms", serviceQuestionBank.OverlayModeMerge)

	deadline := time.Now().Add(2 * time.Second)
	after := before
	for time.Now().Before(deadline) {
		if err := db.Get(&after, `SELECT COUNT(*) FROM question_bank_analysis
			WHERE question_bank_id = ? AND "group" = ?`, bankID, serviceQuestionBank.AnalysisGroupSync); err != nil {
			t.Fatalf("count sync records: %v", err)
		}
		if after > before {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if after <= before {
		t.Fatalf("auto sync did not append an analysis record: before %d after %d", before, after)
	}
}

// TestSyncOverlayMerge checks that merge writes the newer source over the current directory and keeps the DB path.
func TestSyncOverlayMerge(t *testing.T) {
	root := filepath.Join(t.TempDir(), "qbank")
	current := copyBank(t, exampleBank(t))
	source := copyBank(t, exampleBank(t))
	rewriteManifestVersion(t, source, "2.0.0", "上游新版")
	if err := os.WriteFile(filepath.Join(source, "merge-marker.txt"), []byte("new"), 0o644); err != nil {
		t.Fatalf("write source marker: %v", err)
	}
	service, db := newServiceAt(t, root, current)
	t.Cleanup(func() { _ = service.Deinit() })
	banks, _ := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	key := banks.Banks[0].Key
	setSyncConfig(t, service, key, source, serviceQuestionBank.SyncModeManual, "12 h", serviceQuestionBank.OverlayModeMerge)

	synced, err := service.SyncBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("sync: %v", err)
	}
	if synced.Version != "2.0.0" || synced.Description != "上游新版" {
		t.Errorf("synced meta = %+v", synced)
	}
	if filepath.Clean(synced.Path) != filepath.Clean(current) {
		t.Errorf("merge changed path to %q, want %q", synced.Path, current)
	}
	if _, err := os.Stat(filepath.Join(current, "merge-marker.txt")); err != nil {
		t.Errorf("merge did not copy the new file: %v", err)
	}
	var count int
	if err := db.Get(&count, `SELECT COUNT(*) FROM question_banks WHERE uid = ? AND deleted_at IS NULL`, testUID); err != nil {
		t.Fatalf("count banks: %v", err)
	}
	if count != 1 {
		t.Errorf("bank rows = %d, want 1", count)
	}
}

// TestSyncOverlayStacked checks that stacked writes the newer version under root/<key>/<version>, moves the DB path
// there and records the fallback chain to the previous version.
func TestSyncOverlayStacked(t *testing.T) {
	root := filepath.Join(t.TempDir(), "qbank")
	current := copyBank(t, exampleBank(t))
	source := copyBank(t, exampleBank(t))
	rewriteManifestVersion(t, source, "2.0.0", "堆栈新版")
	service, db := newServiceAt(t, root, current)
	t.Cleanup(func() { _ = service.Deinit() })
	banks, _ := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	key := banks.Banks[0].Key
	setSyncConfig(t, service, key, source, serviceQuestionBank.SyncModeManual, "12 h", serviceQuestionBank.OverlayModeStacked)

	synced, err := service.SyncBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("sync: %v", err)
	}
	wantPath := filepath.Join(root, key, "2.0.0")
	if filepath.Clean(synced.Path) != filepath.Clean(wantPath) {
		t.Errorf("stacked path = %q, want %q", synced.Path, wantPath)
	}
	if synced.FallbackVersion != "1.0.0" || synced.FallbackPath == "" {
		t.Errorf("stacked fallback = %q / %q", synced.FallbackVersion, synced.FallbackPath)
	}
	if !filepath.IsAbs(synced.FallbackPath) || filepath.Clean(synced.FallbackPath) != filepath.Clean(current) {
		t.Errorf("stacked fallback target = %q, want absolute %q", synced.FallbackPath, current)
	}
	if _, err := os.Stat(filepath.Join(current, "manifest.yaml")); err != nil {
		t.Errorf("stacked removed the previous version directory: %v", err)
	}
	var storedPath string
	var count int
	if err := db.Get(&storedPath, `SELECT path FROM question_banks WHERE uid = ? AND deleted_at IS NULL LIMIT 1`, testUID); err != nil {
		t.Fatalf("read bank path: %v", err)
	}
	if filepath.Clean(storedPath) != filepath.Clean(wantPath) {
		t.Errorf("db bank path = %q, want %q", storedPath, wantPath)
	}
	if err := db.Get(&count, `SELECT COUNT(*) FROM question_banks WHERE uid = ? AND deleted_at IS NULL`, testUID); err != nil {
		t.Fatalf("count banks: %v", err)
	}
	if count != 1 {
		t.Errorf("stacked inserted extra bank rows: %d", count)
	}

	// The same version is not stacked twice: the path and version stay put.
	again, err := service.SyncBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("second sync: %v", err)
	}
	if filepath.Clean(again.Path) != filepath.Clean(wantPath) || again.Version != "2.0.0" {
		t.Errorf("same version sync changed bank: %+v", again)
	}
}

// TestSyncOverlayBackup checks that backup keeps the current directory path, stores one old copy under the service
// root and points the new manifest fallback at that copy.
func TestSyncOverlayBackup(t *testing.T) {
	root := filepath.Join(t.TempDir(), "qbank")
	current := copyBank(t, exampleBank(t))
	source := copyBank(t, exampleBank(t))
	rewriteManifestVersion(t, source, "2.0.0", "备份新版")
	if err := os.WriteFile(filepath.Join(source, "backup-marker.txt"), []byte("new"), 0o644); err != nil {
		t.Fatalf("write source marker: %v", err)
	}
	service, _ := newServiceAt(t, root, current)
	t.Cleanup(func() { _ = service.Deinit() })
	banks, _ := service.ListBanks(serviceQuestionBank.BankListQueryDto{UID: testUID})
	key := banks.Banks[0].Key
	setSyncConfig(t, service, key, source, serviceQuestionBank.SyncModeManual, "12 h", serviceQuestionBank.OverlayModeBackup)

	synced, err := service.SyncBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key})
	if err != nil {
		t.Fatalf("sync: %v", err)
	}
	if filepath.Clean(synced.Path) != filepath.Clean(current) {
		t.Errorf("backup changed path to %q, want %q", synced.Path, current)
	}
	if synced.Version != "2.0.0" || synced.FallbackVersion != "1.0.0" {
		t.Errorf("backup meta = %+v", synced)
	}
	backupDir := filepath.Join(root, key)
	if !filepath.IsAbs(synced.FallbackPath) || filepath.Clean(synced.FallbackPath) != filepath.Clean(backupDir) {
		t.Errorf("backup fallback target = %q, want absolute %q", synced.FallbackPath, backupDir)
	}
	backupManifest, err := testParser().Serialize(backupDir)
	if err != nil {
		t.Fatalf("parse backup manifest: %v", err)
	}
	if backupManifest.meta.Version != "1.0.0" {
		t.Errorf("backup version = %q, want 1.0.0", backupManifest.meta.Version)
	}
	if _, err := os.Stat(filepath.Join(current, "backup-marker.txt")); err != nil {
		t.Errorf("backup did not merge the new file: %v", err)
	}

	rewriteManifestVersion(t, source, "3.0.0", "再次备份")
	if _, err := service.SyncBank(serviceQuestionBank.BankQueryDto{UID: testUID, BankKey: key}); err != nil {
		t.Fatalf("second sync: %v", err)
	}
	backupManifest, err = testParser().Serialize(backupDir)
	if err != nil {
		t.Fatalf("parse second backup manifest: %v", err)
	}
	if backupManifest.meta.Version != "2.0.0" {
		t.Errorf("second backup version = %q, want 2.0.0", backupManifest.meta.Version)
	}
}

// TestConfigSchemaKeepsDefaultFieldOrder checks the rendered schema keeps the field order of default.json instead of
// alphabetical map key order.
func TestConfigSchemaKeepsDefaultFieldOrder(t *testing.T) {
	encoded, err := json.Marshal(configSchemaOf(defaultSyncConfig()))
	if err != nil {
		t.Fatalf("marshal schema: %v", err)
	}
	text := string(encoded)
	indices := []int{
		strings.Index(text, `"mode":{`),
		strings.Index(text, `"source":{`),
		strings.Index(text, `"interval":{`),
		strings.Index(text, `"overlayMode":{`),
	}
	for index, position := range indices {
		if position < 0 {
			t.Fatalf("schema property %d missing: %s", index, text)
		}
		if index > 0 && position < indices[index-1] {
			t.Errorf("schema fields out of default.json order: %s", text)
		}
	}
}

// TestCompareVersions covers numeric core ordering, prerelease ordering and fallback text comparison.
func TestCompareVersions(t *testing.T) {
	cases := []struct {
		left, right string
		want        int
	}{
		{"1.0.0", "1.0.0", 0},
		{"1.1.0", "1.0.9", 1},
		{"1.0.0", "1.0.0-beta", 1},
		{"1.0.0-beta", "1.0.0-alpha", 1},
		{"1.0.0-beta.2", "1.0.0-beta.10", -1},
		{"0.9.9", "1.0.0", -1},
	}
	for _, item := range cases {
		if got := compareVersions(item.left, item.right); got != item.want {
			t.Errorf("compareVersions(%q, %q) = %d, want %d", item.left, item.right, got, item.want)
		}
	}
}

// TestResolveSyncSourceReservesRemoteSchemes checks plain local path resolution and that a remote scheme is refused
// until an upstream fetcher is added.
func TestResolveSyncSourceReservesRemoteSchemes(t *testing.T) {
	directory := t.TempDir()
	resolved, err := resolveSyncSourcePath(directory)
	if err != nil || filepath.Clean(resolved) != filepath.Clean(directory) {
		t.Fatalf("local source = %q, %v", resolved, err)
	}
	if _, err := resolveSyncSourcePath("https://example.invalid/bank.tar"); err == nil {
		t.Error("https source was accepted without an upstream fetcher")
	}
}
