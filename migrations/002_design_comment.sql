CREATE TABLE design_comment (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz,
  page_path text NOT NULL,
  parent_id integer REFERENCES design_comment(id) ON DELETE CASCADE,
  author text NOT NULL CHECK (author IN ('owner', 'agent')),
  body text NOT NULL CHECK (length(trim(body)) > 0 AND length(body) <= 4000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolved_at timestamptz,
  anchor jsonb,
  CHECK ((status = 'resolved') = (resolved_at IS NOT NULL)),
  CHECK (parent_id IS NULL OR (status = 'open' AND anchor IS NULL))
);
CREATE INDEX design_comment_page_idx ON design_comment(page_path, id);
CREATE INDEX design_comment_parent_idx ON design_comment(parent_id);
