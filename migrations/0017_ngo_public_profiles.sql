CREATE TABLE ngo_public_profiles (
  ngo_id TEXT PRIMARY KEY REFERENCES ngos(id) ON DELETE CASCADE,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  content TEXT,
  CHECK ((revision = 0 AND content IS NULL) OR (revision > 0 AND content IS NOT NULL AND json_valid(content)))
);

-- Existing public presentations stay visible until their owners publish an update.
-- Each new approval marks its separate presentation as pending in the same transaction.
CREATE TRIGGER ngo_public_profile_on_approval
AFTER UPDATE OF status ON ngos
WHEN NEW.status = 'published' AND OLD.status <> 'published'
BEGIN
  INSERT INTO ngo_public_profiles (ngo_id) VALUES (NEW.id) ON CONFLICT (ngo_id) DO NOTHING;
END;
