package serviceQuestionBankImpl

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/jmoiron/sqlx"

	domainContext "github.com/wensboy/ticube/backend/domain/context"
	domainEngine "github.com/wensboy/ticube/backend/domain/engine"
	domainService "github.com/wensboy/ticube/backend/domain/service"
	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
	serviceQuestionType "github.com/wensboy/ticube/backend/domain/service/biz/questiontype"
	"github.com/wensboy/ticube/backend/internal/cast"
	interConfig "github.com/wensboy/ticube/backend/internal/config"
	interError "github.com/wensboy/ticube/backend/internal/error"
)

// QuestionBankService owns the question bank index and its database rows.
//
// A bank is a directory of files, so the service is a reader and an index: Init loads the live rows from
// question_banks, parses each bank directory once, and keeps the result in memory. Every question below is answered
// from that index; the disk is touched again only by an import, an export, a reload or a verification.
//
// The database records which banks exist, their verification and sync states, analysis payloads and the reserved
// configuration row. The parser is a separate contract so a different bank layout can be swapped in without changing
// this service.
type QuestionBankService struct {
	mu        sync.RWMutex
	syncMu    sync.Mutex
	stopOnce  sync.Once
	config    serviceQuestionBank.Config
	root      string
	exportDir string
	qtypes    map[string]struct{}
	parser    *DirectoryParser
	db        *sqlx.DB
	banks     []*bankRecord
	byKey     map[string]*bankRecord
	stopCh    chan struct{}
	wakeCh    chan struct{}
	monitorWG sync.WaitGroup
}

// The implementation has to satisfy the contract the interface reads.
var _ serviceQuestionBank.Client = (*QuestionBankService)(nil)

// NewQuestionBankService builds an uninitialised service.
func NewQuestionBankService() *QuestionBankService {
	return &QuestionBankService{byKey: map[string]*bankRecord{}, qtypes: map[string]struct{}{}}
}

// Group implements domainService.Service.
func (s *QuestionBankService) Group() string { return domainService.GroupQuestionBank }

// Deps implements domainService.Service: the bank rows live in the database the store already opened, and the service
// resolves the instance through a ref resource on that engine.
func (s *QuestionBankService) Deps() []string { return []string{domainEngine.StoreDb} }

// Init implements domainService.Service: it reads the configuration, prepares the file system root, resolves the
// database through its ref resource, keeps the configured question types as the set parsing and verification judge
// against, and loads the persisted banks.
func (s *QuestionBankService) Init(sCtx domainService.ServiceContext) error {
	if sCtx.AppCtx != nil {
		interError.RegisterAll(sCtx.AppCtx.ErrorContext, serviceQuestionBank.Errors...)
	}

	defaults := serviceQuestionBank.Config{
		Export: serviceQuestionBank.ExportConfig{
			Format: serviceQuestionBank.ExportFormatConfig{
				Available: []string{"zip", "tar.gz", "tar"},
				Default:   "zip",
			},
		},
		Verify: serviceQuestionBank.VerifyConfig{
			RequireDocumentJSON: true,
		},
		Config: serviceQuestionBank.ConfigGroups{
			Sync: defaultSyncConfig(),
		},
	}
	configured := defaults
	if sCtx.AppCtx != nil && sCtx.AppCtx.ConfigContext != nil {
		configured = domainContext.Decode[serviceQuestionBank.Config](sCtx.AppCtx.ConfigContext, configKey)
	}
	config := mergeConfig(defaults, configured)
	if err := validateSyncConfig(config.Config.Sync); err != nil {
		return interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).
			Wrap(fmt.Errorf("sync config: %w", err))
	}

	if strings.TrimSpace(config.Root) == "" {
		return interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).
			Wrap(fmt.Errorf("root directory is not configured"))
	}
	root, err := resolveLocalPath(config.Root)
	if err != nil {
		return interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).
			Wrap(fmt.Errorf("resolve root directory: %w", err))
	}
	if err := os.MkdirAll(root, 0o755); err != nil {
		return interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).
			Wrap(fmt.Errorf("create root directory: %w", err))
	}
	config.Root = root

	exportDir := ""
	if strings.TrimSpace(config.Export.Dir) != "" {
		resolved, err := resolveLocalPath(config.Export.Dir)
		if err != nil {
			return interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).
				Wrap(fmt.Errorf("resolve export directory: %w", err))
		}
		exportDir = resolved
	}

	// Question type definitions live under the question type service; the bank reads its configured internal list
	// straight from configContext so verification knows the keys a source qtype may map onto.
	var typeConfig serviceQuestionType.Config
	if sCtx.AppCtx != nil && sCtx.AppCtx.ConfigContext != nil {
		typeConfig = domainContext.Decode[serviceQuestionType.Config](sCtx.AppCtx.ConfigContext, serviceQuestionType.ConfigKey)
	}
	qtypes := make(map[string]struct{}, len(typeConfig.Internal))
	for _, qtype := range typeConfig.InternalKeys() {
		if value := strings.TrimSpace(qtype); value != "" {
			qtypes[value] = struct{}{}
		}
	}
	if len(qtypes) == 0 {
		return interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).
			Wrap(fmt.Errorf("no question type is configured"))
	}

	if strings.TrimSpace(config.Database) == "" {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("database is not configured"))
	}
	engineKey := domainEngine.EngineDep(domainEngine.GroupStore, domainEngine.NameDb)
	engine, found := sCtx.Engines[engineKey]
	if !found {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("engine %q is not ready", engineKey))
	}
	resource, err := interConfig.NewResource(config.Database)
	if err != nil {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("database: %w", err))
	}
	databaseKey, err := resource.ResourceRef()
	if err != nil {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("database: %w", err))
	}
	answer, ok := engine.Resource(databaseKey)
	if !ok {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("database %q is not registered", databaseKey))
	}
	pool, ok := cast.As[*sqlx.DB](answer)
	if !ok {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("database %q is not a database pool", databaseKey))
	}

	parser := NewDirectoryParser(config.Verify, qtypes)
	s.mu.Lock()
	s.config = config
	s.root = root
	s.exportDir = exportDir
	s.qtypes = qtypes
	s.parser = parser
	s.db = pool
	s.mu.Unlock()

	rows, err := s.listBankDaos(context.Background())
	if err != nil {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).
			Wrap(fmt.Errorf("read banks: %w", err))
	}
	startedAt := time.Now().Unix()
	for _, row := range rows {
		state, stateErr := s.stateDaoOf(context.Background(), row.ID)
		if stateErr != nil {
			return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).
				Wrap(fmt.Errorf("read bank state: %w", stateErr))
		}

		bank, parseErr := parser.Serialize(row.Path)
		if parseErr != nil {
			// The database index is what decides which banks exist: a directory that is currently unreadable stays on
			// the shelf with its stored state, and the user settles its state through the manual verify and sync actions.
			slog.Default().Warn("question bank row kept without parsed content",
				"group", "questionbank", "bank", row.Name, "path", row.Path, "err", parseErr)
			bank = &bankRecord{meta: serviceQuestionBank.BankMetaDto{
				Key:          slug(row.Name),
				Name:         row.Name,
				Path:         row.Path,
				Pin:          row.Pin != 0,
				VerifyStatus: serviceQuestionBank.StatusFailed,
				SyncStatus:   serviceQuestionBank.StatusFailed,
			}}
		} else {
			bank.meta.Name = row.Name
			if key := slug(row.Name); key != "" {
				bank.meta.Key = key
			}
			bank.meta.Path = row.Path
			bank.meta.Pin = row.Pin != 0
		}
		bank.id = row.ID
		bank.uid = row.UID
		if bank.meta.Key == "" {
			bank.meta.Key = slug(filepath.Base(row.Path))
		}
		if state != nil {
			bank.meta.VerifyStatus = int(state.VerifiedState)
			bank.meta.SyncStatus = int(state.SyncState)
		}
		storedConfig, foundConfig, configErr := loadConfigSyncDao(context.Background(), pool, bank.id)
		defaultRecord := syncConfigRecordOf(config.Config.Sync)
		if strings.TrimSpace(defaultRecord.Source) == "" {
			defaultRecord.Source = localSourcePath(bank.meta.Path)
		}
		configNeedsSave := configErr != nil || !foundConfig
		if configErr != nil {
			slog.Default().Warn("question bank config kept at defaults",
				"group", "questionbank", "bank", row.Name, "err", configErr)
			bank.config = defaultRecord
		} else if foundConfig {
			bank.config = normaliseSyncRecord(storedConfig, defaultRecord)
			configNeedsSave = bank.config != storedConfig
		} else {
			bank.config = defaultRecord
		}
		if configNeedsSave {
			if saveErr := s.saveConfigSync(bank.id, bank.config); saveErr != nil {
				slog.Default().Warn("question bank config default not saved",
					"group", "questionbank", "bank", row.Name, "err", saveErr)
			}
		}
		bank.lastSync = time.Unix(startedAt, 0)
		if record, recordErr := latestAnalysisRecordDao(context.Background(), pool, bank.id, serviceQuestionBank.AnalysisGroupSync); recordErr != nil {
			slog.Default().Warn("question bank sync history unreadable",
				"group", "questionbank", "bank", row.Name, "err", recordErr)
		} else if len(record) > 0 {
			if _, timestamp, decodeErr := decodeStateRecord(record); decodeErr == nil && timestamp > 0 {
				bank.lastSync = time.Unix(timestamp, 0)
				bank.meta.SyncedAt = time.Unix(timestamp, 0).Format(time.RFC3339)
			}
		}
		if parseErr == nil {
			if markErr := s.applyStoredMarks(bank); markErr != nil {
				return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).
					Wrap(fmt.Errorf("read question marks: %w", markErr))
			}
		}
		s.add(bank, true)
	}

	s.startAutoSyncMonitor()
	slog.Default().Warn("question bank service ready",
		"group", "questionbank", "root", root, "database", databaseKey,
		"qtypes", len(qtypes), "banks", len(s.banks))
	return nil
}

// Deinit implements domainService.Service.
func (s *QuestionBankService) Deinit() error {
	s.stopAutoSyncMonitor()
	return nil
}

// mergeConfig fills a configuration from another, keeping the defaults for anything the other left blank.
func mergeConfig(defaults, configured serviceQuestionBank.Config) serviceQuestionBank.Config {
	merged := configured
	if strings.TrimSpace(merged.Root) == "" {
		merged.Root = defaults.Root
	}
	if strings.TrimSpace(merged.Database) == "" {
		merged.Database = defaults.Database
	}
	if strings.TrimSpace(merged.Export.Dir) == "" {
		merged.Export.Dir = defaults.Export.Dir
	}
	if len(merged.Export.Format.Available) == 0 {
		merged.Export.Format.Available = defaults.Export.Format.Available
	}
	if strings.TrimSpace(merged.Export.Format.Default) == "" {
		merged.Export.Format.Default = defaults.Export.Format.Default
	}
	if len(merged.Verify.RequiredDocuments) == 0 {
		merged.Verify.RequiredDocuments = defaults.Verify.RequiredDocuments
	}
	// A document that does not parse is a finding rather than a reason to refuse the bank, so the check defaults on.
	if !configured.Verify.RequireDocumentJSON {
		merged.Verify.RequireDocumentJSON = defaults.Verify.RequireDocumentJSON
	}
	if strings.TrimSpace(merged.Config.Sync.Mode) == "" {
		merged.Config.Sync.Mode = defaults.Config.Sync.Mode
	}
	if len(merged.Config.Sync.AvailableMode) == 0 {
		merged.Config.Sync.AvailableMode = defaults.Config.Sync.AvailableMode
	}
	if strings.TrimSpace(merged.Config.Sync.Source) == "" {
		merged.Config.Sync.Source = defaults.Config.Sync.Source
	}
	if strings.TrimSpace(merged.Config.Sync.Interval) == "" {
		merged.Config.Sync.Interval = defaults.Config.Sync.Interval
	}
	if strings.TrimSpace(merged.Config.Sync.OverlayMode) == "" {
		merged.Config.Sync.OverlayMode = defaults.Config.Sync.OverlayMode
	}
	if len(merged.Config.Sync.AvailableOverlayMode) == 0 {
		merged.Config.Sync.AvailableOverlayMode = defaults.Config.Sync.AvailableOverlayMode
	}
	return merged
}

// add puts a record into the index, replacing one with the same owner key when replace is set.
func (s *QuestionBankService) add(bank *bankRecord, replace bool) {
	s.mu.Lock()
	defer s.mu.Unlock()

	key := ownerKey(bank.uid, bank.meta.Key)
	if existing, found := s.byKey[key]; found {
		if !replace {
			return
		}
		for index, entry := range s.banks {
			if entry == existing {
				s.banks[index] = bank
				break
			}
		}
		s.byKey[key] = bank
		return
	}
	s.banks = append(s.banks, bank)
	s.byKey[key] = bank
}

// record answers the record of one bank owned by uid, or the error key the interface shows.
func (s *QuestionBankService) record(uid, bankKey string) (*bankRecord, error) {
	owner, err := requireUID(uid)
	if err != nil {
		return nil, err
	}
	s.mu.RLock()
	defer s.mu.RUnlock()

	bank, found := s.byKey[ownerKey(owner, bankKey)]
	if !found {
		return nil, interError.Retrieve(serviceQuestionBank.ErrKeyBankNotFound).
			Wrap(fmt.Errorf("bank %q is not indexed", bankKey))
	}
	return bank, nil
}

// ListBanks implements serviceQuestionBank.Client.
func (s *QuestionBankService) ListBanks(query serviceQuestionBank.BankListQueryDto) (serviceQuestionBank.BankListDto, error) {
	owner, err := requireUID(query.UID)
	if err != nil {
		return serviceQuestionBank.BankListDto{}, err
	}
	s.mu.RLock()
	defer s.mu.RUnlock()

	banks := make([]serviceQuestionBank.BankMetaDto, 0, len(s.banks))
	for _, bank := range s.banks {
		if bank.uid == owner {
			banks = append(banks, bank.meta)
		}
	}
	return serviceQuestionBank.BankListDto{Banks: banks}, nil
}

// BankMeta implements serviceQuestionBank.Client.
func (s *QuestionBankService) BankMeta(query serviceQuestionBank.BankQueryDto) (serviceQuestionBank.BankMetaDto, error) {
	bank, err := s.record(query.UID, query.BankKey)
	if err != nil {
		return serviceQuestionBank.BankMetaDto{}, err
	}
	return bank.meta, nil
}

// ListSources implements serviceQuestionBank.Client.
func (s *QuestionBankService) ListSources(query serviceQuestionBank.BankQueryDto) ([]serviceQuestionBank.SourceDto, error) {
	bank, err := s.record(query.UID, query.BankKey)
	if err != nil {
		return nil, err
	}

	sources := make([]serviceQuestionBank.SourceDto, 0, len(bank.sources))
	for _, source := range bank.sources {
		sources = append(sources, serviceQuestionBank.SourceDto{
			Qsource:     source.dbID,
			Key:         source.key,
			Name:        source.name,
			Description: source.description,
			Qtype:       source.qtype,
			Count:       len(source.chunks),
		})
	}
	return sources, nil
}

// ListChunks implements serviceQuestionBank.Client.
func (s *QuestionBankService) ListChunks(query serviceQuestionBank.ChunkQueryDto) ([]serviceQuestionBank.ChunkDto, error) {
	bank, err := s.record(query.UID, query.BankKey)
	if err != nil {
		return nil, err
	}

	source, found := sourceOf(bank, query.SourceKey)
	if !found {
		return nil, interError.Retrieve(serviceQuestionBank.ErrKeySourceNotFound).
			Wrap(fmt.Errorf("source %q is not part of bank %q", query.SourceKey, query.BankKey))
	}

	chunks := make([]serviceQuestionBank.ChunkDto, 0, len(source.chunks))
	for _, chunk := range source.chunks {
		chunks = append(chunks, chunkDto(chunk))
	}
	return chunks, nil
}

// ImportBank implements serviceQuestionBank.Client: it parses a directory and puts it into the owner's index.
func (s *QuestionBankService) ImportBank(input serviceQuestionBank.ImportInputDto) (serviceQuestionBank.BankMetaDto, error) {
	owner, err := requireUID(input.UID)
	if err != nil {
		return serviceQuestionBank.BankMetaDto{}, err
	}
	if input.Path == "" {
		return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyBankPathInvalid).
			Wrap(fmt.Errorf("import path is empty"))
	}

	root, err := resolveImportRoot(input.Path)
	if err != nil {
		return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyBankPathInvalid).Wrap(err)
	}

	bank, err := s.parser.Serialize(root)
	if err != nil {
		return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyManifestInvalid).Wrap(err)
	}
	if bank.meta.Key == "" {
		return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyManifestInvalid).
			Wrap(fmt.Errorf("bank has no name and no directory to take one from"))
	}
	bank.meta.Pin = input.Pin
	bank.uid = owner
	bank.config = syncConfigRecordOf(s.config.Config.Sync)
	bank.config.Source = localSourcePath(root)

	// An import replaces the bank of the same key only when asked: two banks may share a name, and the second one
	// would otherwise quietly overwrite the first.
	s.mu.RLock()
	existing, found := s.byKey[ownerKey(owner, bank.meta.Key)]
	s.mu.RUnlock()
	if found && !input.Replace {
		return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyManifestInvalid).
			Wrap(fmt.Errorf("bank %q is already indexed", bank.meta.Key))
	}
	if found && input.Replace && existing.id != 0 && existing.meta.Path != bank.meta.Path {
		if err := s.softDeleteBank(owner, existing.id); err != nil {
			return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
		}
	}

	if err := s.persistBank(bank); err != nil {
		return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	s.add(bank, true)
	now := time.Now()
	at := now.Unix()
	bank.lastSync = now
	s.recordSyncAnalysis(bank.id, bank.meta.SyncStatus, at)
	s.recordVerificationAnalysis(bank.id, bank.meta.VerifyStatus, at)
	s.wakeAutoSync()
	return bank.meta, nil
}

// resolveImportRoot answers the absolute directory an import path points at.
func resolveImportRoot(path string) (string, error) {
	root, err := filepathAbs(path)
	if err != nil {
		return "", err
	}
	if _, err := os.Stat(root); err != nil {
		return "", fmt.Errorf("open bank directory: %w", err)
	}
	return root, nil
}

// ExportBank implements serviceQuestionBank.Client.
//
// An empty path falls back on the configured export directory; a path written as a local:// resource is resolved the
// same way the configuration is, so a caller can name either form.
func (s *QuestionBankService) ExportBank(input serviceQuestionBank.ExportInputDto) (serviceQuestionBank.ExportResultDto, error) {
	bank, err := s.record(input.UID, input.BankKey)
	if err != nil {
		return serviceQuestionBank.ExportResultDto{}, err
	}

	target := strings.TrimSpace(input.Path)
	if target == "" {
		target = s.exportDir
	}
	if strings.Contains(target, "://") {
		resolved, resolveErr := resolveLocalPath(target)
		if resolveErr != nil {
			return serviceQuestionBank.ExportResultDto{},
				interError.Retrieve(serviceQuestionBank.ErrKeyExportFailed).Wrap(resolveErr)
		}
		input.Path = resolved
	}

	result, err := exportBank(bank, input, s.config, s.parser)
	if err != nil {
		return serviceQuestionBank.ExportResultDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyExportFailed).Wrap(err)
	}
	at := time.Now().Unix()
	s.recordSyncAnalysis(bank.id, bank.meta.SyncStatus, at)
	s.recordVerificationAnalysis(bank.id, bank.meta.VerifyStatus, at)
	return result, nil
}

// ExportConfig implements serviceQuestionBank.Client: the export values the dialog echoes.
func (s *QuestionBankService) ExportConfig() (serviceQuestionBank.ExportConfigDto, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	available := make([]string, 0, len(s.config.Export.Format.Available))
	available = append(available, s.config.Export.Format.Available...)
	return serviceQuestionBank.ExportConfigDto{
		Dir: s.exportDir,
		Format: serviceQuestionBank.ExportFormatDto{
			Available: available,
			Default:   s.config.Export.Format.Default,
		},
	}, nil
}

// ReloadBank implements serviceQuestionBank.Client: it re-reads one bank from the path it was imported from.
func (s *QuestionBankService) ReloadBank(query serviceQuestionBank.BankQueryDto) (serviceQuestionBank.BankMetaDto, error) {
	bank, err := s.record(query.UID, query.BankKey)
	if err != nil {
		return serviceQuestionBank.BankMetaDto{}, err
	}

	reloaded, err := s.parser.Serialize(bank.meta.Path)
	if err != nil {
		return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyManifestInvalid).Wrap(err)
	}
	// The marks a reader put on a question belong to the reader, not to the disk: a reload keeps them. The stored
	// verification and sync outcomes are manual actions too, so a reload leaves them untouched.
	carryMarks(bank, reloaded)
	reloaded.id = bank.id
	reloaded.uid = bank.uid
	reloaded.meta.Key = bank.meta.Key
	reloaded.meta.Pin = bank.meta.Pin
	reloaded.meta.VerifyStatus = bank.meta.VerifyStatus
	reloaded.meta.SyncStatus = bank.meta.SyncStatus
	reloaded.meta.SyncedAt = bank.meta.SyncedAt
	reloaded.config = bank.config

	if err := s.persistBank(reloaded); err != nil {
		return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	s.add(reloaded, true)
	return reloaded.meta, nil
}

// carryMarks copies the practice state of every question that survived a reload.
func carryMarks(previous, next *bankRecord) {
	for _, source := range previous.sources {
		target, found := sourceOf(next, source.key)
		if !found {
			continue
		}
		for _, chunk := range source.chunks {
			for _, candidate := range target.chunks {
				if candidate.id != chunk.id {
					continue
				}
				candidate.collected = chunk.collected
				candidate.marked = chunk.marked
				candidate.lastPracticed = chunk.lastPracticed
				candidate.practiceCount = chunk.practiceCount
			}
		}
	}
}

// VerifyBank implements serviceQuestionBank.Client.
func (s *QuestionBankService) VerifyBank(query serviceQuestionBank.BankQueryDto) (serviceQuestionBank.VerifyResultDto, error) {
	bank, err := s.record(query.UID, query.BankKey)
	if err != nil {
		return serviceQuestionBank.VerifyResultDto{}, err
	}

	// Verification re-reads the directory: what is on disk now is what a reader would get on the next reload, and
	// checking the stale index would only report what was true at import time.
	checked, parseErr := s.parser.Serialize(bank.meta.Path)
	if parseErr != nil {
		if stateErr := s.saveBankState(bank.id, bank.meta.SyncStatus, serviceQuestionBank.StatusFailed); stateErr != nil {
			return serviceQuestionBank.VerifyResultDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(stateErr)
		}
		s.recordVerificationAnalysis(bank.id, serviceQuestionBank.StatusFailed, time.Now().Unix())
		return serviceQuestionBank.VerifyResultDto{
			BankKey: query.BankKey,
			Status:  serviceQuestionBank.StatusFailed,
			Findings: []serviceQuestionBank.VerifyFindingDto{
				{Scope: "manifest", Message: parseErr.Error()},
			},
		}, nil
	}

	bank.meta.VerifyStatus = checked.meta.VerifyStatus
	bank.findings = checked.findings
	if stateErr := s.saveBankState(bank.id, bank.meta.SyncStatus, checked.meta.VerifyStatus); stateErr != nil {
		return serviceQuestionBank.VerifyResultDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(stateErr)
	}
	s.recordVerificationAnalysis(bank.id, checked.meta.VerifyStatus, time.Now().Unix())
	return serviceQuestionBank.VerifyResultDto{
		BankKey:  query.BankKey,
		Status:   checked.meta.VerifyStatus,
		Findings: checked.findings,
	}, nil
}

// SyncBank implements serviceQuestionBank.Client.
//
// A sync resolves the configured source, applies the configured overlay mode when the source carries a newer version,
// and records the outcome in the sync analysis group.
func (s *QuestionBankService) SyncBank(query serviceQuestionBank.BankQueryDto) (serviceQuestionBank.BankMetaDto, error) {
	bank, err := s.record(query.UID, query.BankKey)
	if err != nil {
		return serviceQuestionBank.BankMetaDto{}, err
	}
	return s.syncRecord(bank)
}

// CollectChunk implements serviceQuestionBank.Client.
func (s *QuestionBankService) CollectChunk(input serviceQuestionBank.ChunkMarkInputDto) (serviceQuestionBank.ChunkDto, error) {
	bank, source, chunk, err := s.chunkOf(input.UID, input.BankKey, input.SourceKey, input.ChunkID)
	if err != nil {
		return serviceQuestionBank.ChunkDto{}, err
	}
	if err := s.setChunkMark(bank, source, chunk, "collected", input.On); err != nil {
		return serviceQuestionBank.ChunkDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	return chunkDto(chunk), nil
}

// MarkChunk implements serviceQuestionBank.Client.
func (s *QuestionBankService) MarkChunk(input serviceQuestionBank.ChunkMarkInputDto) (serviceQuestionBank.ChunkDto, error) {
	bank, source, chunk, err := s.chunkOf(input.UID, input.BankKey, input.SourceKey, input.ChunkID)
	if err != nil {
		return serviceQuestionBank.ChunkDto{}, err
	}
	if err := s.setChunkMark(bank, source, chunk, "marked", input.On); err != nil {
		return serviceQuestionBank.ChunkDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	return chunkDto(chunk), nil
}

// PracticeChunk implements serviceQuestionBank.Client: one check on the board is one practice attempt.
func (s *QuestionBankService) PracticeChunk(input serviceQuestionBank.ChunkPracticeInputDto) (serviceQuestionBank.ChunkDto, error) {
	bank, source, chunk, err := s.chunkOf(input.UID, input.BankKey, input.SourceKey, input.ChunkID)
	if err != nil {
		return serviceQuestionBank.ChunkDto{}, err
	}
	if err := s.recordChunkPractice(bank, source, chunk); err != nil {
		return serviceQuestionBank.ChunkDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	return chunkDto(chunk), nil
}

// chunkOf answers one question of one source together with its owning bank and source, or the error key that says
// which part is missing.
func (s *QuestionBankService) chunkOf(uid, bankKey, sourceKeyValue, chunkID string) (*bankRecord, *sourceRecord, *chunkRecord, error) {
	bank, err := s.record(uid, bankKey)
	if err != nil {
		return nil, nil, nil, err
	}
	source, found := sourceOf(bank, sourceKeyValue)
	if !found {
		return nil, nil, nil, interError.Retrieve(serviceQuestionBank.ErrKeySourceNotFound).
			Wrap(fmt.Errorf("source %q is not part of bank %q", sourceKeyValue, bankKey))
	}
	for _, chunk := range source.chunks {
		if chunk.id == chunkID {
			return bank, source, chunk, nil
		}
	}
	return nil, nil, nil, interError.Retrieve(serviceQuestionBank.ErrKeyChunkNotFound).
		Wrap(fmt.Errorf("question %q is not part of source %q", chunkID, sourceKeyValue))
}

// BankConfig implements serviceQuestionBank.Client.
func (s *QuestionBankService) BankConfig(query serviceQuestionBank.BankQueryDto) (serviceQuestionBank.BankConfigDto, error) {
	bank, err := s.record(query.UID, query.BankKey)
	if err != nil {
		return serviceQuestionBank.BankConfigDto{}, err
	}
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.bankConfigDocument(bank), nil
}

// UpdateBankConfig implements serviceQuestionBank.Client.
func (s *QuestionBankService) UpdateBankConfig(input serviceQuestionBank.BankConfigInputDto) (serviceQuestionBank.BankConfigDto, error) {
	bank, err := s.record(input.UID, input.BankKey)
	if err != nil {
		return serviceQuestionBank.BankConfigDto{}, err
	}
	if strings.TrimSpace(input.Group) != "sync" {
		return serviceQuestionBank.BankConfigDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyConfigInvalid).
			Wrap(fmt.Errorf("unknown config group %q", input.Group))
	}

	s.mu.Lock()
	next, applyErr := applySyncConfigValues(bank.config, input.Values, s.config.Config.Sync)
	if applyErr != nil {
		s.mu.Unlock()
		return serviceQuestionBank.BankConfigDto{}, applyErr
	}
	if saveErr := s.saveConfigSync(bank.id, next); saveErr != nil {
		s.mu.Unlock()
		return serviceQuestionBank.BankConfigDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(saveErr)
	}
	bank.config = next
	document := s.bankConfigDocument(bank)
	s.mu.Unlock()
	s.wakeAutoSync()
	return document, nil
}

// UpdateBankPin implements serviceQuestionBank.Client: it pins or unpins one bank and records the flag.
func (s *QuestionBankService) UpdateBankPin(input serviceQuestionBank.BankPinInputDto) (serviceQuestionBank.BankMetaDto, error) {
	bank, err := s.record(input.UID, input.BankKey)
	if err != nil {
		return serviceQuestionBank.BankMetaDto{}, err
	}
	if err := s.setBankPin(bank.uid, bank.id, input.Pin); err != nil {
		return serviceQuestionBank.BankMetaDto{}, interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	bank.meta.Pin = input.Pin
	return bank.meta, nil
}

// DeleteBank implements serviceQuestionBank.Client: it soft deletes the bank row and drops the index entry.
func (s *QuestionBankService) DeleteBank(query serviceQuestionBank.BankQueryDto) error {
	bank, err := s.record(query.UID, query.BankKey)
	if err != nil {
		return err
	}
	if err := s.softDeleteBank(bank.uid, bank.id); err != nil {
		return interError.Retrieve(serviceQuestionBank.ErrKeyDatabaseMissing).Wrap(err)
	}
	s.remove(bank.uid, bank.meta.Key)
	s.wakeAutoSync()
	return nil
}

// remove drops one bank from the index.
func (s *QuestionBankService) remove(uid, bankKey string) {
	s.mu.Lock()
	defer s.mu.Unlock()

	key := ownerKey(uid, bankKey)
	bank, found := s.byKey[key]
	if !found {
		return
	}
	delete(s.byKey, key)
	for index, entry := range s.banks {
		if entry == bank {
			s.banks = append(s.banks[:index], s.banks[index+1:]...)
			break
		}
	}
}

// sourceOf finds one source of a bank by key.
func sourceOf(bank *bankRecord, sourceKeyValue string) (*sourceRecord, bool) {
	for _, source := range bank.sources {
		if source.key == sourceKeyValue {
			return source, true
		}
	}
	return nil, false
}

// chunkDto turns a record into the dto the interface reads.
func chunkDto(chunk *chunkRecord) serviceQuestionBank.ChunkDto {
	return serviceQuestionBank.ChunkDto{
		ID:            chunk.id,
		Qchunk:        chunk.dbID,
		Qtype:         chunk.qtype,
		Question:      chunk.question,
		Preceding:     chunk.preceding,
		Prompt:        chunk.prompt,
		Following:     chunk.following,
		Answer:        chunk.answer,
		Collected:     chunk.collected,
		Marked:        chunk.marked,
		LastPracticed: chunk.lastPracticed,
		PracticeCount: chunk.practiceCount,
	}
}
