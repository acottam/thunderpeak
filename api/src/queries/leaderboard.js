const pool = require('../db');

// Rankings for GET /leaderboard (docs/api.md, Leaderboard). Ties share a rank (RANK), and only
// users with points are ranked. Each query is built from a `ranked` step so the top entries and
// the signed-in user's own row always agree.

const GLOBAL_RANKED = `
  WITH ranked AS (
    SELECT user_id, username, total_points::int AS total_points, visit_count::int AS visit_count,
           RANK() OVER (ORDER BY total_points DESC)::int AS rank
    FROM user_scores
    WHERE total_points > 0
  )`;

// Everything earned at one park: its check-ins plus the hikes, activities and sightings on them.
const PARK_RANKED = `
  WITH park_points AS (
    SELECT user_id, points_awarded, 1 AS is_visit FROM scored_visits WHERE park_id = $1
    UNION ALL SELECT user_id, points_awarded, 0 FROM scored_hikes WHERE park_id = $1
    UNION ALL SELECT user_id, points_awarded, 0 FROM scored_activities WHERE park_id = $1
    UNION ALL SELECT user_id, points_awarded, 0 FROM scored_sightings WHERE park_id = $1
  ), totals AS (
    SELECT user_id, SUM(points_awarded)::int AS total_points, SUM(is_visit)::int AS visit_count
    FROM park_points
    GROUP BY user_id
  ), ranked AS (
    SELECT t.user_id, u.username, t.total_points, t.visit_count,
           RANK() OVER (ORDER BY t.total_points DESC)::int AS rank
    FROM totals t
    JOIN users u ON u.id = t.user_id
    WHERE t.total_points > 0
  )`;

async function topEntries(rankedSql, params, limit) {
  const result = await pool.query(
    `${rankedSql}
     SELECT rank, username, total_points, visit_count
     FROM ranked
     ORDER BY rank, username
     LIMIT $${params.length + 1}`,
    [...params, limit],
  );
  return result.rows;
}

// The signed-in user's row. Users with 0 points aren't ranked, so they get rank null.
async function ownEntry(rankedSql, params, userId, parkId) {
  const ranked = await pool.query(
    `${rankedSql}
     SELECT rank, username, total_points, visit_count
     FROM ranked
     WHERE user_id = $${params.length + 1}`,
    [...params, userId],
  );
  if (ranked.rows[0]) return ranked.rows[0];

  const user = await pool.query(
    parkId
      ? `SELECT u.username,
                (SELECT count(*)::int FROM visits v WHERE v.user_id = u.id AND v.park_id = $2) AS visit_count
         FROM users u WHERE u.id = $1`
      : `SELECT u.username,
                (SELECT count(*)::int FROM visits v WHERE v.user_id = u.id) AS visit_count
         FROM users u WHERE u.id = $1`,
    parkId ? [userId, parkId] : [userId],
  );
  if (!user.rows[0]) return null;
  return { rank: null, username: user.rows[0].username, total_points: 0, visit_count: user.rows[0].visit_count };
}

async function getGlobalLeaderboard(limit, userId) {
  const entries = await topEntries(GLOBAL_RANKED, [], limit);
  const me = userId ? await ownEntry(GLOBAL_RANKED, [], userId, null) : null;
  return { entries, me };
}

async function getParkLeaderboard(parkId, limit, userId) {
  const entries = await topEntries(PARK_RANKED, [parkId], limit);
  const me = userId ? await ownEntry(PARK_RANKED, [parkId], userId, parkId) : null;
  return { entries, me };
}

async function findParkName(parkId) {
  const result = await pool.query('SELECT name FROM parks WHERE id = $1', [parkId]);
  return result.rows[0]?.name ?? null;
}

module.exports = { getGlobalLeaderboard, getParkLeaderboard, findParkName };
