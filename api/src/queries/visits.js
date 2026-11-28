const pool = require('../db');

// Record a check-in and return its current score and next reward date from scored_visits.
async function createVisit(userId, parkId, visitedDate) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const park = await client.query('SELECT name FROM parks WHERE id = $1', [parkId]);
    if (!park.rows[0]) {
      await client.query('ROLLBACK');
      return { notFound: true };
    }

    if (visitedDate) {
      const dateCheck = await client.query(
        'SELECT $1::date > CURRENT_DATE AS is_future', [visitedDate],
      );
      if (dateCheck.rows[0].is_future) {
        await client.query('ROLLBACK');
        return { invalidDate: true };
      }
    }

    const inserted = await client.query(
      `INSERT INTO visits (user_id, park_id, visited_date)
       VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE))
       RETURNING id`,
      [userId, parkId, visitedDate],
    );

    const result = await client.query(
      `SELECT sv.id, sv.park_id, p.name AS park_name, sv.visited_date,
              sv.points_awarded,
              (SELECT (max(awarded.visited_date) FILTER (WHERE awarded.earns_points)
                       + INTERVAL '12 months')::date
               FROM scored_visits awarded
               WHERE awarded.user_id = sv.user_id AND awarded.park_id = sv.park_id)
                AS next_eligible_date
       FROM scored_visits sv
       JOIN parks p ON p.id = sv.park_id
       WHERE sv.id = $1`,
      [inserted.rows[0].id],
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Log one hike or activity against the signed-in user's visit and read its award from the
// migration 002 scoring view. Returns { visitNotFound }, { itemNotFound } or { duplicate }
// for the expected cases. The unique (visit_id, item) constraint catches duplicates.
async function logVisitItem(userId, visitId, itemId, { lookup, insert, scored }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Another user's visit looks the same as a missing one, so ids can't be probed.
    const visit = await client.query('SELECT id FROM visits WHERE id = $1 AND user_id = $2', [visitId, userId]);
    if (!visit.rows[0]) {
      await client.query('ROLLBACK');
      return { visitNotFound: true };
    }
    const item = await client.query(lookup, [itemId]);
    if (!item.rows[0]) {
      await client.query('ROLLBACK');
      return { itemNotFound: true };
    }
    const inserted = await client.query(insert, [visitId, itemId]);
    if (!inserted.rows[0]) {
      await client.query('ROLLBACK');
      return { duplicate: true };
    }
    const result = await client.query(scored, [inserted.rows[0].id]);
    await client.query('COMMIT');
    return result.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Hikes: one per difficulty per visit (docs/api.md, Scoring rules).
function createVisitHike(userId, visitId, difficultyId) {
  return logVisitItem(userId, visitId, difficultyId, {
    lookup: 'SELECT id FROM hike_difficulties WHERE id = $1',
    insert: `INSERT INTO visit_hikes (visit_id, hike_difficulty_id) VALUES ($1, $2)
             ON CONFLICT (visit_id, hike_difficulty_id) DO NOTHING RETURNING id`,
    scored: `SELECT sh.id, sh.visit_id, sh.hike_difficulty_id, d.name, sh.points_awarded
             FROM scored_hikes sh JOIN hike_difficulties d ON d.id = sh.hike_difficulty_id
             WHERE sh.id = $1`,
  });
}

// Activities, including camping: one of each per visit, any activity at any park for Sprint 3.
function createVisitActivity(userId, visitId, activityId) {
  return logVisitItem(userId, visitId, activityId, {
    lookup: 'SELECT id FROM activities WHERE id = $1',
    insert: `INSERT INTO visit_activities (visit_id, activity_id) VALUES ($1, $2)
             ON CONFLICT (visit_id, activity_id) DO NOTHING RETURNING id`,
    scored: `SELECT sa.id, sa.visit_id, sa.activity_id, a.name, sa.points_awarded
             FROM scored_activities sa JOIN activities a ON a.id = sa.activity_id
             WHERE sa.id = $1`,
  });
}

// Return one visit with its hikes, activities and sightings, each scored by its view.
async function getVisitDetails(userId, visitId) {
  const result = await pool.query(
    `SELECT sv.id, sv.park_id, p.name AS park_name, sv.visited_date, sv.points_awarded,
       COALESCE((SELECT json_agg(json_build_object('id', sh.id, 'hike_difficulty_id', sh.hike_difficulty_id,
                   'name', d.name, 'points_awarded', sh.points_awarded) ORDER BY sh.id)
                 FROM scored_hikes sh JOIN hike_difficulties d ON d.id = sh.hike_difficulty_id
                 WHERE sh.visit_id = sv.id), '[]'::json) AS hikes,
       COALESCE((SELECT json_agg(json_build_object('id', sa.id, 'activity_id', sa.activity_id,
                   'name', a.name, 'points_awarded', sa.points_awarded) ORDER BY sa.id)
                 FROM scored_activities sa JOIN activities a ON a.id = sa.activity_id
                 WHERE sa.visit_id = sv.id), '[]'::json) AS activities,
       COALESCE((SELECT json_agg(json_build_object('id', ss.id, 'animal_id', ss.animal_id,
                   'name', an.name, 'points_awarded', ss.points_awarded) ORDER BY ss.id)
                 FROM scored_sightings ss JOIN animals an ON an.id = ss.animal_id
                 WHERE ss.visit_id = sv.id), '[]'::json) AS sightings
     FROM scored_visits sv
     JOIN parks p ON p.id = sv.park_id
     WHERE sv.id = $1 AND sv.user_id = $2`,
    [visitId, userId],
  );
  return result.rows[0] || null;
}

// Return the signed-in user's scored check-ins, optionally filtered by park.
async function getUserVisits(userId, parkId = null) {
  const result = await pool.query(
    `SELECT sv.id, sv.park_id, p.name AS park_name, sv.visited_date,
            sv.points_awarded
     FROM scored_visits sv
     JOIN parks p ON p.id = sv.park_id
     WHERE sv.user_id = $1 AND ($2::int IS NULL OR sv.park_id = $2)
     ORDER BY sv.visited_date DESC, sv.id DESC`,
    [userId, parkId],
  );
  return result.rows;
}

// Calculate visit counts and reward eligibility from the scoring view.
async function getUserParkStatus(userId, parkId) {
  const result = await pool.query(
    `SELECT count(*)::int AS visit_count,
            max(visited_date) AS last_visited_date,
            max(visited_date) FILTER (WHERE earns_points) AS last_awarded_date,
            (max(visited_date) FILTER (WHERE earns_points) + INTERVAL '12 months')::date
              AS next_eligible_date,
            coalesce(current_date >=
              (max(visited_date) FILTER (WHERE earns_points) + INTERVAL '12 months')::date,
              true) AS can_earn_points_now
     FROM scored_visits
     WHERE user_id = $1 AND park_id = $2`,
    [userId, parkId],
  );
  return result.rows[0];
}

// Return aggregate totals and the per-category breakdown from user_scores (migration 002),
// including zeroes for a new account.
async function getUserScore(userId) {
  const result = await pool.query(
    `SELECT total_points, visit_count,
            park_points, hike_points, activity_points, wildlife_points
     FROM user_scores
     WHERE user_id = $1`,
    [userId],
  );
  return result.rows[0] || {
    total_points: 0, visit_count: 0, park_points: 0, hike_points: 0, activity_points: 0, wildlife_points: 0,
  };
}

// Check park existence separately so an unvisited park still gets a status response.
async function parkExists(parkId) {
  const result = await pool.query('SELECT 1 FROM parks WHERE id = $1', [parkId]);
  return result.rowCount > 0;
}

module.exports = {
  createVisit, createVisitHike, createVisitActivity, getVisitDetails,
  getUserVisits, getUserParkStatus, getUserScore, parkExists,
};
