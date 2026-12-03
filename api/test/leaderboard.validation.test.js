// Input validation and optional sign-in for GET /leaderboard. Ranking, ties, users with no
// points and the signed-in user's rank are covered by the leaderboard tests (Godwin).
jest.mock('../src/db', () => ({ query: jest.fn() }));
jest.mock('../src/queries/leaderboard', () => ({
  getGlobalLeaderboard: jest.fn(),
  getParkLeaderboard: jest.fn(),
  findParkName: jest.fn(),
}));

process.env.JWT_SECRET = 'test-secret-that-is-at-least-thirty-two-characters-long';

const request = require('supertest');
const app = require('../src/app');
const leaderboard = require('../src/queries/leaderboard');
const { signToken } = require('../src/auth/token');

beforeEach(() => {
  jest.clearAllMocks();
  leaderboard.getGlobalLeaderboard.mockResolvedValue({ entries: [], me: null });
  leaderboard.getParkLeaderboard.mockResolvedValue({ entries: [], me: null });
});

test('is public: no token returns 200 and asks for no user row', async () => {
  const res = await request(app).get('/leaderboard');
  expect(res.status).toBe(200);
  expect(res.body).toEqual({ scope: 'global', park_id: null, park_name: null, entries: [], me: null });
  expect(leaderboard.getGlobalLeaderboard).toHaveBeenCalledWith(20, null);
});

test('a valid token passes the user id through for the `me` row', async () => {
  const res = await request(app).get('/leaderboard').set('Authorization', `Bearer ${signToken(7)}`);
  expect(res.status).toBe(200);
  expect(leaderboard.getGlobalLeaderboard).toHaveBeenCalledWith(20, 7);
});

test('a bad token gets 401 instead of being ignored', async () => {
  const res = await request(app).get('/leaderboard').set('Authorization', 'Bearer not-a-token');
  expect(res.status).toBe(401);
  expect(res.body).toEqual({ status: 'error', message: 'Sign in required' });
  expect(leaderboard.getGlobalLeaderboard).not.toHaveBeenCalled();
});

test.each([
  ['?park_id=0', 'park_id must be a positive integer'],
  ['?park_id=abc', 'park_id must be a positive integer'],
  ['?limit=0', 'limit must be an integer from 1 to 100'],
  ['?limit=101', 'limit must be an integer from 1 to 100'],
  ['?limit=2.5', 'limit must be an integer from 1 to 100'],
])('rejects %s', async (query, message) => {
  const res = await request(app).get(`/leaderboard${query}`);
  expect(res.status).toBe(400);
  expect(res.body.message).toBe(message);
});

test('an unknown park returns 404', async () => {
  leaderboard.findParkName.mockResolvedValue(null);
  const res = await request(app).get('/leaderboard?park_id=999');
  expect(res.status).toBe(404);
  expect(res.body.message).toBe('Park not found');
});

test('park scope passes the park and limit through', async () => {
  leaderboard.findParkName.mockResolvedValue('Yellowstone National Park');
  const res = await request(app).get('/leaderboard?park_id=144&limit=5');
  expect(res.status).toBe(200);
  expect(res.body.scope).toBe('park');
  expect(res.body.park_name).toBe('Yellowstone National Park');
  expect(leaderboard.getParkLeaderboard).toHaveBeenCalledWith(144, 5, null);
});

test('database errors return 503', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  leaderboard.getGlobalLeaderboard.mockRejectedValue(new Error('down'));
  const res = await request(app).get('/leaderboard');
  expect(res.status).toBe(503);
  expect(res.body.message).toBe('Leaderboard unavailable');
  console.error.mockRestore();
});
