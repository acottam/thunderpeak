jest.mock('../src/queries/lookups', () => ({
  listHikeDifficulties: jest.fn(),
  listActivities: jest.fn(),
}));

const lookups = require('../src/queries/lookups');
const { requireAuth } = require('../src/middleware/auth');
const { hikeDifficultiesRouter, activitiesRouter, handlers } = require('../src/routes/lookups');

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(statusCode) { this.statusCode = statusCode; return this; },
    json(body) { this.body = body; return this; },
  };
}

beforeEach(() => jest.clearAllMocks());

test('both lists are public GET routes', () => {
  for (const router of [hikeDifficultiesRouter, activitiesRouter]) {
    const route = router.stack.find((layer) => layer.route?.path === '/')?.route;
    expect(route.methods.get).toBe(true);
    expect(route.stack.map((layer) => layer.handle)).not.toContain(requireAuth);
  }
});

test('GET /hike-difficulties returns ids, names and points', async () => {
  lookups.listHikeDifficulties.mockResolvedValue([{ id: 3, name: 'Hard', base_points: 20, description: 'Challenging' }]);
  const res = createResponse();
  await handlers.listHikeDifficultiesHandler({}, res);
  expect(res.body).toEqual([{ id: 3, name: 'Hard', base_points: 20, description: 'Challenging' }]);
});

test('GET /activities returns ids, names and points', async () => {
  lookups.listActivities.mockResolvedValue([{ id: 2, name: 'Camping', base_points: 8, description: 'Overnight' }]);
  const res = createResponse();
  await handlers.listActivitiesHandler({}, res);
  expect(res.body).toEqual([{ id: 2, name: 'Camping', base_points: 8, description: 'Overnight' }]);
});

test('database errors return 503', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  lookups.listHikeDifficulties.mockRejectedValue(new Error('down'));
  lookups.listActivities.mockRejectedValue(new Error('down'));
  const hikes = createResponse();
  const activities = createResponse();
  await handlers.listHikeDifficultiesHandler({}, hikes);
  await handlers.listActivitiesHandler({}, activities);
  expect(hikes.statusCode).toBe(503);
  expect(hikes.body.message).toBe('Hike difficulties unavailable');
  expect(activities.body.message).toBe('Activities unavailable');
  console.error.mockRestore();
});
