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
}

// Titypes the parser supports, as the design doc encodes them.
const (
	TitypeSingleChoice    = "single.choice"
	TitypeMultipleChoice  = "multiple.choice"
	TitypeJudgementChoice = "judgement.choice"
	TitypeFill            = "fill"
	TitypeDescriptive     = "descriptive"
	TitypeProgram         = "program"
)

// SupportedTitypes lists the question types a bank may declare after its map has been applied.
var SupportedTitypes = []string{
	TitypeSingleChoice,
	TitypeMultipleChoice,
	TitypeJudgementChoice,
	TitypeFill,
	TitypeDescriptive,
	TitypeProgram,
}

// Config is the runtime.services.questionbank subtree.
//
// It is the service's whole tuning surface: the directory its file system work lives under, the standard question
// types the code supports, what an export falls back on, and which documents a question must have to pass a check.
// Nothing below is hard coded in the implementation, so a build can ship a different arrangement without a code change.
type Config struct {
	// Root is the root directory the service reads and writes banks under, written as a local:// resource path.
	Root string `json:"root"`
	// Database is a ref resource naming the database instance that holds the question bank rows.
	Database string `json:"database"`
	// Titypes lists the standard question types the code supports. However a bank spells a type, the manifest's map
	// has to resolve it onto one of these values.
	Titypes []string `json:"titypes"`
	// Export holds the export values the interface echoes and the writer falls back on.
	Export ExportConfig `json:"export"`
	// Verify holds the rules a bank is checked against.
	Verify VerifyConfig `json:"verify"`
}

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

// BankMetaDto is one bank's meta: what the manifest declared, plus what the index knows about it.
type BankMetaDto struct {
	Key         string   `json:"key"`
	Name        string   `json:"name"`
	Description string   `json:"description"`
	Version     string   `json:"version"`
	Author      string   `json:"author"`
	Tags        []string `json:"tags"`
	// Path is the bank's root on disk, which is what an export reads and a reload re-reads.
	Path string `json:"path"`
	// Pin is whether the bank is pinned to the top of the shelf.
	Pin bool `json:"pin"`
	// Extra holds every meta key the interface has no column for.
	Extra map[string]string `json:"extra"`
	// Sources is how many question sources the bank holds.
	Sources int `json:"sources"`
	// Chunks is how many questions it holds across every source.
	Chunks int `json:"chunks"`
	// SyncedAt is when the bank was last synced, or empty while it never was.
	SyncedAt string `json:"syncedAt"`
	// Verified is the outcome of the last verification: ok, partial or failed.
	VerifyStatus string `json:"verifyStatus"`
	// SyncStatus is the outcome of the last sync: ok or failed.
	SyncStatus string `json:"syncStatus"`
}

// BankListDto lists every bank the index holds.
type BankListDto struct {
	Banks []BankMetaDto `json:"banks"`
}

// SourceDto is one question source of a bank.
type SourceDto struct {
	Key         string `json:"key"`
	Name        string `json:"name"`
	Description string `json:"description"`
	// Titype is the question type after the manifest's map has been applied.
	Titype string `json:"titype"`
	// Count is how many questions the source holds.
	Count int `json:"count"`
}

// ChunkDto is one question: its four documents, and the practice marks a reader puts on it.
type ChunkDto struct {
	ID string `json:"id"`
	// Titype is the source's type, repeated here because a question is listed without its source.
	Titype string `json:"titype"`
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
	// Status is ok, partial or failed: ok with no findings, partial with findings that still leave the bank usable.
	Status   string             `json:"status"`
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

// AnalysisDto is the practice figures of one bank.
type AnalysisDto struct {
	// Total is how many questions the bank holds.
	Total int `json:"total"`
	// Collected is how many were collected.
	Collected int `json:"collected"`
	// Marked is how many carry a practice mark.
	Marked int `json:"marked"`
	// Practised is how many have been answered at least once.
	Practised int `json:"practised"`
	// Sources is the per source breakdown, in bank order.
	Sources []SourceAnalysisDto `json:"sources"`
}

// SourceAnalysisDto is the practice figures of one source.
type SourceAnalysisDto struct {
	Key           string `json:"key"`
	Name          string `json:"name"`
	Total         int    `json:"total"`
	Practised     int    `json:"practised"`
	PracticeCount int    `json:"practiceCount"`
}

// BankConfigDto is the program side control set of a bank.
//
// It is not part of the manifest: the bank stays a directory of files, and these are how this application manages it.
type BankConfigDto struct {
	BankKey string `json:"bankKey"`
	// Verifier picks how strictly the bank is checked: strict, lenient or none.
	Verifier string `json:"verifier"`
	// UpdateMode says how the bank is refreshed: manual, pull or push.
	UpdateMode string `json:"updateMode"`
	// UpdateEndpoint is the address a pull reads from, empty when the mode does not pull.
	UpdateEndpoint string `json:"updateEndpoint"`
	// UpdateInterval is the minutes between automatic pulls; 0 disables them.
	UpdateInterval int `json:"updateInterval"`
}

// BankConfigInputDto carries the fields one save may rewrite.
type BankConfigInputDto struct {
	// UID identifies the owner of the bank.
	UID            string `json:"uid"`
	BankKey        string `json:"bankKey"`
	Verifier       string `json:"verifier"`
	UpdateMode     string `json:"updateMode"`
	UpdateEndpoint string `json:"updateEndpoint"`
	UpdateInterval int    `json:"updateInterval"`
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
