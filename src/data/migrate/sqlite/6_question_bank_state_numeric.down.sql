-- Restore the original text state columns from the shared numeric scale.
--
-- 0 unknown -> error, 1 failed -> fail, 2 partial success -> part, 3 success -> success. The table is rebuilt because
-- SQLite cannot change a column type or a check constraint in place.
CREATE TABLE question_bank_states_old (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    question_bank_id INTEGER NOT NULL,                                      -- logical reference to question_banks.id
    verified         TEXT    NOT NULL CHECK (verified IN ('error', 'fail', 'part', 'success')),
    synced           TEXT    NOT NULL CHECK (synced IN ('error', 'fail', 'part', 'success')),
    created_at       INTEGER NOT NULL CHECK (created_at > 0),
    updated_at       INTEGER NOT NULL CHECK (updated_at >= created_at),
    deleted_at       INTEGER
);

INSERT INTO question_bank_states_old (id, question_bank_id, verified, synced, created_at, updated_at, deleted_at)
SELECT
    id,
    question_bank_id,
    CASE verified_state
        WHEN 3 THEN 'success'
        WHEN 2 THEN 'part'
        WHEN 1 THEN 'fail'
        ELSE 'error'
    END,
    CASE sync_state
        WHEN 3 THEN 'success'
        WHEN 2 THEN 'part'
        WHEN 1 THEN 'fail'
        ELSE 'error'
    END,
    created_at,
    updated_at,
    deleted_at
FROM question_bank_states;

DROP TABLE question_bank_states;
ALTER TABLE question_bank_states_old RENAME TO question_bank_states;

CREATE INDEX IF NOT EXISTS idx_question_bank_states_deleted ON question_bank_states (deleted_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_question_bank_states_bank_live ON question_bank_states (question_bank_id) WHERE deleted_at IS NULL;
