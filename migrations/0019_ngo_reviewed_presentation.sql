-- Only new or re-submitted applications using the public presentation form opt in.
ALTER TABLE ngos ADD COLUMN publish_presentation_on_approval INTEGER NOT NULL DEFAULT 0
  CHECK (publish_presentation_on_approval IN (0, 1));
