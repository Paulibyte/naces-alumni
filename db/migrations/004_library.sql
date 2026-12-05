-- NACES Alumni App — Stage 4: Library (documents + photo albums)

-- New role: Secretary (keeps minutes, constitution and records)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
  CHECK (role IN ('member','fin_sec','publicity','electoral','secretary','admin'));

CREATE TABLE documents (
  id            SERIAL PRIMARY KEY,
  title         TEXT NOT NULL,
  description   TEXT,
  category      TEXT NOT NULL CHECK (category IN ('constitution','minutes','financial','reports','forms','other')),
  doc_date      DATE,                 -- e.g. date of the meeting the minutes are for
  visibility    TEXT NOT NULL DEFAULT 'all' CHECK (visibility IN ('all','executives')),
  file_path     TEXT NOT NULL,
  file_name     TEXT NOT NULL,        -- original name, used when downloading
  file_ext      TEXT NOT NULL,
  file_size     INT NOT NULL,
  downloads     INT NOT NULL DEFAULT 0,
  uploaded_by   INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX documents_cat ON documents(category, created_at DESC);

CREATE TABLE albums (
  id            SERIAL PRIMARY KEY,
  title         TEXT NOT NULL,
  description   TEXT,
  event_date    DATE,
  cover_photo_id INT,
  created_by    INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE photos (
  id            SERIAL PRIMARY KEY,
  album_id      INT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  path          TEXT NOT NULL,        -- resized (max 2000px), location data removed
  thumb_path    TEXT NOT NULL,        -- small version for grids (saves members' data)
  width         INT,
  height        INT,
  caption       TEXT,
  uploaded_by   INT REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX photos_album ON photos(album_id, created_at);

ALTER TABLE albums ADD CONSTRAINT albums_cover_fk FOREIGN KEY (cover_photo_id) REFERENCES photos(id) ON DELETE SET NULL;
