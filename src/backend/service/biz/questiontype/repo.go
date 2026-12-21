package serviceQuestionTypeImpl

import (
	"context"
	"time"

	engineStore "github.com/wensboy/ticube/backend/domain/engine/store"
)

// Every method below is an unexported QuestionTypeService statement: SQL stays in this file and callers ask for an
// intent rather than a query.

// listQuestionTypeDaos reads the live rows of one owner in insertion order.
func (s *QuestionTypeService) listQuestionTypeDaos(store engineStore.DBStore, uid string) ([]QuestionTypeDao, error) {
	ctx := context.Background()
	response, err := store.Dispatch(ctx, engineStore.QueryCommand{
		SQL: `SELECT id, uid, icon, "key", name, description, shortcut, created_at, updated_at, deleted_at
			FROM question_types WHERE uid = ? AND deleted_at IS NULL ORDER BY id ASC`,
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

	rows := make([]QuestionTypeDao, 0)
	for query.Rows.Next() {
		var row QuestionTypeDao
		if err := query.Rows.Scan(&row.ID, &row.UID, &row.Icon, &row.Key, &row.Name,
			&row.Description, &row.Shortcut, &row.CreatedAt, &row.UpdatedAt, &row.DeletedAt); err != nil {
			return nil, err
		}
		rows = append(rows, row)
	}
	if err := query.Rows.Err(); err != nil {
		return nil, err
	}
	return rows, nil
}

// findQuestionTypeDao reads the live row of one key for one owner, reporting nil when none exists.
func (s *QuestionTypeService) findQuestionTypeDao(store engineStore.DBStore, uid, key string) (*QuestionTypeDao, error) {
	ctx := context.Background()
	response, err := store.Dispatch(ctx, engineStore.QueryCommand{
		SQL: `SELECT id, uid, icon, "key", name, description, shortcut, created_at, updated_at, deleted_at
			FROM question_types WHERE uid = ? AND "key" = ? AND deleted_at IS NULL LIMIT 1`,
		Args: []any{uid, key},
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
	var row QuestionTypeDao
	if err := query.Rows.Scan(&row.ID, &row.UID, &row.Icon, &row.Key, &row.Name,
		&row.Description, &row.Shortcut, &row.CreatedAt, &row.UpdatedAt, &row.DeletedAt); err != nil {
		return nil, err
	}
	return &row, nil
}

// insertQuestionTypeDao writes one row and answers its assigned id.
func (s *QuestionTypeService) insertQuestionTypeDao(store engineStore.DBStore, row QuestionTypeDao) (int64, error) {
	ctx := context.Background()
	response, err := store.Dispatch(ctx, engineStore.ExecCommand{
		SQL: `INSERT INTO question_types (uid, icon, "key", name, description, shortcut, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		Args: []any{row.UID, row.Icon, row.Key, row.Name, row.Description, row.Shortcut, row.CreatedAt, row.UpdatedAt},
	})
	if err != nil {
		return 0, err
	}
	exec, ok := response.(engineStore.ExecResponse)
	if !ok || exec.Result == nil {
		return 0, nil
	}
	return exec.Result.LastInsertId()
}

// updateQuestionTypeDao rewrites one live row, locating it by its current key so a rename stays one statement.
func (s *QuestionTypeService) updateQuestionTypeDao(store engineStore.DBStore, uid, currentKey string, row QuestionTypeDao) error {
	ctx := context.Background()
	_, err := store.Dispatch(ctx, engineStore.ExecCommand{
		SQL: `UPDATE question_types
			SET "key" = ?, icon = ?, name = ?, description = ?, shortcut = ?, updated_at = ?
			WHERE uid = ? AND "key" = ? AND deleted_at IS NULL`,
		Args: []any{row.Key, row.Icon, row.Name, row.Description, row.Shortcut, row.UpdatedAt, uid, currentKey},
	})
	return err
}

// softDeleteQuestionTypeDao hides one live row behind deleted_at.
func (s *QuestionTypeService) softDeleteQuestionTypeDao(store engineStore.DBStore, uid, key string, at int64) error {
	ctx := context.Background()
	_, err := store.Dispatch(ctx, engineStore.ExecCommand{
		SQL: `UPDATE question_types SET deleted_at = ?, updated_at = ?
			WHERE uid = ? AND "key" = ? AND deleted_at IS NULL`,
		Args: []any{at, at, uid, key},
	})
	return err
}

// stamp answers the updated timestamp of a row, never earlier than when it was created.
func stamp(createdAt int64) int64 {
	now := time.Now().Unix()
	if now < createdAt {
		return createdAt
	}
	return now
}
