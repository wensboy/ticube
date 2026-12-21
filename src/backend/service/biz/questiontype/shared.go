package serviceQuestionTypeImpl

import (
	"fmt"
	"strings"

	domainContext "github.com/wensboy/ticube/backend/domain/context"
	engineStore "github.com/wensboy/ticube/backend/domain/engine/store"
	serviceQuestionType "github.com/wensboy/ticube/backend/domain/service/biz/questiontype"
	interConfig "github.com/wensboy/ticube/backend/internal/config"
	interError "github.com/wensboy/ticube/backend/internal/error"
)

// settingEnableInternalKey is the user setting that decides whether the configured internal types are mapped into the
// list. It is read straight from the setting engine so a change takes effect on the next read without a service call.
const settingEnableInternalKey = "general.questionType.enableInternal"

// questionBankConfigKey is the sibling subtree that names the shared database instance.
const questionBankConfigKey = "default.runtime.services.questionBank"

type sharedDatabaseConfig struct {
	Database string `json:"database"`
}

// requireUID trims and checks the owner a call acts for. Every row of question_types belongs to one users.uid.
func requireUID(uid string) (string, error) {
	value := strings.TrimSpace(uid)
	if value == "" {
		return "", interError.Retrieve(serviceQuestionType.ErrKeyNotAuthenticated)
	}
	return value, nil
}

// databaseOf resolves the database entry the question type rows live in.
//
// The question bank subtree names the database both biz tables share as a ref resource; when it is absent or does not
// point at a registered entry, the first registered database is used, matching how the account service resolves its
// store. Reading the sibling config here keeps the lookup on configContext rather than through another service.
func databaseOf(registry engineStore.DbClient, cfg domainContext.ConfigContext) (engineStore.DBStore, string, bool) {
	key := ""
	if cfg != nil {
		raw := domainContext.Decode[sharedDatabaseConfig](cfg, questionBankConfigKey).Database
		if raw != "" {
			if resource, err := interConfig.NewResource(raw); err == nil {
				if ref, refErr := resource.ResourceRef(); refErr == nil {
					key = ref
				}
			}
		}
	}
	if key == "" {
		keys := registry.DBKeys()
		if len(keys) == 0 {
			return nil, "", false
		}
		key = keys[0]
	}
	store, found := registry.DB(key)
	if !found {
		return nil, key, false
	}
	return store, key, true
}

// validKey checks a trimmed question type key against the table constraint.
func validKey(key string) error {
	if key == "" {
		return interError.Retrieve(serviceQuestionType.ErrKeyInvalidInput).
			Wrap(fmt.Errorf("question type key is empty"))
	}
	return nil
}

// validName checks a trimmed question type name against the table constraint.
func validName(name string) error {
	if name == "" {
		return interError.Retrieve(serviceQuestionType.ErrKeyInvalidInput).
			Wrap(fmt.Errorf("question type name is empty"))
	}
	return nil
}
