import type { AuthFetch } from '@/auth/AuthContext';
import { apiFetch } from './client';

// Shapes from docs/api.md, "Leaderboard".

export type LeaderboardEntry = {
  rank: number | null; // null only for `me` with 0 points
  username: string;
  total_points: number;
  visit_count: number;
};

export type Leaderboard = {
  scope: 'global' | 'park';
  park_id: number | null;
  park_name: string | null;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null; // null when signed out
};

// Public. Signed in, send the token too so the response includes `me`.
export function fetchLeaderboard(authFetch: AuthFetch | null, parkId?: number): Promise<Leaderboard> {
  const path = parkId ? `/leaderboard?park_id=${parkId}` : '/leaderboard';
  return authFetch ? authFetch<Leaderboard>(path) : apiFetch<Leaderboard>(path);
}
