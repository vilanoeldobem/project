-- Applicant-provided social links are private application data.
ALTER TABLE ngos ADD COLUMN social_links TEXT NOT NULL DEFAULT '{}';

-- Keep the existing R2 keys, metadata and references while adding one private PDF per application.
CREATE TABLE ngo_files_v18 (
  id           TEXT PRIMARY KEY,
  ngo_id       TEXT NOT NULL REFERENCES ngos(id),
  kind         TEXT NOT NULL CHECK (kind IN ('logo', 'document', 'social_contract')),
  content_type TEXT NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'application/pdf')),
  size         INTEGER NOT NULL CHECK (size > 0),
  uploaded_by  TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CHECK (kind <> 'social_contract' OR content_type = 'application/pdf')
);

INSERT INTO ngo_files_v18 (id, ngo_id, kind, content_type, size, uploaded_by, created_at)
SELECT id, ngo_id, kind, content_type, size, uploaded_by, created_at FROM ngo_files;
DROP TABLE ngo_files;
ALTER TABLE ngo_files_v18 RENAME TO ngo_files;

CREATE INDEX idx_ngo_files_ngo ON ngo_files(ngo_id, kind, created_at);
CREATE UNIQUE INDEX idx_ngo_files_one_logo ON ngo_files(ngo_id) WHERE kind = 'logo';
CREATE UNIQUE INDEX idx_ngo_files_one_social_contract ON ngo_files(ngo_id) WHERE kind = 'social_contract';
