-- Move the question bank state columns onto the shared numeric scale without dropping any row.
--
-- The original text enums map onto the new numbers as error -> 0 (unknown), fail -> 1 (failed), part -> 2 (partial
-- success), success -> 3 (success). SQLite cannot change a column type or a check constraint in place, so the table is
-- rebuilt and its rows are copied across; the live row indexes follow the rebuilt table.
CREATE TABLE question_bank_states_new (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    question_bank_id INTEGER NOT NULL,                                      -- logical reference to question_banks.id
    sync_state       INTEGER NOT NULL CHECK (sync_state IN (0, 1, 2, 3)), -- 0 unknown, 1 failed, 2 partial success, 3 success
    verified_state   INTEGER NOT NULL CHECK (verified_state IN (0, 1, 2, 3)), -- same scale as sync_state
    created_at       INTEGER NOT NULL CHECK (created_at > 0),
    updated_at       INTEGER NOT NULL CHECK (updated_at >= created_at),
    deleted_at       INTEGER
);

INSERT INTO question_bank_states_new (id, question_bank_id, sync_state, verified_state, created_at, updated_at, deleted_at)
SELECT
    id,
    question_bank_id,
    CASE synced
        WHEN 'success' THEN 3
        WHEN 'part' THEN 2
        WHEN 'fail' THEN 1
        ELSE 0
    END,
    CASE verified
        WHEN 'success' THEN 3
        WHEN 'part' THEN 2
        WHEN 'fail' THEN 1
        ELSE 0
    END,
    created_at,
    updated_at,
    deleted_at
FROM question_bank_states;

DROP TABLE question_bank_states;
ALTER TABLE question_bank_states_new RENAME TO question_bank_states;

CREATE INDEX IF NOT EXISTS idx_question_bank_states_deleted ON question_bank_states (deleted_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_question_bank_states_bank_live ON question_bank_states (question_bank_id) WHERE deleted_at IS NULL;
