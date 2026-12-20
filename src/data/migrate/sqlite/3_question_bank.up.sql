-- Question banks and the business state that sits beside them.
--
-- Four tables, one subject. A bank row locates the directory on disk for one user and carries the two display
-- controls; the other three hang off it through a logical reference to its id. question_bank_states holds the latest outcome of the
-- verification and the sync, question_bank_analysis holds one payload per analysis group, and question_bank_configs
-- is reserved for the switches a bank will grow later so the row already exists when the first one lands.
--
-- The reference is logical on purpose, as with the account tables: foreign keys are off in this deployment and a soft
-- deleted bank must keep its state and analysis rows readable, so the link is stated in the column and enforced by the
-- service rather than by the engine.
--
-- Every table carries the standard bookkeeping columns. Timestamps are unix seconds throughout, matching the account
-- tables, so one unit runs through the tables a hand written query touches.

CREATE TABLE IF NOT EXISTS question_banks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    uid        TEXT    NOT NULL,                                -- logical reference to users.uid
    name       TEXT    NOT NULL CHECK (length(trim(name)) > 0), -- display name
    path       TEXT    NOT NULL CHECK (length(trim(path)) > 0), -- bank root directory
    pin        INTEGER NOT NULL DEFAULT 0 CHECK (pin IN (0, 1)), -- 0 unpinned, 1 pinned to the top of the shelf
    created_at INTEGER NOT NULL CHECK (created_at > 0),
    updated_at INTEGER NOT NULL CHECK (updated_at >= created_at),
    deleted_at INTEGER
);

-- A directory is one bank for a user while its row is live: importing the same directory again for that user must
-- reuse the row rather than leave two live rows pointing at one place. A removed row keeps its path, so the directory
-- can be imported again after the bank was deleted.
CREATE UNIQUE INDEX IF NOT EXISTS idx_question_banks_path_live ON question_banks (uid, path) WHERE deleted_at IS NULL;

-- The shelf reads one user's live banks with the pinned ones first, so the owner and flag lead the order the list is
-- drawn in.
CREATE INDEX IF NOT EXISTS idx_question_banks_pin_live ON question_banks (uid, pin DESC, id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_question_banks_deleted ON question_banks (deleted_at);

-- What the last verification and the last sync found, one row per live bank.
--
-- Neither status column carries a default: every value names an outcome the service observed, so the row is written
-- with the result of the check that produced it instead of inventing a pending state the enum does not have.
CREATE TABLE IF NOT EXISTS question_bank_states (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    question_bank_id INTEGER NOT NULL,                                      -- logical reference to question_banks.id
    verified         TEXT    NOT NULL CHECK (verified IN ('error', 'fail', 'part', 'success')),
    synced           TEXT    NOT NULL CHECK (synced IN ('error', 'fail', 'part', 'success')),
    created_at       INTEGER NOT NULL CHECK (created_at > 0),
    updated_at       INTEGER NOT NULL CHECK (updated_at >= created_at),
    deleted_at       INTEGER
);

-- One live state row per bank: the lookup by bank is the only read, and the partial unique index makes a second live
-- row impossible without turning an update into a read followed by a write.
CREATE UNIQUE INDEX IF NOT EXISTS idx_question_bank_states_bank_live ON question_bank_states (question_bank_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_question_bank_states_deleted ON question_bank_states (deleted_at);

-- Analysis payloads, one row per group a bank has produced.
--
-- group is a keyword in SQL, so the column name is quoted here and every query has to quote it as well.
--
-- record holds the payload of the group as compact JSON: no indentation, no extra spaces and no newlines. The column
-- is declared as bytes so a payload can grow beyond plain text later, while a compact JSON string fits the same
-- column because it stores what it is handed and the reader decides how to decode it.
CREATE TABLE IF NOT EXISTS question_bank_analysis (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    question_bank_id INTEGER NOT NULL,                                          -- logical reference to question_banks.id
    "group"          TEXT    NOT NULL CHECK (length(trim("group")) > 0),       -- analysis group the record belongs to
    record           BLOB    NOT NULL DEFAULT X'',                              -- compact JSON
    created_at       INTEGER NOT NULL CHECK (created_at > 0),
    updated_at       INTEGER NOT NULL CHECK (updated_at >= created_at),
    deleted_at       INTEGER
);

-- One live row per group of a bank: a re-analysis replaces the record of its group, and the soft deleted rows keep the
-- previous payloads readable without blocking the next row.
CREATE UNIQUE INDEX IF NOT EXISTS idx_question_bank_analysis_bank_group_live ON question_bank_analysis (question_bank_id, "group") WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_question_bank_analysis_deleted ON question_bank_analysis (deleted_at);

-- Reserved for the configuration of a bank: automatic updates, a verifier switch, and whatever else a bank grows.
--
-- It is created now with the standard columns alone so the one to one row can be written from the first import and a
-- later migration only adds the columns it names, instead of having to backfill rows for banks that already exist.
CREATE TABLE IF NOT EXISTS question_bank_configs (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    question_bank_id INTEGER NOT NULL, -- logical reference to question_banks.id
    created_at       INTEGER NOT NULL CHECK (created_at > 0),
    updated_at       INTEGER NOT NULL CHECK (updated_at >= created_at),
    deleted_at       INTEGER
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_question_bank_configs_bank_live ON question_bank_configs (question_bank_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_question_bank_configs_deleted ON question_bank_configs (deleted_at);
