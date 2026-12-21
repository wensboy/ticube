package serviceQuestionTypeImpl

import "database/sql"

// QuestionTypeDao maps a row of question_types.
//
// Key is an SQL keyword, so queries quote it as "key" and this field carries the column name for scanning.
type QuestionTypeDao struct {
	ID          int64         `json:"id" db:"id"`
	UID         string        `json:"uid" db:"uid"`
	Icon        string        `json:"icon" db:"icon"`
	Key         string        `json:"key" db:"key"`
	Name        string        `json:"name" db:"name"`
	Description string        `json:"description" db:"description"`
	Shortcut    string        `json:"shortcut" db:"shortcut"`
	CreatedAt   int64         `json:"createdAt" db:"created_at"`
	UpdatedAt   int64         `json:"updatedAt" db:"updated_at"`
	DeletedAt   sql.NullInt64 `json:"deletedAt" db:"deleted_at"`
}
