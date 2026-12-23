-- Drop the question chunk and source tables together with their indexes; sqlite removes indexes with the tables.
DROP INDEX IF EXISTS idx_question_chunks_deleted;
DROP INDEX IF EXISTS idx_question_chunks_source_qchunk_live;
DROP TABLE IF EXISTS question_chunks;
DROP INDEX IF EXISTS idx_question_sources_deleted;
DROP INDEX IF EXISTS idx_question_sources_bank_name_live;
DROP TABLE IF EXISTS question_sources;
