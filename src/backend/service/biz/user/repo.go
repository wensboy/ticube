package serviceUserImpl

import (
	"context"
	"time"

	engineStore "github.com/wensboy/lightpc/backend/domain/engine/store"
	serviceUser "github.com/wensboy/lightpc/backend/domain/service/biz/user"
	serviceSession "github.com/wensboy/lightpc/backend/domain/service/session"
)

// Every method below is an unexported UserService method: SQL never leaves this file, and a caller asks for an
// intent ("read the live account", "write the profile") rather than for a statement.

// findAccountByUID reads the live row of the given pair, reporting nil when none exists.
//
// The account is part of the condition: a soft deleted account must not answer, and a uid that was never paired
// with that account must not either.
func (s *UserService) findAccountByUID(store engineStore.DBStore, auth serviceSession.AuthMetaDto) (*UserDao, error) {
	ctx := context.Background()
	response, err := store.Dispatch(ctx, engineStore.QueryCommand{
		SQL: `SELECT id, uid, uname, account, password, created_at, updated_at, deleted_at
			FROM users WHERE uid = ? AND account = ? AND deleted_at IS NULL LIMIT 1`,
		Args: []any{auth.UID, auth.Account},
	})
	if err != nil {
		return nil, err
	}

	query, ok := response.(engineStore.QueryResponse)
	if !ok || query.Rows == nil {
		return nil, nil
	}
	defer func() { _ = query.Rows.Close() }()

	// The statement carries LIMIT 1, so the cursor holds either one row or none. Reading it as "at most one"
	// keeps the exit paths explicit instead of hiding them inside a loop that only runs once.
	if !query.Rows.Next() {
		return nil, query.Rows.Err()
	}

	var row UserDao
	if err := query.Rows.Scan(&row.ID, &row.UID, &row.Uname, &row.Account, &row.Password,
		&row.CreatedAt, &row.UpdatedAt, &row.DeletedAt); err != nil {
		return nil, err
	}
	return &row, nil
}

// findProfile reads the live profile row of uid, reporting nil when the account has none.
func (s *UserService) findProfile(store engineStore.DBStore, uid string) (*UserProfileDao, error) {
	ctx := context.Background()
	response, err := store.Dispatch(ctx, engineStore.QueryCommand{
		SQL: `SELECT id, uid, email, phone, avatar, nickname, gender, signature, created_at, updated_at, deleted_at
			FROM user_profiles WHERE uid = ? AND deleted_at IS NULL LIMIT 1`,
		Args: []any{uid},
	})
	if err != nil {
		return nil, err
	}

	query, ok := response.(engineStore.QueryResponse)
	if !ok || query.Rows == nil {
		return nil, nil
	}
	defer func() { _ = query.Rows.Close() }()

	if !query.Rows.Next() {
		return nil, query.Rows.Err()
	}

	var row UserProfileDao
	if err := query.Rows.Scan(&row.ID, &row.UID, &row.Email, &row.Phone, &row.Avatar, &row.Nickname,
		&row.Gender, &row.Signature, &row.CreatedAt, &row.UpdatedAt, &row.DeletedAt); err != nil {
		return nil, err
	}
	return &row, nil
}

// saveProfile rewrites the display name and the detail columns as one transaction.
//
// The two tables hold the two halves of the same form, so a single save must not leave the name updated while the
// nickname stayed behind.
func (s *UserService) saveProfile(store engineStore.DBStore, uid string, input serviceUser.UserProfileInputDto) error {
	at := now()
	return apply(store, []engineStore.ExecCommand{
		{
			SQL:  `UPDATE users SET uname = ?, updated_at = ? WHERE uid = ? AND deleted_at IS NULL`,
			Args: []any{input.Uname, at, uid},
		},
		{
			SQL: `UPDATE user_profiles SET nickname = ?, phone = ?, email = ?, avatar = ?, gender = ?,
				signature = ?, updated_at = ? WHERE uid = ? AND deleted_at IS NULL`,
			Args: []any{input.Nickname, input.Phone, input.Email, input.Avatar, input.Gender,
				input.Signature, at, uid},
		},
	})
}

// savePassword replaces the stored hash of one account.
func (s *UserService) savePassword(store engineStore.DBStore, uid, password string) error {
	ctx := context.Background()
	_, err := store.Dispatch(ctx, engineStore.ExecCommand{
		SQL:  `UPDATE users SET password = ?, updated_at = ? WHERE uid = ? AND deleted_at IS NULL`,
		Args: []any{password, now(), uid},
	})
	return err
}

// sessionRecords reads the newest entries of one pair's history.
//
// The id breaks a tie between two rows written in the same second, so a limit never drops the row that came last.
func (s *UserService) sessionRecords(store engineStore.DBStore, auth serviceSession.AuthMetaDto, limit int) ([]UserSessionDao, error) {
	ctx := context.Background()
	response, err := store.Dispatch(ctx, engineStore.QueryCommand{
		SQL: `SELECT id, uid, account, action, expiration, created_at
			FROM user_sessions WHERE uid = ? AND account = ?
			ORDER BY created_at DESC, id DESC LIMIT ?`,
		Args: []any{auth.UID, auth.Account, limit},
	})
	if err != nil {
		return nil, err
	}

	query, ok := response.(engineStore.QueryResponse)
	if !ok || query.Rows == nil {
		return nil, nil
	}
	defer func() { _ = query.Rows.Close() }()

	rows := make([]UserSessionDao, 0, limit)
	for query.Rows.Next() {
		var row UserSessionDao
		if err := query.Rows.Scan(&row.ID, &row.UID, &row.Account, &row.Action, &row.Expiration, &row.CreatedAt); err != nil {
			return nil, err
		}
		rows = append(rows, row)
	}
	return rows, query.Rows.Err()
}

// countSessions answers how many entries one pair has, which is where the per account numbering starts.
func (s *UserService) countSessions(store engineStore.DBStore, auth serviceSession.AuthMetaDto) (int64, error) {
	ctx := context.Background()
	response, err := store.Dispatch(ctx, engineStore.QueryCommand{
		SQL:  `SELECT COUNT(*) FROM user_sessions WHERE uid = ? AND account = ?`,
		Args: []any{auth.UID, auth.Account},
	})
	if err != nil {
		return 0, err
	}

	query, ok := response.(engineStore.QueryResponse)
	if !ok || query.Rows == nil {
		return 0, nil
	}
	defer func() { _ = query.Rows.Close() }()

	if !query.Rows.Next() {
		return 0, query.Rows.Err()
	}
	var total int64
	if err := query.Rows.Scan(&total); err != nil {
		return 0, err
	}
	return total, nil
}

// signInInstants reads the sign in instants of one pair inside the half open window [from, to).
//
// The heatmap counts rows rather than summing a duration: a sign in row is what the table already records, so the
// grid and the history can never disagree about how much activity a day holds.
func (s *UserService) signInInstants(store engineStore.DBStore, auth serviceSession.AuthMetaDto, from, to int64) ([]int64, error) {
	ctx := context.Background()
	response, err := store.Dispatch(ctx, engineStore.QueryCommand{
		SQL: `SELECT created_at FROM user_sessions
			WHERE action = ? AND uid = ? AND account = ? AND created_at >= ? AND created_at < ?
			ORDER BY created_at`,
		Args: []any{actionSignIn, auth.UID, auth.Account, from, to},
	})
	if err != nil {
		return nil, err
	}

	query, ok := response.(engineStore.QueryResponse)
	if !ok || query.Rows == nil {
		return nil, nil
	}
	defer func() { _ = query.Rows.Close() }()

	instants := make([]int64, 0, 64)
	for query.Rows.Next() {
		var instant int64
		if err := query.Rows.Scan(&instant); err != nil {
			return nil, err
		}
		instants = append(instants, instant)
	}
	return instants, query.Rows.Err()
}

// yearWindow returns the half open window of one calendar year in local time.
func yearWindow(year int) (int64, int64) {
	start := time.Date(year, time.January, 1, 0, 0, 0, 0, time.Local)
	return start.Unix(), start.AddDate(1, 0, 0).Unix()
}
