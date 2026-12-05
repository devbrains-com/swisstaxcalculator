-- The capital map (/kapitalbezug) logs its calculations in the same table: `type` tells them from
-- the income map. A capital row holds the withdrawn capital in `income` (rounded to CHF 1'000
-- like an income) and the number of yearly withdrawals in `years`. Nothing else is added: age,
-- sex, confession and the spouse are never stored, only how many of them were adjusted.
ALTER TABLE calculation_log
  ADD COLUMN type text NOT NULL DEFAULT 'income' CHECK (type IN ('income', 'capital')),
  ADD COLUMN years smallint CHECK (years BETWEEN 1 AND 5),
  ADD CHECK ((type = 'capital') = (years IS NOT NULL));
