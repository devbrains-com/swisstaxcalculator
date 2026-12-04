-- "Mehr Angaben" of the tax map: the log keeps only how many advanced fields were adjusted,
-- never the entered values (salaries, ages, confession, wealth, ...).
ALTER TABLE calculation_log
  ADD COLUMN adjusted smallint NOT NULL DEFAULT 0 CHECK (adjusted >= 0);
