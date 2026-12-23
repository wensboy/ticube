-- Question sources and their question chunks under a bank.
--
-- A bank's directory is the source of truth for what the bank holds, while these two tables keep the indexed
-- hierarchy and the practice state a reader puts on each chunk. Both hang off their parent through logical
-- references: foreign keys are off in this deployment and a soft deleted parent must keep its children readable.
--
-- A source is unique by name inside one bank, and a chunk is unique by its manifest id inside one source. A removed
-- row frees its key again, so a sync can rebuild a deleted source or chunk without colliding with the old row.

CREATE TABLE IF NOT EXISTS question_sources (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    question_bank_id INTEGER NOT NULL,                                    -- logical reference to question_banks.id
    name             TEXT    NOT NULL CHECK (length(trim(name)) > 0),     -- source name, unique within the bank
    description      TEXT    NOT NULL DEFAULT '',                         -- source description
    question_type    TEXT    NOT NULL DEFAULT '',                         -- question type key, e.g. single.choice
    created_at       INTEGER NOT NULL CHECK (created_at > 0),
    updated_at       INTEGER NOT NULL CHECK (updated_at >= created_at),
    deleted_at       INTEGER
);

-- One live source per name inside a bank: syncing the same source reuses its row and keeps the chunk rows under it.
CREATE UNIQUE INDEX IF NOT EXISTS idx_question_sources_bank_name_live ON question_sources (question_bank_id, name) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_question_sources_deleted ON question_sources (deleted_at);

CREATE TABLE IF NOT EXISTS question_chunks (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    question_source_id  INTEGER NOT NULL,                                    -- logical reference to question_sources.id
    qchunk_id           TEXT    NOT NULL CHECK (length(trim(qchunk_id)) > 0), -- unique question chunk identifier in the source
    last_practiced      INTEGER NOT NULL DEFAULT 0 CHECK (last_practiced >= 0), -- unix seconds, 0 when never practiced
    practiced_count     INTEGER NOT NULL DEFAULT 0 CHECK (practiced_count >= 0),
    collected           INTEGER NOT NULL DEFAULT 0 CHECK (collected IN (0, 1)), -- 0 not collected, 1 collected
    marked              INTEGER NOT NULL DEFAULT 0 CHECK (marked IN (0, 1)),    -- 0 unmarked, 1 marked
    created_at          INTEGER NOT NULL CHECK (created_at > 0),
    updated_at          INTEGER NOT NULL CHECK (updated_at >= created_at),
    deleted_at          INTEGER
);

-- One live chunk per id inside a source: syncing preserves the practice columns of an existing chunk and frees a
-- removed chunk's id for a later re-add.
CREATE UNIQUE INDEX IF NOT EXISTS idx_question_chunks_source_qchunk_live ON question_chunks (question_source_id, qchunk_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_question_chunks_deleted ON question_chunks (deleted_at);
