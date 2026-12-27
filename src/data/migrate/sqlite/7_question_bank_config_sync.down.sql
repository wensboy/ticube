-- Remove the sync configuration column from question_bank_configs and restore the migration 6 layout.
ALTER TABLE question_bank_configs DROP COLUMN sync;
