package serviceQuestionBankImpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/jmoiron/sqlx"

	serviceQuestionBank "github.com/wensboy/ticube/backend/domain/service/biz/questionbank"
)

// Every method below is an unexported QuestionBankService method: SQL never leaves this file, and a caller asks for an
// intent ("load live banks", "persist a bank") rather than for a statement.

// listBankDaos reads every live bank row in shelf order: pinned first, then by insertion order.
func (s *QuestionBankService) listBankDaos(ctx context.Context) ([]QuestionBankDao, error) {
	rows := make([]QuestionBankDao, 0)
	if err := s.db.SelectContext(ctx, &rows, `SELECT id, uid, name, path, pin, created_at, updated_at, deleted_at
		FROM question_banks WHERE deleted_at IS NULL ORDER BY pin DESC, id ASC`); err != nil {
		return nil, err
	}
	return rows, nil
}

// stateDaoOf reads the live state row of one bank, reporting nil when none was written yet.
func (s *QuestionBankService) stateDaoOf(ctx context.Context, bankID int64) (*QuestionBankStateDao, error) {
	var row QuestionBankStateDao
	err := s.db.GetContext(ctx, &row, `SELECT id, question_bank_id, verified, synced, created_at, updated_at, deleted_at
		FROM question_bank_states WHERE question_bank_id = ? AND deleted_at IS NULL LIMIT 1`, bankID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &row, nil
}

// upsertBankDao writes the bank row of one object inside tx and answers the row as stored.
//
// A live path is one bank: an import of the same directory reuses the row, keeps its pin, and refreshes the name.
func upsertBankDao(ctx context.Context, tx *sqlx.Tx, bank *bankRecord, at int64) (QuestionBankDao, error) {
	pin := 0
	if bank.meta.Pin {
		pin = 1
	}

	var row QuestionBankDao
	err := tx.GetContext(ctx, &row, `SELECT id, uid, name, path, pin, created_at, updated_at, deleted_at
		FROM question_banks WHERE uid = ? AND path = ? AND deleted_at IS NULL LIMIT 1`, bank.uid, bank.meta.Path)
	if err == nil {
		if _, err := tx.ExecContext(ctx,
			`UPDATE question_banks SET name = ?, pin = ?, updated_at = ? WHERE id = ? AND uid = ?`,
			bank.meta.Name, pin, at, row.ID, bank.uid); err != nil {
			return QuestionBankDao{}, err
		}
		row.Name = bank.meta.Name
		row.Pin = int64(pin)
		row.UpdatedAt = at
		return row, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return QuestionBankDao{}, err
	}

	result, err := tx.ExecContext(ctx,
		`INSERT INTO question_banks (uid, name, path, pin, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
		bank.uid, bank.meta.Name, bank.meta.Path, pin, at, at)
	if err != nil {
		return QuestionBankDao{}, err
	}
	id, err := result.LastInsertId()
	if err != nil {
		return QuestionBankDao{}, err
	}
	return QuestionBankDao{
		ID:        id,
		UID:       bank.uid,
		Name:      bank.meta.Name,
		Path:      bank.meta.Path,
		Pin:       int64(pin),
		CreatedAt: at,
		UpdatedAt: at,
	}, nil
}

// saveStateDao writes the live state row of a bank, replacing the outcome of the two checks.
func saveStateDao(ctx context.Context, tx *sqlx.Tx, bankID int64, verified, synced string, at int64) error {
	var id int64
	err := tx.GetContext(ctx, &id, `SELECT id FROM question_bank_states
		WHERE question_bank_id = ? AND deleted_at IS NULL LIMIT 1`, bankID)
	if err == nil {
		_, err = tx.ExecContext(ctx,
			`UPDATE question_bank_states SET verified = ?, synced = ?, updated_at = ? WHERE id = ?`,
			verified, synced, at, id)
		return err
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	_, err = tx.ExecContext(ctx,
		`INSERT INTO question_bank_states (question_bank_id, verified, synced, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
		bankID, verified, synced, at, at)
	return err
}

// ensureConfigDao makes sure the one to one configuration row of a bank exists.
func ensureConfigDao(ctx context.Context, tx *sqlx.Tx, bankID int64, at int64) error {
	var id int64
	err := tx.GetContext(ctx, &id, `SELECT id FROM question_bank_configs
		WHERE question_bank_id = ? AND deleted_at IS NULL LIMIT 1`, bankID)
	if err == nil {
		return nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	_, err = tx.ExecContext(ctx,
		`INSERT INTO question_bank_configs (question_bank_id, created_at, updated_at) VALUES (?, ?, ?)`,
		bankID, at, at)
	return err
}

// sqlRunner is the part of *sqlx.DB and *sqlx.Tx the repository statements need, so one statement serves both a pool
// and a transaction.
type sqlRunner interface {
	GetContext(ctx context.Context, dest any, query string, args ...any) error
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// saveAnalysisDao writes one analysis group payload, replacing the live record of that group.
func saveAnalysisDao(ctx context.Context, runner sqlRunner, bankID int64, group string, record []byte, at int64) error {
	var id int64
	err := runner.GetContext(ctx, &id, `SELECT id FROM question_bank_analysis
		WHERE question_bank_id = ? AND "group" = ? AND deleted_at IS NULL LIMIT 1`, bankID, group)
	if err == nil {
		_, err = runner.ExecContext(ctx,
			`UPDATE question_bank_analysis SET record = ?, updated_at = ? WHERE id = ?`, record, at, id)
		return err
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	_, err = runner.ExecContext(ctx,
		`INSERT INTO question_bank_analysis (question_bank_id, "group", record, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?)`, bankID, group, record, at, at)
	return err
}

// updateBankPinDao sets the pin flag of one bank row owned by uid.
func updateBankPinDao(ctx context.Context, pool *sqlx.DB, uid string, bankID int64, pin bool, at int64) error {
	value := 0
	if pin {
		value = 1
	}
	_, err := pool.ExecContext(ctx,
		`UPDATE question_banks SET pin = ?, updated_at = ? WHERE id = ? AND uid = ? AND deleted_at IS NULL`,
		value, at, bankID, uid)
	return err
}

// softDeleteBankDao hides one bank row owned by uid behind deleted_at.
func softDeleteBankDao(ctx context.Context, pool *sqlx.DB, uid string, bankID int64, at int64) error {
	_, err := pool.ExecContext(ctx,
		`UPDATE question_banks SET deleted_at = ?, updated_at = ? WHERE id = ? AND uid = ? AND deleted_at IS NULL`,
		at, at, bankID, uid)
	return err
}

// persistBank writes one bank object and the rows that hang off it in one transaction.
//
// analysis, when given, is recorded as the practice group of the analysis table; import passes its first snapshot while
// reload and sync pass nil so they leave the existing analysis rows alone.
func (s *QuestionBankService) persistBank(bank *bankRecord, analysis *serviceQuestionBank.AnalysisDto) error {
	if s.db == nil {
		return fmt.Errorf("question bank database is not ready")
	}
	if bank.uid == "" {
		return fmt.Errorf("question bank owner is missing")
	}
	ctx := context.Background()
	at := time.Now().Unix()

	tx, err := s.db.BeginTxx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin bank transaction: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	row, err := upsertBankDao(ctx, tx, bank, at)
	if err != nil {
		return fmt.Errorf("write bank row: %w", err)
	}
	if err := saveStateDao(ctx, tx, row.ID, dbStateOf(bank.meta.VerifyStatus), dbStateOf(bank.meta.SyncStatus), at); err != nil {
		return fmt.Errorf("write bank state: %w", err)
	}
	if err := ensureConfigDao(ctx, tx, row.ID, at); err != nil {
		return fmt.Errorf("write bank config row: %w", err)
	}
	if analysis != nil {
		record, err := encodeRecord(*analysis)
		if err != nil {
			return fmt.Errorf("encode analysis record: %w", err)
		}
		if err := saveAnalysisDao(ctx, tx, row.ID, analysisGroupPractice, record, at); err != nil {
			return fmt.Errorf("write analysis record: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit bank transaction: %w", err)
	}

	bank.id = row.ID
	bank.meta.Pin = row.Pin != 0
	return nil
}

// saveBankState updates the state row of an already persisted bank.
func (s *QuestionBankService) saveBankState(bankID int64, verified, synced string) error {
	if s.db == nil {
		return fmt.Errorf("question bank database is not ready")
	}
	ctx := context.Background()
	at := time.Now().Unix()
	tx, err := s.db.BeginTxx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin state transaction: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	if err := saveStateDao(ctx, tx, bankID, verified, synced, at); err != nil {
		return fmt.Errorf("write bank state: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit state transaction: %w", err)
	}
	return nil
}

// saveAnalysisRecord encodes and writes one analysis group of a bank as compact JSON.
func (s *QuestionBankService) saveAnalysisRecord(bank *bankRecord, analysis serviceQuestionBank.AnalysisDto) error {
	if s.db == nil || bank.id == 0 {
		return fmt.Errorf("question bank is not persisted")
	}
	record, err := encodeRecord(analysis)
	if err != nil {
		return fmt.Errorf("encode analysis record: %w", err)
	}
	ctx := context.Background()
	if err := saveAnalysisDao(ctx, s.db, bank.id, analysisGroupPractice, record, time.Now().Unix()); err != nil {
		return fmt.Errorf("write analysis record: %w", err)
	}
	return nil
}

// setBankPin writes the pin flag of one bank row owned by uid.
func (s *QuestionBankService) setBankPin(uid string, bankID int64, pin bool) error {
	if s.db == nil {
		return fmt.Errorf("question bank database is not ready")
	}
	if err := updateBankPinDao(context.Background(), s.db, uid, bankID, pin, time.Now().Unix()); err != nil {
		return fmt.Errorf("write bank pin: %w", err)
	}
	return nil
}

// softDeleteBank hides one bank row owned by uid behind deleted_at.
func (s *QuestionBankService) softDeleteBank(uid string, bankID int64) error {
	if s.db == nil {
		return fmt.Errorf("question bank database is not ready")
	}
	if err := softDeleteBankDao(context.Background(), s.db, uid, bankID, time.Now().Unix()); err != nil {
		return fmt.Errorf("delete bank row: %w", err)
	}
	return nil
}
