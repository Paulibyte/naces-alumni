import { query } from './db';

// A post is visible on the feed when published and not past its expiry date
const LIVE = `p.status = 'published' AND (p.expires_at IS NULL OR p.expires_at >= CURRENT_DATE)`;

export async function getFeed(userId, kind, { limit = 50 } = {}) {
  const { rows } = await query(
    `SELECT p.id, p.kind, p.title, p.body, p.cover_path, p.priority, p.pinned, p.published_at, p.expires_at,
            u.full_name AS author, (r.user_id IS NOT NULL) AS is_read,
            (SELECT COUNT(*) FROM post_comments c WHERE c.post_id = p.id)::int AS comments,
            (SELECT COUNT(*) FROM post_likes l WHERE l.post_id = p.id)::int AS likes,
            EXISTS (SELECT 1 FROM post_likes l WHERE l.post_id = p.id AND l.user_id = $1) AS liked,
            rv.reviews, rv.avg_rating
       FROM posts p
       LEFT JOIN LATERAL (SELECT COUNT(*)::int AS reviews, ROUND(AVG(rating)::numeric, 1)::float AS avg_rating
                            FROM post_reviews WHERE post_id = p.id) rv ON true
       LEFT JOIN users u ON u.id = p.author_id
       LEFT JOIN post_reads r ON r.post_id = p.id AND r.user_id = $1
      WHERE ${LIVE} AND ($2::text IS NULL OR p.kind = $2)
      ORDER BY p.pinned DESC, p.published_at DESC
      LIMIT $3`,
    [userId, kind || null, limit]
  );
  return rows;
}

/** Unread posts from the last 30 days (older ones never nag new members). */
export async function getUnreadCount(userId) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS n FROM posts p
      WHERE ${LIVE} AND p.published_at > now() - interval '30 days'
        AND NOT EXISTS (SELECT 1 FROM post_reads r WHERE r.post_id = p.id AND r.user_id = $1)`,
    [userId]
  );
  return rows[0].n;
}

export async function getPost(id) {
  const { rows } = await query(
    `SELECT p.*, u.full_name AS author FROM posts p LEFT JOIN users u ON u.id = p.author_id WHERE p.id = $1`,
    [id]
  );
  return rows[0] || null;
}

export async function markRead(postId, userId) {
  await query('INSERT INTO post_reads (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [postId, userId]);
}

/** Comments with like counts; replies carry parent_id and are grouped under their parent by the page. */
export async function getComments(postId, userId) {
  const { rows } = await query(
    `SELECT c.id, c.parent_id, c.body, c.created_at, c.edited_at, c.user_id, u.full_name, u.role,
            (SELECT COUNT(*) FROM comment_likes l WHERE l.comment_id = c.id)::int AS likes,
            EXISTS (SELECT 1 FROM comment_likes l WHERE l.comment_id = c.id AND l.user_id = $2) AS liked
       FROM post_comments c JOIN users u ON u.id = c.user_id
      WHERE c.post_id = $1 ORDER BY c.created_at`,
    [postId, userId || 0]
  );
  return rows;
}

/** Likes, rating summary (with 1–5 star breakdown) and this member's own like/review. */
export async function getFeedback(postId, userId) {
  const [likes, summary, mine, recent] = await Promise.all([
    query(
      `SELECT COUNT(*)::int AS n, bool_or(user_id = $2) AS liked FROM post_likes WHERE post_id = $1`,
      [postId, userId]
    ),
    query(
      `SELECT COUNT(*)::int AS n, ROUND(AVG(rating)::numeric, 1)::float AS avg,
              COUNT(*) FILTER (WHERE rating = 5)::int AS s5, COUNT(*) FILTER (WHERE rating = 4)::int AS s4,
              COUNT(*) FILTER (WHERE rating = 3)::int AS s3, COUNT(*) FILTER (WHERE rating = 2)::int AS s2,
              COUNT(*) FILTER (WHERE rating = 1)::int AS s1
         FROM post_reviews WHERE post_id = $1`,
      [postId]
    ),
    query('SELECT rating, body, updated_at FROM post_reviews WHERE post_id = $1 AND user_id = $2', [postId, userId]),
    query(
      `SELECT u.full_name FROM post_likes l JOIN users u ON u.id = l.user_id
        WHERE l.post_id = $1 ORDER BY l.created_at DESC LIMIT 3`,
      [postId]
    ),
  ]);
  return {
    likes: likes.rows[0].n,
    liked: !!likes.rows[0].liked,
    likers: recent.rows.map((r) => r.full_name),
    rating: summary.rows[0],
    myReview: mine.rows[0] || null,
  };
}

export async function getReviews(postId) {
  const { rows } = await query(
    `SELECT r.id, r.rating, r.body, r.created_at, r.updated_at, r.user_id, u.full_name, u.role
       FROM post_reviews r JOIN users u ON u.id = r.user_id
      WHERE r.post_id = $1 ORDER BY (r.body IS NULL), r.updated_at DESC`,
    [postId]
  );
  return rows;
}

/** Plain-text excerpt for cards */
export function excerpt(body, n = 180) {
  const t = body.replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n).replace(/\s\S*$/, '') + '…' : t;
}
