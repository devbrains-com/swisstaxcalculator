ALTER TABLE calculation_log
  ALTER COLUMN created_at SET DEFAULT date_trunc('hour', now(), 'UTC');

UPDATE calculation_log
SET income = round(income::numeric / 1000) * 1000,
    created_at = date_trunc('hour', created_at, 'UTC')
WHERE income % 1000 <> 0 OR created_at <> date_trunc('hour', created_at, 'UTC');

ALTER TABLE calculation_log
  ADD CHECK (income % 1000 = 0),
  ADD CHECK (created_at = date_trunc('hour', created_at, 'UTC'));
