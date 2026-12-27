package serviceQuestionBank

import (
	interError "github.com/wensboy/ticube/backend/internal/error"
)

// Error keys published by the question bank service.
const (
	// ErrKeyBankNotFound reports a bank key the index does not hold.
	ErrKeyBankNotFound = "error::service.questionbank::bank_not_found"
	// ErrKeySourceNotFound reports a source key that is not part of the bank.
	ErrKeySourceNotFound = "error::service.questionbank::source_not_found"
	// ErrKeyChunkNotFound reports a question id that is not part of the source.
	ErrKeyChunkNotFound = "error::service.questionbank::chunk_not_found"
	// ErrKeyManifestInvalid reports a manifest that could not be read or did not say what a bank needs.
	ErrKeyManifestInvalid = "error::service.questionbank::manifest_invalid"
	// ErrKeyBankPathInvalid reports a directory that does not exist or holds no manifest.
	ErrKeyBankPathInvalid = "error::service.questionbank::path_invalid"
	// ErrKeyExportFailed reports a bank that could not be written out.
	ErrKeyExportFailed = "error::service.questionbank::export_failed"
	// ErrKeyVerifyFailed reports a bank whose files break the rules the service checks.
	ErrKeyVerifyFailed = "error::service.questionbank::verify_failed"
	// ErrKeyConfigInvalid reports program side controls the service refuses to store.
	ErrKeyConfigInvalid = "error::service.questionbank::config_invalid"
	// ErrKeyDatabaseMissing reports that the configured database is not reachable.
	ErrKeyDatabaseMissing = "error::service.questionbank::database_missing"
	// ErrKeyNotAuthenticated reports a call that carries no user identifier.
	ErrKeyNotAuthenticated = "error::service.questionbank::not_authenticated"
	// ErrKeyAnalysisInvalid reports an analysis record with a field outside its documented range.
	ErrKeyAnalysisInvalid = "error::service.questionbank::analysis_invalid"
)

// Errors lists every error this service publishes.
//
// The list lives with the contract rather than with the implementation: a caller that compares against a key should
// not have to import the implementation to spell it.
var Errors = []interError.Option{
	{Key: ErrKeyBankNotFound, Code: interError.ErrCodeNotExist, Msg: "questionbank: bank not found"},
	{Key: ErrKeySourceNotFound, Code: interError.ErrCodeNotExist, Msg: "questionbank: source not found"},
	{Key: ErrKeyChunkNotFound, Code: interError.ErrCodeNotExist, Msg: "questionbank: chunk not found"},
	{Key: ErrKeyManifestInvalid, Code: interError.ErrCodeInvalidParam, Msg: "questionbank: manifest is invalid"},
	{Key: ErrKeyBankPathInvalid, Code: interError.ErrCodeInvalidParam, Msg: "questionbank: bank path is invalid"},
	{Key: ErrKeyExportFailed, Code: interError.ErrCodeOpFailed, Msg: "questionbank: export failed"},
	{Key: ErrKeyVerifyFailed, Code: interError.ErrCodeOpFailed, Msg: "questionbank: verification failed"},
	{Key: ErrKeyConfigInvalid, Code: interError.ErrCodeInvalidParam, Msg: "questionbank: invalid config"},
	{Key: ErrKeyDatabaseMissing, Code: interError.ErrCodeNotExist, Msg: "questionbank: database unavailable"},
	{Key: ErrKeyNotAuthenticated, Code: interError.ErrCodeNotExist, Msg: "questionbank: not signed in"},
	{Key: ErrKeyAnalysisInvalid, Code: interError.ErrCodeInvalidParam, Msg: "questionbank: invalid analysis record"},
}

// Config is the runtime.services.questionBank subtree.
//
// It is the service's whole tuning surface: the directory its file system work lives under, the database that holds
// its rows, what an export falls back on, and which documents a question must have to pass a check. Question type
// definitions live under the question type service instead.
type Config struct {
	// Root is the root directory the service reads and writes banks under, written as a local:// resource path.
	Root string `json:"root"`
	// Database is a ref resource naming the database instance that holds the question bank rows.
	Database string `json:"database"`
	// Export holds the export values the interface echoes and the writer falls back on.
	Export ExportConfig `json:"export"`
	// Verify holds the rules a bank is checked against.
	Verify VerifyConfig `json:"verify"`
	// Config holds the default values of each question bank configuration group.
	Config ConfigGroups `json:"config"`
}

// ConfigGroups is the default value set of every question bank configuration group, keyed by group name.
type ConfigGroups struct {
	Sync SyncConfig `json:"sync"`
}

// SyncConfig is the default sync configuration of a question bank. AvailableMode and AvailableOverlayMode list the
// values the interface offers; they are service configuration rather than per bank values.
type SyncConfig struct {
	Mode                 string   `json:"mode"`
	AvailableMode        []string `json:"availableMode"`
	Source               string   `json:"source"`
	Interval             string   `json:"interval"`
	OverlayMode          string   `json:"overlayMode"`
	AvailableOverlayMode []string `json:"availableOverlayMode"`
}

// Sync modes and overlay modes shared by the configuration, validation and sync implementation.
const (
	SyncModeManual = "manual"
	SyncModeAuto   = "auto"

	OverlayModeMerge   = "merge"
	OverlayModeStacked = "stacked"
	OverlayModeBackup  = "backup"
)

// ExportConfig is the export defaults the dialog echoes.
type ExportConfig struct {
	// Dir is the directory an export lands in when the dialog names none, written as a local:// resource path.
	Dir string `json:"dir"`
	// Format lists the archive formats the writer accepts and the one preselected.
	Format ExportFormatConfig `json:"format"`
}

// ExportFormatConfig lists the archive formats the writer accepts and the one preselected.
type ExportFormatConfig struct {
	Available []string `json:"available"`
	Default   string   `json:"default"`
}

// VerifyConfig holds the rules a bank is checked against.
type VerifyConfig struct {
	// RequiredDocuments are the files a question directory must hold.
	RequiredDocuments []string `json:"requiredDocuments"`
	// RequireDocumentJSON checks that every document parses as JSON.
	RequireDocumentJSON bool `json:"requireDocumentJSON"`
}

// Status values shared by the sync and verification states: 0 unknown, 1 failed, 2 partial success, 3 success.
const (
	StatusUnknown = 0
	StatusFailed  = 1
	StatusPartial = 2
	StatusSuccess = 3
)

// BankMetaDto is one bank's meta: what the manifest declared, plus what the index knows about it.
type BankMetaDto struct {
	Key         string `json:"key"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Version     string `json:"version"`
	// FallbackVersion is the version the manifest falls back to when it differs from Version.
	FallbackVersion string `json:"fallbackVersion"`
	// FallbackPath is the absolute local path of the previous version bank.
	FallbackPath string   `json:"fallbackPath"`
	Author       string   `json:"author"`
	Tags         []string `json:"tags"`
	// Path is the bank's root on disk, which is what an export reads and a reload re-reads.
	Path string `json:"path"`
	// Pin is whether the bank is pinned to the top of the shelf.
	Pin bool `json:"pin"`
	// Extra holds the manifest's additional metadata, which the interface renders as a table.
	Extra map[string]any `json:"extra"`
	// Sources is how many question sources the bank holds.
	Sources int `json:"sources"`
	// Chunks is how many questions it holds across every source.
	Chunks int `json:"chunks"`
	// SyncedAt is when the bank was last synced, or empty while it never was.
	SyncedAt string `json:"syncedAt"`
	// VerifyStatus is the numeric outcome of the last verification: 0 unknown, 1 failed, 2 partial success, 3 success.
	VerifyStatus int `json:"verifyStatus"`
	// SyncStatus is the numeric outcome of the last sync on the same 0 to 3 scale.
	SyncStatus int `json:"syncStatus"`
}

// BankListDto lists every bank the index holds.
type BankListDto struct {
	Banks []BankMetaDto `json:"banks"`
}

// SourceDto is one question source of a bank.
type SourceDto struct {
	// Qsource is the database row id of the source, used by the analysis records.
	Qsource     int64  `json:"qsource"`
	Key         string `json:"key"`
	Name        string `json:"name"`
	Description string `json:"description"`
	// Qtype is the question type after the manifest's map has been applied.
	Qtype string `json:"qtype"`
	// Count is how many questions the source holds.
	Count int `json:"count"`
}

// ChunkDto is one question: its four documents, and the practice marks a reader puts on it.
type ChunkDto struct {
	ID string `json:"id"`
	// Qchunk is the database row id of the chunk, used by the analysis records.
	Qchunk int64 `json:"qchunk"`
	// Qtype is the source's type, repeated here because a question is listed without its source.
	Qtype string `json:"qtype"`
	// Question is the first line of the question document, which is what a list row prints.
	Question string `json:"question"`
	// The four documents as the JSON text they are stored as.
	Preceding string `json:"preceding"`
	Prompt    string `json:"prompt"`
	Following string `json:"following"`
	Answer    string `json:"answer"`
	// Collected is whether the question was saved into the collection.
	Collected bool `json:"collected"`
	// Marked is the practice mark.
	Marked bool `json:"marked"`
	// LastPracticed is when it was last answered, or empty while it never was.
	LastPracticed string `json:"lastPracticed"`
	// PracticeCount is how many times it has been answered; zero is a value.
	PracticeCount int `json:"practiceCount"`
}

// ImportInputDto is one import: a bank directory.
type ImportInputDto struct {
	// UID identifies the user the imported bank belongs to.
	UID string `json:"uid"`
	// Path is the bank's root: the directory holding manifest.yaml and qsources.
	Path string `json:"path"`
	// Pin pins the bank to the top of the shelf.
	Pin bool `json:"pin"`
	// Replace overwrites a bank with the same key instead of refusing it.
	Replace bool `json:"replace"`
}

// ExportInputDto is one export: which bank, where it goes, and under what name.
type ExportInputDto struct {
	// UID identifies the owner of the bank.
	UID string `json:"uid"`
	// BankKey is the bank to write out.
	BankKey string `json:"bankKey"`
	// Path is the directory the archive is written into.
	Path string `json:"path"`
	// Name is the file name without its extension; empty falls back to the bank's key.
	Name string `json:"name"`
	// Format is zip, tar or tar.gz; empty falls back to the configured default.
	Format string `json:"format"`
}

// ExportResultDto is where an export landed.
type ExportResultDto struct {
	Path    string `json:"path"`
	Sources int    `json:"sources"`
	Chunks  int    `json:"chunks"`
}

// ExportConfigDto is the export part of the service configuration, echoed by the interface so the dialog shows the
// configured directory and formats instead of a list of its own.
type ExportConfigDto struct {
	// Dir is the resolved directory an archive lands in by default.
	Dir string `json:"dir"`
	// Format lists the archive formats the dialog offers and the one preselected.
	Format ExportFormatDto `json:"format"`
}

// ExportFormatDto lists the archive formats the dialog offers and the one preselected.
type ExportFormatDto struct {
	Available []string `json:"available"`
	Default   string   `json:"default"`
}

// VerifyFindingDto is one problem found while checking a bank.
type VerifyFindingDto struct {
	// Scope names where the problem is: the manifest, a source or a question.
	Scope string `json:"scope"`
	// Key is the source or question id the problem belongs to, empty for the manifest.
	Key string `json:"key"`
	// Message is what is wrong, in words a person can act on.
	Message string `json:"message"`
}

// VerifyResultDto is what a check found.
type VerifyResultDto struct {
	BankKey string `json:"bankKey"`
	// Status is the numeric verification outcome: 0 unknown, 1 failed, 2 partial success, 3 success.
	Status   int                `json:"status"`
	Findings []VerifyFindingDto `json:"findings"`
}

// ChunkMarkInputDto names one question and the mark to set.
type ChunkMarkInputDto struct {
	// UID identifies the owner of the bank.
	UID       string `json:"uid"`
	BankKey   string `json:"bankKey"`
	SourceKey string `json:"sourceKey"`
	ChunkID   string `json:"chunkId"`
	// On is the new value of the mark.
	On bool `json:"on"`
}

// ChunkPracticeInputDto names one question to stamp as practiced.
type ChunkPracticeInputDto struct {
	// UID identifies the owner of the bank.
	UID       string `json:"uid"`
	BankKey   string `json:"bankKey"`
	SourceKey string `json:"sourceKey"`
	ChunkID   string `json:"chunkId"`
}

// BankConfigDto is the schema and grouped values of one bank's configuration.
type BankConfigDto struct {
	BankKey string `json:"bankKey"`
	// Schema describes every group and field the configuration tab renders, using the same field model as settings.
	Schema map[string]any `json:"schema"`
	// Values holds the stored value map of each configuration group, keyed by group name.
	Values map[string]map[string]any `json:"values"`
	// Defaults holds the service default value map of each group, used when a stored value breaks the schema.
	Defaults map[string]map[string]any `json:"defaults"`
}

// BankConfigInputDto writes one configuration group of one bank.
type BankConfigInputDto struct {
	// UID identifies the owner of the bank.
	UID     string `json:"uid"`
	BankKey string `json:"bankKey"`
	// Group names the configuration group the values belong to, for example sync.
	Group string `json:"group"`
	// Values is the complete value map of the group.
	Values map[string]any `json:"values"`
}

// BankListQueryDto names the owner whose shelf is requested.
type BankListQueryDto struct {
	// UID identifies the user whose banks are listed.
	UID string `json:"uid"`
}

// BankQueryDto names one bank of one owner.
type BankQueryDto struct {
	// UID identifies the owner of the bank.
	UID string `json:"uid"`
	// BankKey is the bank key inside the owner's shelf.
	BankKey string `json:"bankKey"`
}

// ChunkQueryDto names one source of one bank of one owner.
type ChunkQueryDto struct {
	// UID identifies the owner of the bank.
	UID string `json:"uid"`
	// BankKey is the bank key inside the owner's shelf.
	BankKey string `json:"bankKey"`
	// SourceKey is the source inside the bank.
	SourceKey string `json:"sourceKey"`
}

// BankPinInputDto names one bank and the pin value to store.
type BankPinInputDto struct {
	// UID identifies the owner of the bank.
	UID string `json:"uid"`
	// BankKey is the bank key inside the owner's shelf.
	BankKey string `json:"bankKey"`
	// Pin is whether the bank is pinned to the top of the shelf.
	Pin bool `json:"pin"`
}
