const pool = require('../db');

// Public lists for the Log Activity screen (docs/api.md), lowest points first.
async function listHikeDifficulties() {
  const result = await pool.query(
    'SELECT id, name, base_points, description FROM hike_difficulties ORDER BY base_points, name',
  );
  return result.rows;
}

async function listActivities() {
  const result = await pool.query(
    'SELECT id, name, base_points, description FROM activities ORDER BY base_points, name',
  );
  return result.rows;
}

module.exports = { listHikeDifficulties, listActivities };
