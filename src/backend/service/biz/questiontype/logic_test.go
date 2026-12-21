package serviceQuestionTypeImpl

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jmoiron/sqlx"

	domainContext "github.com/wensboy/ticube/backend/domain/context"
	domainEngine "github.com/wensboy/ticube/backend/domain/engine"
	engineSetting "github.com/wensboy/ticube/backend/domain/engine/setting"
	engineStore "github.com/wensboy/ticube/backend/domain/engine/store"
	domainService "github.com/wensboy/ticube/backend/domain/service"
	serviceQuestionType "github.com/wensboy/ticube/backend/domain/service/biz/questiontype"
	engineStoreImpl "github.com/wensboy/ticube/backend/engine/store"
)

const (
	testUID               = "uid-fixture"
	testDatabaseKey       = "sqlite3.devSqlite.sql.db.store.engines"
	questionTypeMigration = "../../../../data/migrate/sqlite/4_question_type.up.sql"
)

var testInternalTypes = []serviceQuestionType.InternalQuestionTypeConfig{
	{Icon: "circle-dot", Key: "single.choice", Name: "单选", Description: "有且仅有一个正确选项"},
	{Icon: "list-checks", Key: "multiple.choice", Name: "多选", Description: "有多个正确选项"},
	{Icon: "check-check", Key: "judgement.choice", Name: "判断", Description: "true or false问题"},
	{Icon: "text-cursor-input", Key: "fill", Name: "填空", Description: "填入正确答案"},
	{Icon: "align-left", Key: "descriptive", Name: "表述", Description: "简答, 计算, 陈述"},
	{Icon: "code", Key: "program", Name: "程序", Description: "编写符合要求的程序"},
}

type stubConfig map[string]any

func (s stubConfig) Kind() uint8 { return 1 }

func (s stubConfig) Lookup(key string) (any, bool) {
	value, found := s[key]
	return value, found
}

type stubSetting struct {
	values map[string]any
}

func (s *stubSetting) Group() string                         { return domainEngine.GroupSetting }
func (s *stubSetting) Name() string                          { return domainEngine.NameSetting }
func (s *stubSetting) Deps() []string                        { return nil }
func (s *stubSetting) State() domainEngine.EngineState       { return domainEngine.EngineReady }
func (s *stubSetting) Resource(key string) (any, bool)       { return nil, false }
func (s *stubSetting) Init(domainEngine.EngineContext) error { return nil }
func (s *stubSetting) Ready() error                          { return nil }
func (s *stubSetting) Start() error                          { return nil }
func (s *stubSetting) Restart() error                        { return nil }
func (s *stubSetting) Stop() error                           { return nil }

func (s *stubSetting) Layers() []engineSetting.Layer { return nil }
func (s *stubSetting) Layered(key string) []any      { return nil }
func (s *stubSetting) Resolve(key string) (any, bool) {
	value, found := s.values[key]
	if !found {
		return nil, false
	}
	return engineSetting.Entry[any]{Layer: "user", Value: value}, true
}
func (s *stubSetting) Set(layer, key string, value any) error          { return nil }
func (s *stubSetting) SetAndNotify(layer, key string, value any) error { return nil }
func (s *stubSetting) Load(layer string, values map[string]any) error  { return nil }
func (s *stubSetting) Keys() []string                                  { return nil }
func (s *stubSetting) Flush() error                                    { return nil }

func testConfig() stubConfig {
	internal := make([]any, 0, len(testInternalTypes))
	for _, entry := range testInternalTypes {
		internal = append(internal, map[string]any{
			"icon":        entry.Icon,
			"key":         entry.Key,
			"name":        entry.Name,
			"description": entry.Description,
			"shortcut":    entry.Shortcut,
		})
	}
	return stubConfig{
		serviceQuestionType.ConfigKey: map[string]any{"internal": internal},
		"default.runtime.services.questionBank": map[string]any{
			"database": "ref://" + testDatabaseKey,
		},
	}
}

func newService(t *testing.T, setting *stubSetting) (*QuestionTypeService, *sqlx.DB) {
	t.Helper()

	db, err := sqlx.Open("sqlite3", filepath.Join(t.TempDir(), "questiontype.db"))
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	applyMigration(t, db, questionTypeMigration)

	engine := engineStoreImpl.NewSQL()
	if !engine.Register(testDatabaseKey, engineStore.DriverSQLite3, db) {
		t.Fatal("register database")
	}
	if setting == nil {
		setting = &stubSetting{values: map[string]any{}}
	}
	service := NewQuestionTypeService()
	appCtx := &domainContext.AppContext{ConfigContext: testConfig()}
	if err := service.Init(domainService.ServiceContext{
		AppCtx: appCtx,
		Engines: map[string]domainEngine.Engine{
			domainEngine.StoreDb: engine,
			domainEngine.Setting: setting,
		},
	}); err != nil {
		t.Fatalf("init: %v", err)
	}
	return service, db
}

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

func TestQuestionTypeCRUD(t *testing.T) {
	service, db := newService(t, nil)

	list, err := service.ListQuestionTypes(serviceQuestionType.QuestionTypeListQueryDto{UID: testUID})
	if err != nil {
		t.Fatalf("list empty: %v", err)
	}
	if list.EnableInternal {
		t.Error("enableInternal should default to off")
	}
	if len(list.QuestionTypes) != len(testInternalTypes) {
		t.Fatalf("initial list = %+v, want %d internal rows", list.QuestionTypes, len(testInternalTypes))
	}

	created, err := service.CreateQuestionType(serviceQuestionType.QuestionTypeInputDto{
		UID:         testUID,
		Icon:        "data:image/png;base64,abc",
		Key:         " custom.type ",
		Name:        " 自定义 ",
		Description: " 描述 ",
		Shortcut:    " Mod+K ",
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if created.Key != "custom.type" || created.Name != "自定义" || created.Internal {
		t.Errorf("created = %+v", created)
	}

	if _, err := service.CreateQuestionType(serviceQuestionType.QuestionTypeInputDto{
		UID: testUID, Key: "custom.type", Name: "duplicate",
	}); err == nil {
		t.Error("duplicate key create answered no error")
	}

	updated, err := service.UpdateQuestionType(serviceQuestionType.QuestionTypeUpdateInputDto{
		UID:         testUID,
		CurrentKey:  "custom.type",
		Key:         "renamed.type",
		Name:        " 新名称 ",
		Description: "新描述",
		Shortcut:    "Mod+J",
	})
	if err != nil {
		t.Fatalf("update: %v", err)
	}
	if updated.Key != "renamed.type" || updated.Name != "新名称" || updated.Icon != created.Icon {
		t.Errorf("updated = %+v, want new key/name and preserved icon", updated)
	}
	if _, err := service.UpdateQuestionType(serviceQuestionType.QuestionTypeUpdateInputDto{
		UID: testUID, CurrentKey: "missing", Key: "missing", Name: "x",
	}); err == nil {
		t.Error("update missing answered no error")
	}

	if err := service.DeleteQuestionType(serviceQuestionType.QuestionTypeQueryDto{UID: testUID, Key: "renamed.type"}); err != nil {
		t.Fatalf("delete: %v", err)
	}
	if err := service.DeleteQuestionType(serviceQuestionType.QuestionTypeQueryDto{UID: testUID, Key: "renamed.type"}); err != nil {
		t.Fatalf("delete missing should be no-op: %v", err)
	}
	if list, _ := service.ListQuestionTypes(serviceQuestionType.QuestionTypeListQueryDto{UID: testUID}); len(list.QuestionTypes) != len(testInternalTypes) {
		t.Errorf("list after delete = %+v", list)
	}

	var deletedAt int64
	if err := db.Get(&deletedAt, `SELECT deleted_at FROM question_types WHERE uid = ? AND "key" = ?`, testUID, "renamed.type"); err != nil {
		t.Fatalf("read deleted row: %v", err)
	}
	if deletedAt == 0 {
		t.Error("deleted row has no deleted_at")
	}

	// Deleting frees the key for a later create, while another owner stays isolated.
	if _, err := service.CreateQuestionType(serviceQuestionType.QuestionTypeInputDto{
		UID: testUID, Key: "renamed.type", Name: "again",
	}); err != nil {
		t.Fatalf("recreate after delete: %v", err)
	}
	other, err := service.CreateQuestionType(serviceQuestionType.QuestionTypeInputDto{
		UID: "uid-other", Key: "renamed.type", Name: "other",
	})
	if err != nil {
		t.Fatalf("create for other owner: %v", err)
	}
	if other.Key != "renamed.type" {
		t.Errorf("other owner row = %+v", other)
	}
	ownerList, _ := service.ListQuestionTypes(serviceQuestionType.QuestionTypeListQueryDto{UID: "uid-other"})
	custom := make([]serviceQuestionType.QuestionTypeDto, 0)
	for _, entry := range ownerList.QuestionTypes {
		if !entry.Internal {
			custom = append(custom, entry)
		}
	}
	if len(custom) != 1 || custom[0].Name != "other" {
		t.Errorf("other owner custom list = %+v", custom)
	}
	firstList, _ := service.ListQuestionTypes(serviceQuestionType.QuestionTypeListQueryDto{UID: testUID})
	firstCustom := make([]serviceQuestionType.QuestionTypeDto, 0)
	for _, entry := range firstList.QuestionTypes {
		if !entry.Internal {
			firstCustom = append(firstCustom, entry)
		}
	}
	if len(firstCustom) != 1 || firstCustom[0].Name != "again" {
		t.Errorf("first owner custom list = %+v", firstCustom)
	}
}

func TestQuestionTypeInternalMappingControlledBySetting(t *testing.T) {
	setting := &stubSetting{values: map[string]any{settingEnableInternalKey: false}}
	service, _ := newService(t, setting)

	list, err := service.ListQuestionTypes(serviceQuestionType.QuestionTypeListQueryDto{UID: testUID})
	if err != nil {
		t.Fatalf("list disabled: %v", err)
	}
	if list.EnableInternal {
		t.Error("enableInternal should resolve false while disabled")
	}
	if len(list.QuestionTypes) != len(testInternalTypes) {
		t.Fatalf("list with internal disabled has %d rows, want %d aggregated rows", len(list.QuestionTypes), len(testInternalTypes))
	}

	setting.values[settingEnableInternalKey] = true
	list, err = service.ListQuestionTypes(serviceQuestionType.QuestionTypeListQueryDto{UID: testUID})
	if err != nil {
		t.Fatalf("list enabled: %v", err)
	}
	if !list.EnableInternal {
		t.Error("enableInternal should resolve true while enabled")
	}
	if len(list.QuestionTypes) != len(testInternalTypes) {
		t.Fatalf("list with internal enabled has %d rows, want %d", len(list.QuestionTypes), len(testInternalTypes))
	}
	for _, entry := range list.QuestionTypes {
		if !entry.Internal {
			t.Errorf("internal entry %+v was not marked internal", entry)
		}
	}

	if _, err := service.CreateQuestionType(serviceQuestionType.QuestionTypeInputDto{
		UID: testUID, Key: "single.choice", Name: "冲突",
	}); err == nil {
		t.Error("create with an internal key while internal is enabled answered no error")
	}
	userType, err := service.CreateQuestionType(serviceQuestionType.QuestionTypeInputDto{
		UID: testUID, Key: "custom.type", Name: "自定义",
	})
	if err != nil {
		t.Fatalf("create custom: %v", err)
	}
	if _, err := service.UpdateQuestionType(serviceQuestionType.QuestionTypeUpdateInputDto{
		UID: testUID, CurrentKey: userType.Key, Key: "program", Name: "改名冲突",
	}); err == nil {
		t.Error("rename onto an internal key while internal is enabled answered no error")
	}

	list, _ = service.ListQuestionTypes(serviceQuestionType.QuestionTypeListQueryDto{UID: testUID})
	if len(list.QuestionTypes) != len(testInternalTypes)+1 {
		t.Errorf("merged list has %d rows, want %d", len(list.QuestionTypes), len(testInternalTypes)+1)
	}
	last := list.QuestionTypes[len(list.QuestionTypes)-1]
	if last.Key != "custom.type" || last.Internal {
		t.Errorf("custom row placement/flag = %+v", last)
	}

	// User rows still work when internal mapping is off, and a user row overrides a same-key internal entry when on.
	setting.values[settingEnableInternalKey] = false
	created, err := service.CreateQuestionType(serviceQuestionType.QuestionTypeInputDto{
		UID: testUID, Key: "single.choice", Name: "覆盖单选",
	})
	if err != nil {
		t.Fatalf("create with disabled internal: %v", err)
	}
	setting.values[settingEnableInternalKey] = true
	list, _ = service.ListQuestionTypes(serviceQuestionType.QuestionTypeListQueryDto{UID: testUID})
	seen := 0
	for _, entry := range list.QuestionTypes {
		if entry.Key == "single.choice" {
			seen++
			if entry.Internal || entry.Name != "覆盖单选" {
				t.Errorf("overridden internal entry = %+v", entry)
			}
		}
	}
	if seen != 1 {
		t.Errorf("single.choice appeared %d times, want 1", seen)
	}
	_ = created
}
