-- Member feedback on announcements and news: likes, star ratings with reviews,
-- replies to comments and likes on comments.

-- Publishers can switch ratings/reviews off per post (comments already have their own switch)
ALTER TABLE posts ADD COLUMN IF NOT EXISTS allow_reviews BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS post_likes (
  post_id    INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

-- One review per member per post; they can change it later
CREATE TABLE IF NOT EXISTS post_reviews (
  id         SERIAL PRIMARY KEY,
  post_id    INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating     SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body       TEXT CHECK (body IS NULL OR length(body) <= 1500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS post_reviews_post ON post_reviews(post_id, updated_at DESC);

-- Replies: a comment may answer another comment (one level deep, enforced in the app)
ALTER TABLE post_comments ADD COLUMN IF NOT EXISTS parent_id INT REFERENCES post_comments(id) ON DELETE CASCADE;
ALTER TABLE post_comments ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS comment_likes (
  comment_id INT NOT NULL REFERENCES post_comments(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);
