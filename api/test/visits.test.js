jest.mock('../src/queries/visits', () => ({
  createVisit: jest.fn(),
  createVisitHike: jest.fn(),
  createVisitActivity: jest.fn(),
  getVisitDetails: jest.fn(),
  getUserVisits: jest.fn(),
  getUserParkStatus: jest.fn(),
  getUserScore: jest.fn(),
  parkExists: jest.fn(),
}));
jest.mock('../src/queries/users', () => ({ findUserById: jest.fn() }));

const visitQueries = require('../src/queries/visits');
const { requireAuth } = require('../src/middleware/auth');
const visitsRouter = require('../src/routes/visits');
const meRouter = require('../src/routes/me');
const {
  createVisitHandler, createVisitHikeHandler, createVisitActivityHandler, getVisitHandler,
} = visitsRouter.handlers;
const { listUserVisits, getUserPark, getUserScoreHandler } = meRouter.handlers;

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

describe('visit routes', () => {
  beforeEach(() => jest.clearAllMocks());

  test('protects each visit endpoint with requireAuth', () => {
    const endpoints = [
      [visitsRouter, 'post', '/'],
      [visitsRouter, 'post', '/:id/hikes'],
      [visitsRouter, 'post', '/:id/activities'],
      [visitsRouter, 'get', '/:id'],
      [meRouter, 'get', '/visits'],
      [meRouter, 'get', '/parks/:park_id'],
      [meRouter, 'get', '/score'],
    ];

    for (const [router, method, path] of endpoints) {
      const route = router.stack.find((layer) => layer.route?.path === path)?.route;
      expect(route).toBeDefined();
      expect(route.methods[method]).toBe(true);
      expect(route.stack[0].handle).toBe(requireAuth);
    }
  });

  test('POST /visits returns the park name, award and next eligible date', async () => {
    visitQueries.createVisit.mockResolvedValue({
      id: 12,
      park_id: 3,
      park_name: 'Zion National Park',
      visited_date: '2026-11-21',
      points_awarded: '50',
      next_eligible_date: '2027-11-21',
    });
    const res = createResponse();

    await createVisitHandler({ userId: 8, body: { park_id: 3 } }, res);

    expect(res.statusCode).toBe(201);
    expect(res.body).toEqual({
      id: 12,
      park_id: 3,
      park_name: 'Zion National Park',
      visited_date: '2026-11-21',
      points_awarded: 50,
      next_eligible_date: '2027-11-21',
    });
    expect(visitQueries.createVisit).toHaveBeenCalledWith(8, 3, null);
  });

  test.each([
    [{ park_id: 0 }, 'park_id must be a positive integer'],
    [{ park_id: 3, visited_date: '2025-02-30' }, 'visited_date must be a date in the form YYYY-MM-DD and not in the future'],
    [{ park_id: 3, visited_date: 'not-a-date' }, 'visited_date must be a date in the form YYYY-MM-DD and not in the future'],
  ])('POST /visits rejects invalid input %j', async (body, message) => {
    const res = createResponse();

    await createVisitHandler({ userId: 8, body }, res);

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(message);
    expect(visitQueries.createVisit).not.toHaveBeenCalled();
  });

  test('POST /visits returns 404 for an unknown park', async () => {
    visitQueries.createVisit.mockResolvedValue({ notFound: true });
    const res = createResponse();

    await createVisitHandler({ userId: 8, body: { park_id: 99 } }, res);

    expect(res.statusCode).toBe(404);
  });

  test('POST /visits/:id/hikes returns the hike with its name and award', async () => {
    visitQueries.createVisitHike.mockResolvedValue({
      id: 31, visit_id: 12, hike_difficulty_id: 3, name: 'Hard', points_awarded: '20',
    });
    const res = createResponse();
    await createVisitHikeHandler({ userId: 8, params: { id: '12' }, body: { hike_difficulty_id: 3 } }, res);
    expect(res.statusCode).toBe(201);
    expect(res.body).toEqual({ id: 31, visit_id: 12, hike_difficulty_id: 3, name: 'Hard', points_awarded: 20 });
    expect(visitQueries.createVisitHike).toHaveBeenCalledWith(8, 12, 3);
  });

  test.each([
    [{ id: 'bad', body: { hike_difficulty_id: 2 } }, 'Visit id must be a positive integer'],
    [{ id: '12', body: { hike_difficulty_id: 0 } }, 'hike_difficulty_id must be a positive integer'],
    [{ id: '12', body: {} }, 'hike_difficulty_id must be a positive integer'],
  ])('POST /visits/:id/hikes validates input %j', async (input, message) => {
    const res = createResponse();
    await createVisitHikeHandler({ userId: 8, params: { id: input.id }, body: input.body }, res);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(message);
    expect(visitQueries.createVisitHike).not.toHaveBeenCalled();
  });

  test.each([
    [{ visitNotFound: true }, 404, 'Visit not found'],
    [{ itemNotFound: true }, 404, 'Hike difficulty not found'],
    [{ duplicate: true }, 409, 'That hike difficulty is already logged for this visit'],
  ])('POST /visits/:id/hikes maps %j to %i', async (result, status, message) => {
    visitQueries.createVisitHike.mockResolvedValue(result);
    const res = createResponse();
    await createVisitHikeHandler({ userId: 8, params: { id: '12' }, body: { hike_difficulty_id: 3 } }, res);
    expect(res.statusCode).toBe(status);
    expect(res.body).toEqual({ status: 'error', message });
  });

  test('POST /visits/:id/activities returns the activity with its name and award', async () => {
    visitQueries.createVisitActivity.mockResolvedValue({
      id: 9, visit_id: 12, activity_id: 2, name: 'Camping', points_awarded: '8',
    });
    const res = createResponse();
    await createVisitActivityHandler({ userId: 8, params: { id: '12' }, body: { activity_id: 2 } }, res);
    expect(res.statusCode).toBe(201);
    expect(res.body).toEqual({ id: 9, visit_id: 12, activity_id: 2, name: 'Camping', points_awarded: 8 });
    expect(visitQueries.createVisitActivity).toHaveBeenCalledWith(8, 12, 2);
  });

  test.each([
    [{ id: 'bad', body: { activity_id: 2 } }, 'Visit id must be a positive integer'],
    [{ id: '12', body: { activity_id: 0 } }, 'activity_id must be a positive integer'],
  ])('POST /visits/:id/activities validates input %j', async (input, message) => {
    const res = createResponse();
    await createVisitActivityHandler({ userId: 8, params: { id: input.id }, body: input.body }, res);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(message);
    expect(visitQueries.createVisitActivity).not.toHaveBeenCalled();
  });

  test.each([
    [{ visitNotFound: true }, 404, 'Visit not found'],
    [{ itemNotFound: true }, 404, 'Activity not found'],
    [{ duplicate: true }, 409, 'That activity is already logged for this visit'],
  ])('POST /visits/:id/activities maps %j to %i', async (result, status, message) => {
    visitQueries.createVisitActivity.mockResolvedValue(result);
    const res = createResponse();
    await createVisitActivityHandler({ userId: 8, params: { id: '12' }, body: { activity_id: 2 } }, res);
    expect(res.statusCode).toBe(status);
    expect(res.body).toEqual({ status: 'error', message });
  });

  test('POST /visits/:id/hikes and /activities return 503 on database errors', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    visitQueries.createVisitHike.mockRejectedValue(new Error('down'));
    visitQueries.createVisitActivity.mockRejectedValue(new Error('down'));
    const hikeRes = createResponse();
    const activityRes = createResponse();
    await createVisitHikeHandler({ userId: 8, params: { id: '12' }, body: { hike_difficulty_id: 3 } }, hikeRes);
    await createVisitActivityHandler({ userId: 8, params: { id: '12' }, body: { activity_id: 2 } }, activityRes);
    expect(hikeRes.body).toEqual({ status: 'error', message: 'Hike unavailable' });
    expect(activityRes.body).toEqual({ status: 'error', message: 'Activity unavailable' });
    console.error.mockRestore();
  });

  test('GET /visits/:id returns separate scored lists and the total', async () => {
    visitQueries.getVisitDetails.mockResolvedValue({
      id: 12,
      park_id: 1,
      park_name: 'Yellowstone National Park',
      visited_date: '2026-11-21',
      points_awarded: '50',
      hikes: [{ id: 31, hike_difficulty_id: 3, name: 'Hard', points_awarded: 20 }],
      activities: [{ id: 9, activity_id: 2, name: 'Camping', points_awarded: 8 }],
      sightings: [
        { id: 44, animal_id: 2, name: 'Grizzly Bear', points_awarded: 35 },
        { id: 45, animal_id: 6, name: 'Moose', points_awarded: 0 },
      ],
    });
    const res = createResponse();
    await getVisitHandler({ userId: 8, params: { id: '12' } }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      id: 12,
      park_id: 1,
      park_name: 'Yellowstone National Park',
      visited_date: '2026-11-21',
      points_awarded: 50,
      hikes: [{ id: 31, hike_difficulty_id: 3, name: 'Hard', points_awarded: 20 }],
      activities: [{ id: 9, activity_id: 2, name: 'Camping', points_awarded: 8 }],
      sightings: [
        { id: 44, animal_id: 2, name: 'Grizzly Bear', points_awarded: 35 },
        { id: 45, animal_id: 6, name: 'Moose', points_awarded: 0 },
      ],
      total_points: 113,
    });
    expect(visitQueries.getVisitDetails).toHaveBeenCalledWith(8, 12);
  });

  test('GET /visits/:id validates the ID and hides visits belonging to another user', async () => {
    const invalidRes = createResponse();
    await getVisitHandler({ userId: 8, params: { id: 'bad' } }, invalidRes);
    expect(invalidRes.statusCode).toBe(400);
    expect(invalidRes.body.message).toBe('Visit id must be a positive integer');
    expect(visitQueries.getVisitDetails).not.toHaveBeenCalled();

    visitQueries.getVisitDetails.mockResolvedValue(null);
    const missingRes = createResponse();
    await getVisitHandler({ userId: 8, params: { id: '12' } }, missingRes);
    expect(missingRes.statusCode).toBe(404);
    expect(missingRes.body.message).toBe('Visit not found');
  });

  test('GET /visits/:id returns 503 when visit details cannot be fetched', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    visitQueries.getVisitDetails.mockRejectedValue(new Error('database unavailable'));
    const res = createResponse();

    await getVisitHandler({ userId: 8, params: { id: '12' } }, res);

    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({ status: 'error', message: 'Visit unavailable' });
    expect(visitQueries.getVisitDetails).toHaveBeenCalledWith(8, 12);
  });

  test('GET /visits/:id returns 503 when a scored value is outside the safe integer range', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    visitQueries.getVisitDetails.mockResolvedValue({
      id: 12,
      park_id: 1,
      park_name: 'Yellowstone National Park',
      visited_date: '2026-11-21',
      points_awarded: String(Number.MAX_SAFE_INTEGER + 1),
      hikes: [],
      activities: [],
      sightings: [],
    });
    const res = createResponse();

    await getVisitHandler({ userId: 8, params: { id: '12' } }, res);

    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({ status: 'error', message: 'Visit unavailable' });
  });

  test('GET /me/visits filters by park and converts awarded points to a number', async () => {
    visitQueries.getUserVisits.mockResolvedValue([{
      id: 12,
      park_id: 3,
      park_name: 'Zion National Park',
      visited_date: '2026-11-21',
      points_awarded: '50',
    }]);
    const res = createResponse();

    await listUserVisits({ userId: 8, query: { park_id: '3' } }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body[0].points_awarded).toBe(50);
    expect(visitQueries.getUserVisits).toHaveBeenCalledWith(8, 3);
  });

  test('GET /me/visits rejects an invalid park filter', async () => {
    const res = createResponse();

    await listUserVisits({ userId: 8, query: { park_id: 'bad' } }, res);

    expect(res.statusCode).toBe(400);
    expect(visitQueries.getUserVisits).not.toHaveBeenCalled();
  });

  test('GET /me/parks/:park_id returns visit dates and eligibility', async () => {
    visitQueries.parkExists.mockResolvedValue(true);
    visitQueries.getUserParkStatus.mockResolvedValue({
      visit_count: '2',
      last_visited_date: '2026-11-21',
      last_awarded_date: '2026-03-02',
      next_eligible_date: '2027-03-02',
      can_earn_points_now: false,
    });
    const res = createResponse();

    await getUserPark({ userId: 8, params: { park_id: '3' } }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      park_id: 3,
      visit_count: 2,
      last_visited_date: '2026-11-21',
      last_awarded_date: '2026-03-02',
      next_eligible_date: '2027-03-02',
      can_earn_points_now: false,
    });
    expect(visitQueries.getUserParkStatus).toHaveBeenCalledWith(8, 3);
  });

  test('GET /me/parks/:park_id returns 404 for a missing park', async () => {
    visitQueries.parkExists.mockResolvedValue(false);
    const res = createResponse();

    await getUserPark({ userId: 8, params: { park_id: '404' } }, res);

    expect(res.statusCode).toBe(404);
    expect(visitQueries.getUserParkStatus).not.toHaveBeenCalled();
  });

  test('GET /me/score converts view totals to JSON numbers', async () => {
    visitQueries.getUserScore.mockResolvedValue({
      total_points: '113', visit_count: '1', park_points: '50', hike_points: '20', activity_points: '8', wildlife_points: '35',
    });
    const res = createResponse();

    await getUserScoreHandler({ userId: 8 }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      total_points: 113,
      visit_count: 1,
      breakdown: { parks: 50, hikes: 20, activities: 8, wildlife: 35 },
    });
    expect(visitQueries.getUserScore).toHaveBeenCalledWith(8);
  });
});
