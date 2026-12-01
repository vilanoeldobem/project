ALTER TABLE ngos ADD COLUMN people_per_100_brl INTEGER
  CHECK (people_per_100_brl IS NULL OR (
    typeof(people_per_100_brl) = 'integer' AND people_per_100_brl BETWEEN 0 AND 9007199254740991
  ));
