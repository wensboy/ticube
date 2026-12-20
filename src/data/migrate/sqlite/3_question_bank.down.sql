-- Drop the question bank tables together with their indexes; sqlite removes the indexes with the table.
DROP INDEX IF EXISTS idx_question_bank_configs_deleted;
DROP INDEX IF EXISTS idx_question_bank_configs_bank_live;
DROP TABLE IF EXISTS question_bank_configs;

DROP INDEX IF EXISTS idx_question_bank_analysis_deleted;
DROP INDEX IF EXISTS idx_question_bank_analysis_bank_group_live;
DROP TABLE IF EXISTS question_bank_analysis;

DROP INDEX IF EXISTS idx_question_bank_states_deleted;
DROP INDEX IF EXISTS idx_question_bank_states_bank_live;
DROP TABLE IF EXISTS question_bank_states;

DROP INDEX IF EXISTS idx_question_banks_deleted;
DROP INDEX IF EXISTS idx_question_banks_pin_live;
DROP INDEX IF EXISTS idx_question_banks_path_live;
DROP TABLE IF EXISTS question_banks;
