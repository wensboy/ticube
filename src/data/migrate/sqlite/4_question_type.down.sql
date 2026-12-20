-- Drop the question type table together with its indexes; sqlite removes the indexes with the table.
DROP INDEX IF EXISTS idx_question_types_deleted;
DROP INDEX IF EXISTS idx_question_types_uid_key_live;
DROP TABLE IF EXISTS question_types;
