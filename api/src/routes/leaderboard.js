const express = require('express');
const { optionalAuth } = require('../middleware/auth');
const { getGlobalLeaderboard, getParkLeaderboard, findParkName } = require('../queries/leaderboard');

const router = express.Router();
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function error(res, status, message) {
  return res.status(status).json({ status: 'error', message });
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

// PostgreSQL returns some counts as strings, so send every number as a JSON number.
function toEntry(row) {
  return {
    rank: row.rank === null ? null : Number(row.rank),
    username: row.username,
    total_points: Number(row.total_points),
    visit_count: Number(row.visit_count),
  };
}

// GET /leaderboard and GET /leaderboard?park_id=1 (docs/api.md, Leaderboard). Public, with the
// signed-in user's own row in `me` when a token is sent.
async function getLeaderboardHandler(req, res) {
  let parkId = null;
  if (req.query.park_id !== undefined) {
    parkId = positiveInteger(req.query.park_id);
    if (!parkId) return error(res, 400, 'park_id must be a positive integer');
  }

  let limit = DEFAULT_LIMIT;
  if (req.query.limit !== undefined) {
    limit = positiveInteger(req.query.limit);
    if (!limit || limit > MAX_LIMIT) return error(res, 400, 'limit must be an integer from 1 to 100');
  }

  try {
    let parkName = null;
    if (parkId) {
      parkName = await findParkName(parkId);
      if (!parkName) return error(res, 404, 'Park not found');
    }

    const { entries, me } = parkId
      ? await getParkLeaderboard(parkId, limit, req.userId)
      : await getGlobalLeaderboard(limit, req.userId);

    return res.json({
      scope: parkId ? 'park' : 'global',
      park_id: parkId,
      park_name: parkName,
      entries: entries.map(toEntry),
      me: me ? toEntry(me) : null,
    });
  } catch (err) {
    console.error('Failed to fetch leaderboard:', err.code || err.message);
    return error(res, 503, 'Leaderboard unavailable');
  }
}

router.get('/', optionalAuth, getLeaderboardHandler);

module.exports = router;
module.exports.handlers = { getLeaderboardHandler };
