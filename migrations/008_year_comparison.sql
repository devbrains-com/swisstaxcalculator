-- The year comparison (/jahresvergleich) logs its calculations in the same table: type 'years'.
-- A row holds the household like a row of the income map (income rounded to CHF 1'000,
-- relationship, children, the number of adjusted inputs), the later year in `year` and the
-- earlier one in `year_from`. Nothing else is added.
-- The check of 007 on `type` is replaced; `years` stays the staggering of the capital map.
ALTER TABLE calculation_log
  DROP CONSTRAINT calculation_log_type_check,
  ADD CONSTRAINT calculation_log_type_check
    CHECK (type IN ('income', 'capital', 'marriage', 'years')),
  ADD COLUMN year_from smallint CHECK (year_from BETWEEN 2000 AND 2100),
  ADD CHECK ((type = 'years') = (year_from IS NOT NULL));
