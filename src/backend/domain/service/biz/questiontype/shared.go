package serviceQuestionType

import (
	interError "github.com/wensboy/ticube/backend/internal/error"
)

// ConfigKey is the configuration subtree the service and its peers read.
const ConfigKey = "default.runtime.services.questionType"

// Error keys published by the question type service.
const (
	// ErrKeyDatabaseMissing reports that the configured database is not reachable.
	ErrKeyDatabaseMissing = "error::service.questiontype::database_missing"
	// ErrKeyNotAuthenticated reports a call that carries no user identifier.
	ErrKeyNotAuthenticated = "error::service.questiontype::not_authenticated"
	// ErrKeyQuestionTypeNotFound reports a key the user does not own a live row for.
	ErrKeyQuestionTypeNotFound = "error::service.questiontype::not_found"
	// ErrKeyKeyExists reports a key already used by another live row of the user or an internal type.
	ErrKeyKeyExists = "error::service.questiontype::key_exists"
	// ErrKeyInvalidInput reports a field the table constraints would refuse.
	ErrKeyInvalidInput = "error::service.questiontype::invalid_input"
)

// Errors lists every error this service publishes.
var Errors = []interError.Option{
	{Key: ErrKeyDatabaseMissing, Code: interError.ErrCodeNotExist, Msg: "questiontype: database unavailable"},
	{Key: ErrKeyNotAuthenticated, Code: interError.ErrCodeNotExist, Msg: "questiontype: not signed in"},
	{Key: ErrKeyQuestionTypeNotFound, Code: interError.ErrCodeNotExist, Msg: "questiontype: question type not found"},
	{Key: ErrKeyKeyExists, Code: interError.ErrCodeInvalidParam, Msg: "questiontype: key is already in use"},
	{Key: ErrKeyInvalidInput, Code: interError.ErrCodeInvalidParam, Msg: "questiontype: invalid input"},
}

// Config is the runtime.services.questionType subtree.
type Config struct {
	// Internal lists the built-in question types the service maps into a user's list when enableInternal is on.
	Internal []InternalQuestionTypeConfig `json:"internal"`
}

// InternalQuestionTypeConfig is one built-in question type declaration.
type InternalQuestionTypeConfig struct {
	Icon        string `json:"icon"`
	Key         string `json:"key"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Shortcut    string `json:"shortcut"`
}

// InternalKeys answers the distinct non empty keys declared by the internal list, in declaration order.
func (c Config) InternalKeys() []string {
	keys := make([]string, 0, len(c.Internal))
	seen := map[string]struct{}{}
	for _, entry := range c.Internal {
		key := entry.Key
		if key == "" {
			continue
		}
		if _, found := seen[key]; found {
			continue
		}
		seen[key] = struct{}{}
		keys = append(keys, key)
	}
	return keys
}

// QuestionTypeDto is one question type the practice surface can switch to.
type QuestionTypeDto struct {
	Key         string `json:"key"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Icon        string `json:"icon"`
	Shortcut    string `json:"shortcut"`
	// Internal is true for a built-in type from configuration instead of a user row.
	Internal bool `json:"internal"`
}

// QuestionTypeListDto aggregates one user's question types with the configured built-in types in one answer.
//
// QuestionTypes always carries both groups, with Internal marking the built-in entries; EnableInternal reports the
// setting the interface uses to show or hide the internal group, so a setting change only needs a refetch.
type QuestionTypeListDto struct {
	QuestionTypes  []QuestionTypeDto `json:"questionTypes"`
	EnableInternal bool              `json:"enableInternal"`
}

// QuestionTypeListQueryDto names the owner whose question types are requested.
type QuestionTypeListQueryDto struct {
	UID string `json:"uid"`
}

// QuestionTypeQueryDto names one question type of one owner.
type QuestionTypeQueryDto struct {
	UID string `json:"uid"`
	Key string `json:"key"`
}

// QuestionTypeInputDto carries the fields one creation writes.
type QuestionTypeInputDto struct {
	UID         string `json:"uid"`
	Icon        string `json:"icon"`
	Key         string `json:"key"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Shortcut    string `json:"shortcut"`
}

// QuestionTypeUpdateInputDto carries the row to rewrite together with the editable fields. CurrentKey names the row
// before the edit; Key is the key after it, since the key itself is editable.
type QuestionTypeUpdateInputDto struct {
	UID         string `json:"uid"`
	CurrentKey  string `json:"currentKey"`
	Icon        string `json:"icon"`
	Key         string `json:"key"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Shortcut    string `json:"shortcut"`
}
