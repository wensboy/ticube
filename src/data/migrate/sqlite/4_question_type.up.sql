-- Question types owned by an account.
--
-- A type row carries the unique key a bank's source type maps onto, together with the labels the switcher and the
-- editor render. The link to users.uid is logical, matching the other business tables, so a soft deleted account
-- leaves its rows readable and the table stays cheap to rebuild.
--
-- A type belongs to one user: the key is unique among that user's live rows, and a removed row frees the key again.
-- key is a keyword in SQL, so the column name is quoted here and every query has to quote it as well.

CREATE TABLE IF NOT EXISTS question_types (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    uid         TEXT    NOT NULL,                                 -- logical reference to users.uid
    icon        TEXT    NOT NULL DEFAULT '',                      -- icon path or url
    "key"       TEXT    NOT NULL CHECK (length(trim("key")) > 0), -- question type unique key
    name        TEXT    NOT NULL CHECK (length(trim(name)) > 0),  -- display name
    description TEXT    NOT NULL DEFAULT '',                      -- one line note
    shortcut    TEXT    NOT NULL DEFAULT '',                      -- keyboard shortcut hint
    created_at  INTEGER NOT NULL CHECK (created_at > 0),
    updated_at  INTEGER NOT NULL CHECK (updated_at >= created_at),
    deleted_at  INTEGER
);

-- A key is unique among one user's live types only: a removed type must be able to be created again with the same
-- key, while two live rows cannot share it.
CREATE UNIQUE INDEX IF NOT EXISTS idx_question_types_uid_key_live ON question_types (uid, "key") WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_question_types_deleted ON question_types (deleted_at);
