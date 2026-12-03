jest.mock('../src/db', () => ({ query: jest.fn() }));

const pool = require('../src/db');
const { getGlobalLeaderboard } = require('../src/queries/leaderboard');

const rankedEntries = [
  { rank: 1, username: 'ada', total_points: 245, visit_count: 4 },
  { rank: 2, username: 'grace', total_points: 113, visit_count: 1 },
  { rank: 2, username: 'linus', total_points: 113, visit_count: 2 },
  { rank: 4, username: 'alan', total_points: 50, visit_count: 1 },
];

beforeEach(() => jest.clearAllMocks());

describe('global leaderboard ranking', () => {
  test('returns point order, shared tie ranks, and skips the next rank after ties', async () => {
    pool.query.mockResolvedValueOnce({ rows: rankedEntries });

    const result = await getGlobalLeaderboard(20, null);

    expect(result).toEqual({ entries: rankedEntries, me: null });
    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toMatch(/RANK\(\)\s+OVER\s+\(ORDER BY total_points DESC\)::int AS rank/);
    expect(sql).toMatch(/WHERE total_points > 0/);
    expect(sql).toMatch(/ORDER BY rank, username/);
    expect(params).toEqual([20]);
  });

  test('returns the signed-in user rank even when they are tied and outside the top entries', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: rankedEntries.slice(0, 2) })
      .mockResolvedValueOnce({ rows: [{ ...rankedEntries[2] }] });

    const result = await getGlobalLeaderboard(2, 42);

    expect(result.entries).toEqual(rankedEntries.slice(0, 2));
    expect(result.me).toEqual({ rank: 2, username: 'linus', total_points: 113, visit_count: 2 });
    expect(pool.query).toHaveBeenCalledTimes(2);
    const [ownRowSql, ownRowParams] = pool.query.mock.calls[1];
    expect(ownRowSql).toMatch(/WHERE user_id = \$1/);
    expect(ownRowParams).toEqual([42]);
  });

  test('omits users with zero points from entries and returns a null rank for the signed-in user', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: rankedEntries })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ username: 'new_hiker', visit_count: 1 }] });

    const result = await getGlobalLeaderboard(20, 55);

    expect(result.entries).toEqual(rankedEntries);
    expect(result.entries.some((entry) => entry.username === 'new_hiker')).toBe(false);
    expect(result.me).toEqual({ rank: null, username: 'new_hiker', total_points: 0, visit_count: 1 });
    expect(pool.query.mock.calls[1][0]).toMatch(/WHERE total_points > 0/);
    expect(pool.query.mock.calls[2][0]).toMatch(/SELECT u\.username/);
    expect(pool.query.mock.calls[2][1]).toEqual([55]);
  });
});
