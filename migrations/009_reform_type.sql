-- The map of the abolition of the imputed rental value (/eigenmietwert) logs its calculations in
-- the same table: type 'reform'. A row holds the household like a row of the income map (income
-- rounded to CHF 1'000, relationship, children, the number of adjusted inputs). The values of the
-- home and the year of the first purchase are never stored.
-- The check of 008 on `type` is replaced.
ALTER TABLE calculation_log
  DROP CONSTRAINT calculation_log_type_check,
  ADD CONSTRAINT calculation_log_type_check
    CHECK (type IN ('income', 'capital', 'marriage', 'years', 'reform'));
