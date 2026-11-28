const express = require('express');
const { requireAuth } = require('../middleware/auth');
const {
  createVisit, createVisitHike, createVisitActivity, getVisitDetails,
} = require('../queries/visits');
const { createSighting } = require('../queries/wildlife');

const router = express.Router();
const INVALID_VISIT_DATE = 'visited_date must be a date in the form YYYY-MM-DD and not in the future';

function error(res, status, message) {
  return res.status(status).json({ status: 'error', message });
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function toJsonInteger(value) {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error('Scored visit value is outside the safe integer range');
  return number;
}

// Record a check-in and let scored_visits determine whether it earns points.
async function createVisitHandler(req, res) {
  const parkId = positiveInteger(req.body?.park_id);
  if (!parkId) return error(res, 400, 'park_id must be a positive integer');

  const visitedDate = req.body?.visited_date;
  if (visitedDate !== undefined && !validDate(visitedDate)) {
    return error(res, 400, INVALID_VISIT_DATE);
  }

  try {
    const visit = await createVisit(req.userId, parkId, visitedDate || null);
    if (visit.notFound) return error(res, 404, 'Park not found');
    if (visit.invalidDate) return error(res, 400, INVALID_VISIT_DATE);

    return res.status(201).json({
      ...visit,
      points_awarded: toJsonInteger(visit.points_awarded),
    });
  } catch (err) {
    console.error('Failed to create visit:', err.code || err.message);
    return error(res, 503, 'Visit unavailable');
  }
}

// Log a wildlife sighting on one of the signed-in user's visits (docs/api.md, Logging against a visit).
async function createSightingHandler(req, res) {
  const visitId = positiveInteger(req.params.id);
  if (!visitId) return error(res, 400, 'Visit id must be a positive integer');

  const animalId = positiveInteger(req.body?.animal_id);
  if (!animalId) return error(res, 400, 'animal_id must be a positive integer');

  try {
    const sighting = await createSighting(req.userId, visitId, animalId);
    if (sighting.visitNotFound) return error(res, 404, 'Visit not found');
    if (sighting.animalNotFound) return error(res, 404, 'Animal not found');
    if (sighting.duplicate) return error(res, 409, 'That animal is already logged for this visit');

    return res.status(201).json({
      ...sighting,
      points_awarded: toJsonInteger(sighting.points_awarded),
    });
  } catch (err) {
    console.error('Failed to log sighting:', err.code || err.message);
    return error(res, 503, 'Sightings unavailable');
  }
}

// Shared handler for hikes and activities logged against a visit (docs/api.md, Logging against a visit).
function logItemHandler({ field, record, label, unavailable }) {
  return async (req, res) => {
    const visitId = positiveInteger(req.params.id);
    if (!visitId) return error(res, 400, 'Visit id must be a positive integer');

    const itemId = positiveInteger(req.body?.[field]);
    if (!itemId) return error(res, 400, `${field} must be a positive integer`);

    try {
      const item = await record(req.userId, visitId, itemId);
      if (item.visitNotFound) return error(res, 404, 'Visit not found');
      if (item.itemNotFound) return error(res, 404, `${label} not found`);
      if (item.duplicate) return error(res, 409, `That ${label.toLowerCase()} is already logged for this visit`);

      return res.status(201).json({ ...item, points_awarded: toJsonInteger(item.points_awarded) });
    } catch (err) {
      console.error(`Failed to log ${label.toLowerCase()}:`, err.code || err.message);
      return error(res, 503, unavailable);
    }
  };
}

const createVisitHikeHandler = logItemHandler({
  field: 'hike_difficulty_id', record: createVisitHike, label: 'Hike difficulty', unavailable: 'Hike unavailable',
});
const createVisitActivityHandler = logItemHandler({
  field: 'activity_id', record: createVisitActivity, label: 'Activity', unavailable: 'Activity unavailable',
});

// One of the signed-in user's visits with everything logged against it, scored by the
// migration 002 views. Another user's visit returns 404, like a missing one.
async function getVisitHandler(req, res) {
  const visitId = positiveInteger(req.params.id);
  if (!visitId) return error(res, 400, 'Visit id must be a positive integer');

  try {
    const visit = await getVisitDetails(req.userId, visitId);
    if (!visit) return error(res, 404, 'Visit not found');

    const items = (list) => list.map((item) => ({ ...item, points_awarded: toJsonInteger(item.points_awarded) }));
    const hikes = items(visit.hikes);
    const activities = items(visit.activities);
    const sightings = items(visit.sightings);
    const pointsAwarded = toJsonInteger(visit.points_awarded);
    const sum = (list) => list.reduce((total, item) => total + item.points_awarded, 0);

    return res.json({
      id: visit.id,
      park_id: visit.park_id,
      park_name: visit.park_name,
      visited_date: visit.visited_date,
      points_awarded: pointsAwarded,
      hikes,
      activities,
      sightings,
      total_points: pointsAwarded + sum(hikes) + sum(activities) + sum(sightings),
    });
  } catch (err) {
    console.error('Failed to fetch visit:', err.code || err.message);
    return error(res, 503, 'Visit unavailable');
  }
}

router.post('/', requireAuth, createVisitHandler);
router.get('/:id', requireAuth, getVisitHandler);
router.post('/:id/hikes', requireAuth, createVisitHikeHandler);
router.post('/:id/activities', requireAuth, createVisitActivityHandler);
router.post('/:id/sightings', requireAuth, createSightingHandler);

module.exports = router;
module.exports.handlers = {
  createVisitHandler, createVisitHikeHandler, createVisitActivityHandler, getVisitHandler, createSightingHandler,
};
