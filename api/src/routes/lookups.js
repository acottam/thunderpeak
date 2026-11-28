const express = require('express');
const { listHikeDifficulties, listActivities } = require('../queries/lookups');

// Public lists the Log Activity screen needs to show options and their ids.
function listHandler(load, label) {
  return async (req, res) => {
    try {
      const rows = await load();
      return res.json(rows.map((row) => ({ ...row, base_points: Number(row.base_points) })));
    } catch (error) {
      console.error(`Failed to fetch ${label}:`, error.code || error.message);
      return res.status(503).json({ status: 'error', message: `${label} unavailable` });
    }
  };
}

const listHikeDifficultiesHandler = listHandler(listHikeDifficulties, 'Hike difficulties');
const listActivitiesHandler = listHandler(listActivities, 'Activities');

const hikeDifficultiesRouter = express.Router();
hikeDifficultiesRouter.get('/', listHikeDifficultiesHandler);

const activitiesRouter = express.Router();
activitiesRouter.get('/', listActivitiesHandler);

module.exports = {
  hikeDifficultiesRouter,
  activitiesRouter,
  handlers: { listHikeDifficultiesHandler, listActivitiesHandler },
};
