package serviceQuestionBankImpl

import (
	"database/sql"
	"encoding/json"
	"fmt"
)

// QuestionBankDao maps a row of question_banks.
type QuestionBankDao struct {
	ID        int64         `json:"id" db:"id"`
	UID       string        `json:"uid" db:"uid"`
	Name      string        `json:"name" db:"name"`
	Path      string        `json:"path" db:"path"`
	Pin       int64         `json:"pin" db:"pin"`
	CreatedAt int64         `json:"createdAt" db:"created_at"`
	UpdatedAt int64         `json:"updatedAt" db:"updated_at"`
	DeletedAt sql.NullInt64 `json:"deletedAt" db:"deleted_at"`
}

// QuestionBankStateDao maps a row of question_bank_states. QuestionBankID is a logical reference to question_banks.id;
// there is no foreign key.
type QuestionBankStateDao struct {
	ID             int64         `json:"id" db:"id"`
	QuestionBankID int64         `json:"questionBankId" db:"question_bank_id"`
	SyncState      int64         `json:"syncState" db:"sync_state"`
	VerifiedState  int64         `json:"verifiedState" db:"verified_state"`
	CreatedAt      int64         `json:"createdAt" db:"created_at"`
	UpdatedAt      int64         `json:"updatedAt" db:"updated_at"`
	DeletedAt      sql.NullInt64 `json:"deletedAt" db:"deleted_at"`
}

// QuestionBankAnalysisDao maps a row of question_bank_analysis.
//
// Group is an SQL keyword, so every query quotes it as "group".
type QuestionBankAnalysisDao struct {
	ID             int64         `json:"id" db:"id"`
	QuestionBankID int64         `json:"questionBankId" db:"question_bank_id"`
	Group          string        `json:"group" db:"group"`
	Record         []byte        `json:"record" db:"record"`
	CreatedAt      int64         `json:"createdAt" db:"created_at"`
	UpdatedAt      int64         `json:"updatedAt" db:"updated_at"`
	DeletedAt      sql.NullInt64 `json:"deletedAt" db:"deleted_at"`
}

// QuestionBankConfigDao maps a row of question_bank_configs. Sync holds the compact JSON of the sync group.
type QuestionBankConfigDao struct {
	ID             int64         `json:"id" db:"id"`
	QuestionBankID int64         `json:"questionBankId" db:"question_bank_id"`
	Sync           []byte        `json:"sync" db:"sync"`
	CreatedAt      int64         `json:"createdAt" db:"created_at"`
	UpdatedAt      int64         `json:"updatedAt" db:"updated_at"`
	DeletedAt      sql.NullInt64 `json:"deletedAt" db:"deleted_at"`
}

// syncConfigRecord is the compact JSON payload stored in question_bank_configs.sync.
type syncConfigRecord struct {
	Mode        string `json:"mode"`
	Source      string `json:"source"`
	Interval    string `json:"interval"`
	OverlayMode string `json:"overlayMode"`
}

// QuestionSourceDao maps a row of question_sources. QuestionBankID is a logical reference to question_banks.id; there
// is no foreign key.
type QuestionSourceDao struct {
	ID             int64         `json:"id" db:"id"`
	QuestionBankID int64         `json:"questionBankId" db:"question_bank_id"`
	Name           string        `json:"name" db:"name"`
	Description    string        `json:"description" db:"description"`
	QuestionType   string        `json:"questionType" db:"question_type"`
	CreatedAt      int64         `json:"createdAt" db:"created_at"`
	UpdatedAt      int64         `json:"updatedAt" db:"updated_at"`
	DeletedAt      sql.NullInt64 `json:"deletedAt" db:"deleted_at"`
}

// QuestionChunkDao maps a row of question_chunks. QuestionSourceID is a logical reference to question_sources.id;
// there is no foreign key.
type QuestionChunkDao struct {
	ID               int64         `json:"id" db:"id"`
	QuestionSourceID int64         `json:"questionSourceId" db:"question_source_id"`
	QchunkID         string        `json:"qchunkId" db:"qchunk_id"`
	LastPracticed    int64         `json:"lastPracticed" db:"last_practiced"`
	PracticedCount   int64         `json:"practicedCount" db:"practiced_count"`
	Collected        int64         `json:"collected" db:"collected"`
	Marked           int64         `json:"marked" db:"marked"`
	CreatedAt        int64         `json:"createdAt" db:"created_at"`
	UpdatedAt        int64         `json:"updatedAt" db:"updated_at"`
	DeletedAt        sql.NullInt64 `json:"deletedAt" db:"deleted_at"`
}

// encodeRecord writes value as compact JSON, which is the shape a question_bank_analysis.record carries: no
// indentation, no extra spaces and no newlines. The usual compression is not applied at this stage.
func encodeRecord(value any) ([]byte, error) {
	raw, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	return raw, nil
}

// decodeRecord reverses encodeRecord, so a reader can ask what a stored payload holds.
func decodeRecord[T any](record []byte) (T, error) {
	var value T
	if len(record) == 0 {
		return value, nil
	}
	if err := json.Unmarshal(record, &value); err != nil {
		return value, fmt.Errorf("decode analysis record: %w", err)
	}
	return value, nil
}
