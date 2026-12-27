-- Add the sync configuration column to question_bank_configs, right after question_bank_id.
--
-- Each config group has its own column holding the compact JSON of that group's values; sync is the first group to
-- land. SQLite cannot add a column in the middle of an existing table, so the table is rebuilt with the column in its
-- final position and every existing row copied across with an empty payload, which the service reads as defaults.
CREATE TABLE question_bank_configs_new (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    question_bank_id INTEGER NOT NULL, -- logical reference to question_banks.id
    sync             BLOB    NOT NULL DEFAULT X'', -- compact JSON of the sync config group
    created_at       INTEGER NOT NULL CHECK (created_at > 0),
    updated_at       INTEGER NOT NULL CHECK (updated_at >= created_at),
    deleted_at       INTEGER
);

INSERT INTO question_bank_configs_new (id, question_bank_id, sync, created_at, updated_at, deleted_at)
SELECT id, question_bank_id, X'', created_at, updated_at, deleted_at FROM question_bank_configs;

DROP TABLE question_bank_configs;
ALTER TABLE question_bank_configs_new RENAME TO question_bank_configs;

CREATE UNIQUE INDEX IF NOT EXISTS idx_question_bank_configs_bank_live ON question_bank_configs (question_bank_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_question_bank_configs_deleted ON question_bank_configs (deleted_at);
