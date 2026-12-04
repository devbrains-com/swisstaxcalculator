CREATE TABLE calculation_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  year integer NOT NULL,
  bfs integer NOT NULL,
  income integer NOT NULL,
  relationship text NOT NULL CHECK (relationship IN ('s', 'm')),
  children integer NOT NULL,
  client_kind text NOT NULL CHECK (client_kind IN ('mobile', 'desktop')),
  response_ms double precision NOT NULL
);
