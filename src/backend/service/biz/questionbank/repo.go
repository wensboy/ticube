package serviceQuestionBankImpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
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
	err := s.db.GetContext(ctx, &row, `SELECT id, question_bank_id, sync_state, verified_state, created_at, updated_at, deleted_at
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
func saveStateDao(ctx context.Context, tx *sqlx.Tx, bankID int64, syncState, verifiedState int, at int64) error {
	var id int64
	err := tx.GetContext(ctx, &id, `SELECT id FROM question_bank_states
		WHERE question_bank_id = ? AND deleted_at IS NULL LIMIT 1`, bankID)
	if err == nil {
		_, err = tx.ExecContext(ctx,
			`UPDATE question_bank_states SET sync_state = ?, verified_state = ?, updated_at = ? WHERE id = ?`,
			syncState, verifiedState, at, id)
		return err
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return err
	}
	_, err = tx.ExecContext(ctx,
		`INSERT INTO question_bank_states (question_bank_id, sync_state, verified_state, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
		bankID, syncState, verifiedState, at, at)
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
	if err := saveStateDao(ctx, tx, row.ID, bank.meta.SyncStatus, bank.meta.VerifyStatus, at); err != nil {
		return fmt.Errorf("write bank state: %w", err)
	}
	if err := ensureConfigDao(ctx, tx, row.ID, at); err != nil {
		return fmt.Errorf("write bank config row: %w", err)
	}
	if err := reconcileQuestionSourcesTx(ctx, tx, row.ID, bank, at); err != nil {
		return fmt.Errorf("align question sources: %w", err)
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
func (s *QuestionBankService) saveBankState(bankID int64, syncState, verifiedState int) error {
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

	if err := saveStateDao(ctx, tx, bankID, syncState, verifiedState, at); err != nil {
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

// softDeleteBank hides one bank row owned by uid behind deleted_at together with its source and chunk rows.
func (s *QuestionBankService) softDeleteBank(uid string, bankID int64) error {
	if s.db == nil {
		return fmt.Errorf("question bank database is not ready")
	}
	ctx := context.Background()
	at := time.Now().Unix()
	tx, err := s.db.BeginTxx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin bank delete transaction: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	if _, err := tx.ExecContext(ctx,
		`UPDATE question_chunks SET deleted_at = ?, updated_at = ?
		 WHERE deleted_at IS NULL AND question_source_id IN (
			SELECT id FROM question_sources WHERE question_bank_id = ? AND deleted_at IS NULL
		 )`, at, at, bankID); err != nil {
		return fmt.Errorf("delete bank chunks: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE question_sources SET deleted_at = ?, updated_at = ?
		 WHERE question_bank_id = ? AND deleted_at IS NULL`, at, at, bankID); err != nil {
		return fmt.Errorf("delete bank sources: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE question_banks SET deleted_at = ?, updated_at = ? WHERE id = ? AND uid = ? AND deleted_at IS NULL`,
		at, at, bankID, uid); err != nil {
		return fmt.Errorf("delete bank row: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit bank delete transaction: %w", err)
	}
	return nil
}

// practicedAtLabel turns the stored unix timestamp into the RFC3339 label a chunk DTO carries; zero means never
// practiced and answers the empty string.
func practicedAtLabel(value int64) string {
	if value <= 0 {
		return ""
	}
	return time.Unix(value, 0).Format(time.RFC3339)
}

// practicedTimestamp is the inverse of practicedAtLabel for writing a chunk row's timestamp column.
func practicedTimestamp(label string) int64 {
	if strings.TrimSpace(label) == "" {
		return 0
	}
	parsed, err := time.Parse(time.RFC3339, label)
	if err != nil {
		return 0
	}
	return parsed.Unix()
}

// applyChunkMarks copies the persisted practice columns of a chunk row onto the in memory record.
func applyChunkMarks(chunk *chunkRecord, row QuestionChunkDao) {
	chunk.collected = row.Collected != 0
	chunk.marked = row.Marked != 0
	chunk.lastPracticed = practicedAtLabel(row.LastPracticed)
	chunk.practiceCount = int(row.PracticedCount)
}

// applyStoredMarks loads the practice columns of a bank's persisted sources and chunks onto its parsed records.
func (s *QuestionBankService) applyStoredMarks(bank *bankRecord) error {
	if s.db == nil || bank.id == 0 || len(bank.sources) == 0 {
		return nil
	}
	ctx := context.Background()
	sources := make([]QuestionSourceDao, 0)
	if err := s.db.SelectContext(ctx, &sources,
		`SELECT id, question_bank_id, name, description, question_type, created_at, updated_at, deleted_at
		FROM question_sources WHERE question_bank_id = ? AND deleted_at IS NULL`, bank.id); err != nil {
		return err
	}
	sourceIDByName := make(map[string]int64, len(sources))
	for _, row := range sources {
		sourceIDByName[row.Name] = row.ID
	}
	for _, source := range bank.sources {
		sourceID, found := sourceIDByName[source.name]
		if !found {
			continue
		}
		chunks := make([]QuestionChunkDao, 0)
		if err := s.db.SelectContext(ctx, &chunks,
			`SELECT id, question_source_id, qchunk_id, last_practiced, practiced_count, collected, marked,
				created_at, updated_at, deleted_at
			FROM question_chunks WHERE question_source_id = ? AND deleted_at IS NULL`, sourceID); err != nil {
			return err
		}
		chunkByID := make(map[string]QuestionChunkDao, len(chunks))
		for _, row := range chunks {
			chunkByID[row.QchunkID] = row
		}
		for _, chunk := range source.chunks {
			if row, ok := chunkByID[chunk.id]; ok {
				applyChunkMarks(chunk, row)
			}
		}
	}
	return nil
}

// reconcileQuestionSourcesTx aligns the persisted question_sources and question_chunks rows of one bank with the
// filesystem source of truth represented by bank.
//
// Sources are matched by name inside the bank and chunks by qchunk_id inside the source. Missing rows are added and
// descriptive source columns are updated in place; after all additions, rows no longer present in bank are soft
// deleted, so a changed identifier is handled as add first, delete afterwards. Existing chunk rows keep their practice
// columns and those values are copied back onto bank so the in memory index matches the database.
func reconcileQuestionSourcesTx(ctx context.Context, tx *sqlx.Tx, bankID int64, bank *bankRecord, at int64) error {
	existingSources := make([]QuestionSourceDao, 0)
	if err := tx.SelectContext(ctx, &existingSources,
		`SELECT id, question_bank_id, name, description, question_type, created_at, updated_at, deleted_at
		FROM question_sources WHERE question_bank_id = ? AND deleted_at IS NULL`, bankID); err != nil {
		return err
	}
	sourceByName := make(map[string]QuestionSourceDao, len(existingSources))
	for _, row := range existingSources {
		sourceByName[row.Name] = row
	}

	existingChunks := make([]QuestionChunkDao, 0)
	if err := tx.SelectContext(ctx, &existingChunks,
		`SELECT c.id, c.question_source_id, c.qchunk_id, c.last_practiced, c.practiced_count, c.collected, c.marked,
			c.created_at, c.updated_at, c.deleted_at
		FROM question_chunks c
		JOIN question_sources s ON s.id = c.question_source_id
		WHERE s.question_bank_id = ? AND s.deleted_at IS NULL AND c.deleted_at IS NULL`, bankID); err != nil {
		return err
	}
	chunksBySource := make(map[int64]map[string]QuestionChunkDao)
	for _, row := range existingChunks {
		if chunksBySource[row.QuestionSourceID] == nil {
			chunksBySource[row.QuestionSourceID] = map[string]QuestionChunkDao{}
		}
		chunksBySource[row.QuestionSourceID][row.QchunkID] = row
	}

	liveSourceNames := make(map[string]struct{}, len(bank.sources))
	for _, source := range bank.sources {
		name := strings.TrimSpace(source.name)
		if name == "" {
			return fmt.Errorf("question source name is empty")
		}
		if _, duplicate := liveSourceNames[name]; duplicate {
			return fmt.Errorf("duplicate question source name %q", name)
		}
		liveSourceNames[name] = struct{}{}

		sourceID := int64(0)
		if row, found := sourceByName[name]; found {
			sourceID = row.ID
			if row.Description != source.description || row.QuestionType != source.qtype {
				if _, err := tx.ExecContext(ctx,
					`UPDATE question_sources SET description = ?, question_type = ?, updated_at = ? WHERE id = ?`,
					source.description, source.qtype, at, row.ID); err != nil {
					return err
				}
			}
		} else {
			result, err := tx.ExecContext(ctx,
				`INSERT INTO question_sources (question_bank_id, name, description, question_type, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, ?)`,
				bankID, name, source.description, source.qtype, at, at)
			if err != nil {
				return err
			}
			newID, err := result.LastInsertId()
			if err != nil {
				return err
			}
			sourceID = newID
		}

		liveChunkIDs := make(map[string]struct{}, len(source.chunks))
		currentChunks := chunksBySource[sourceID]
		for _, chunk := range source.chunks {
			chunkID := strings.TrimSpace(chunk.id)
			if chunkID == "" {
				return fmt.Errorf("question chunk id is empty in source %q", name)
			}
			if _, duplicate := liveChunkIDs[chunkID]; duplicate {
				// The parser already reports duplicate ids; the database keeps one live row per key.
				continue
			}
			liveChunkIDs[chunkID] = struct{}{}

			if row, found := currentChunks[chunkID]; found {
				applyChunkMarks(chunk, row)
				continue
			}
			result, err := tx.ExecContext(ctx,
				`INSERT INTO question_chunks (question_source_id, qchunk_id, last_practiced, practiced_count, collected, marked, created_at, updated_at)
				VALUES (?, ?, 0, 0, 0, 0, ?, ?)`,
				sourceID, chunkID, at, at)
			if err != nil {
				return err
			}
			newID, err := result.LastInsertId()
			if err != nil {
				return err
			}
			applyChunkMarks(chunk, QuestionChunkDao{
				ID:               newID,
				QuestionSourceID: sourceID,
				QchunkID:         chunkID,
				CreatedAt:        at,
				UpdatedAt:        at,
			})
		}

		// Remove what the filesystem no longer declares only after every new chunk has been added.
		for chunkID, row := range currentChunks {
			if _, stillLive := liveChunkIDs[chunkID]; stillLive {
				continue
			}
			if _, err := tx.ExecContext(ctx,
				`UPDATE question_chunks SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`,
				at, at, row.ID); err != nil {
				return err
			}
		}
	}

	// Remove sources no longer declared by the filesystem after all new and updated sources are in place.
	for name, row := range sourceByName {
		if _, stillLive := liveSourceNames[name]; stillLive {
			continue
		}
		if _, err := tx.ExecContext(ctx,
			`UPDATE question_chunks SET deleted_at = ?, updated_at = ?
			 WHERE question_source_id = ? AND deleted_at IS NULL`, at, at, row.ID); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx,
			`UPDATE question_sources SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL`,
			at, at, row.ID); err != nil {
			return err
		}
	}
	return nil
}

// ensureQuestionSourceTx answers the live row id of one source, inserting it when a bank predates the source tables.
func ensureQuestionSourceTx(ctx context.Context, tx *sqlx.Tx, bankID int64, source *sourceRecord, at int64) (int64, error) {
	var id int64
	err := tx.GetContext(ctx, &id,
		`SELECT id FROM question_sources WHERE question_bank_id = ? AND name = ? AND deleted_at IS NULL LIMIT 1`,
		bankID, source.name)
	if err == nil {
		return id, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}
	result, err := tx.ExecContext(ctx,
		`INSERT INTO question_sources (question_bank_id, name, description, question_type, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?)`,
		bankID, source.name, source.description, source.qtype, at, at)
	if err != nil {
		return 0, err
	}
	return result.LastInsertId()
}

// setChunkMark writes one of the two mark columns of a chunk to the database and onto the in memory record.
func (s *QuestionBankService) setChunkMark(bank *bankRecord, source *sourceRecord, chunk *chunkRecord, field string, on bool) error {
	if s.db == nil {
		return fmt.Errorf("question bank database is not ready")
	}
	ctx := context.Background()
	at := time.Now().Unix()
	tx, err := s.db.BeginTxx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin chunk mark transaction: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	sourceID, err := ensureQuestionSourceTx(ctx, tx, bank.id, source, at)
	if err != nil {
		return fmt.Errorf("write question source: %w", err)
	}

	var row QuestionChunkDao
	err = tx.GetContext(ctx, &row,
		`SELECT id, question_source_id, qchunk_id, last_practiced, practiced_count, collected, marked, created_at, updated_at, deleted_at
		FROM question_chunks WHERE question_source_id = ? AND qchunk_id = ? AND deleted_at IS NULL LIMIT 1`,
		sourceID, chunk.id)
	if errors.Is(err, sql.ErrNoRows) {
		collected := boolToInt(chunk.collected)
		marked := boolToInt(chunk.marked)
		if field == "collected" {
			collected = boolToInt(on)
		} else {
			marked = boolToInt(on)
		}
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO question_chunks (question_source_id, qchunk_id, last_practiced, practiced_count, collected, marked, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			sourceID, chunk.id, practicedTimestamp(chunk.lastPracticed), chunk.practiceCount, collected, marked, at, at); err != nil {
			return fmt.Errorf("write question chunk: %w", err)
		}
	} else if err != nil {
		return fmt.Errorf("read question chunk: %w", err)
	} else if field == "collected" {
		if _, err := tx.ExecContext(ctx,
			`UPDATE question_chunks SET collected = ?, updated_at = ? WHERE id = ?`,
			boolToInt(on), at, row.ID); err != nil {
			return err
		}
	} else {
		if _, err := tx.ExecContext(ctx,
			`UPDATE question_chunks SET marked = ?, updated_at = ? WHERE id = ?`,
			boolToInt(on), at, row.ID); err != nil {
			return err
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit chunk mark transaction: %w", err)
	}
	if field == "collected" {
		chunk.collected = on
	} else {
		chunk.marked = on
	}
	return nil
}

// recordChunkPractice writes one practice attempt of a chunk to the database and onto the in memory record: the
// timestamp becomes now and the count grows by one.
func (s *QuestionBankService) recordChunkPractice(bank *bankRecord, source *sourceRecord, chunk *chunkRecord) error {
	if s.db == nil {
		return fmt.Errorf("question bank database is not ready")
	}
	ctx := context.Background()
	now := time.Now()
	at := now.Unix()
	tx, err := s.db.BeginTxx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin chunk practice transaction: %w", err)
	}
	defer func() { _ = tx.Rollback() }()

	sourceID, err := ensureQuestionSourceTx(ctx, tx, bank.id, source, at)
	if err != nil {
		return fmt.Errorf("write question source: %w", err)
	}

	var row QuestionChunkDao
	err = tx.GetContext(ctx, &row,
		`SELECT id, question_source_id, qchunk_id, last_practiced, practiced_count, collected, marked, created_at, updated_at, deleted_at
		FROM question_chunks WHERE question_source_id = ? AND qchunk_id = ? AND deleted_at IS NULL LIMIT 1`,
		sourceID, chunk.id)
	var practicedCount int64
	if errors.Is(err, sql.ErrNoRows) {
		practicedCount = int64(chunk.practiceCount) + 1
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO question_chunks (question_source_id, qchunk_id, last_practiced, practiced_count, collected, marked, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
			sourceID, chunk.id, at, practicedCount, boolToInt(chunk.collected), boolToInt(chunk.marked), at, at); err != nil {
			return fmt.Errorf("write question chunk: %w", err)
		}
	} else if err != nil {
		return fmt.Errorf("read question chunk: %w", err)
	} else {
		if _, err := tx.ExecContext(ctx,
			`UPDATE question_chunks SET last_practiced = ?, practiced_count = practiced_count + 1, updated_at = ? WHERE id = ?`,
			at, at, row.ID); err != nil {
			return fmt.Errorf("update chunk practice: %w", err)
		}
		if err := tx.GetContext(ctx, &practicedCount,
			`SELECT practiced_count FROM question_chunks WHERE id = ?`, row.ID); err != nil {
			return fmt.Errorf("read chunk practice: %w", err)
		}
	}

	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit chunk practice transaction: %w", err)
	}
	chunk.lastPracticed = practicedAtLabel(at)
	chunk.practiceCount = int(practicedCount)
	return nil
}

// boolToInt maps a boolean column to the 0/1 integer sqlite stores.
func boolToInt(value bool) int64 {
	if value {
		return 1
	}
	return 0
}
