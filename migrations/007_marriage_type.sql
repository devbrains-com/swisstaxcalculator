-- The marriage map (/heirat) logs its calculations in the same table: type 'marriage'. A row
-- holds the income of both partners together in `income` (rounded to CHF 1'000), relationship
-- 'm' and the number of children. How the income is split, the wealth and the confession are
-- never stored, only how many of the latter two were adjusted.
-- The check of 006 on `type` has a generated name: it is found by its definition.
DO $$
DECLARE
  name text;
BEGIN
  FOR name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'calculation_log'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%income%'
      AND pg_get_constraintdef(oid) LIKE '%capital%'
      AND pg_get_constraintdef(oid) NOT LIKE '%years%'
  LOOP
    EXECUTE format('ALTER TABLE calculation_log DROP CONSTRAINT %I', name);
  END LOOP;
END $$;

ALTER TABLE calculation_log
  ADD CONSTRAINT calculation_log_type_check CHECK (type IN ('income', 'capital', 'marriage'));
