package serviceUserImpl

import (
	"context"
	"time"

	domainContext "github.com/wensboy/lightpc/backend/domain/context"
	engineStore "github.com/wensboy/lightpc/backend/domain/engine/store"
)

// configKey is the subtree the account tables are declared under.
//
// It is the session subtree on purpose: the migration that created users, user_profiles and user_sessions belongs
// to the session service, so both services must read the same database entry rather than each naming its own.
const configKey = "default.runtime.services.session"

// sessionConfig mirrors the one field this service reads from that subtree.
type sessionConfig struct {
	Database string `json:"database"`
}

// defaultRecordLimit is how many history rows a request that names no count receives.
const defaultRecordLimit = 5

// maxRecordLimit caps a request so a caller cannot pull the whole history through the bridge.
const maxRecordLimit = 100

// minPasswordLength is the smallest replacement password the service accepts.
const minPasswordLength = 8

// maxSignatureLength mirrors the cap the profile form puts on the signature box.
const maxSignatureLength = 80

// timeLayout is the display form of a history entry.
const timeLayout = "2006/01/02 15:04:05"

// dateLayout is the key the heatmap groups days by.
const dateLayout = "2006-01-02"

// actionSignIn is the history verb the heatmap counts.
const actionSignIn = "sign_in"

// allowedGenders mirrors the check constraint on user_profiles.gender.
var allowedGenders = map[string]struct{}{
	"":       {},
	"male":   {},
	"female": {},
	"other":  {},
}

// now is the single place the flow reads the clock, so one save stamps one instant.
func now() int64 {
	return time.Now().Unix()
}

// db returns the open database, so a caller does not take the lock itself.
func (s *UserService) db() engineStore.DBStore {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.store
}

// apply runs the statements as one transaction.
//
// One save spans two tables, and half of a save is worse than none: the name would change while the nickname stayed
// behind, and the form would look like it succeeded.
func apply(store engineStore.DBStore, statements []engineStore.ExecCommand) error {
	ctx := context.Background()

	tx, err := store.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	for _, statement := range statements {
		if _, err := tx.Dispatch(ctx, statement); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// databaseOf resolves the database entry the account tables live in.
//
// The configured key wins; when the document names none, the first registered database is used, which is the same
// fallback the session service takes. The two must agree, or one of them would write to a file the other cannot read.
func databaseOf(registry engineStore.DbClient, cfg domainContext.ConfigContext) (engineStore.DBStore, string, bool) {
	key := domainContext.Decode[sessionConfig](cfg, configKey).Database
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
