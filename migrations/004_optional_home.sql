-- The home municipality is optional: the tax map compares with the Swiss median until one is chosen.
ALTER TABLE calculation_log ALTER COLUMN bfs DROP NOT NULL;
