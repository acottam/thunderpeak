import type { AuthFetch } from '@/auth/AuthContext';
import { apiFetch } from './client';

// Shapes from docs/api.md, "Hikes, Activities and Wildlife".

export type HikeDifficulty = { id: number; name: string; base_points: number; description: string | null };
export type Activity = { id: number; name: string; base_points: number; description: string | null };
export type Animal = {
  id: number;
  name: string;
  base_points: number;
  rarity_multiplier: number;
  point_value: number;
  description: string | null;
};

export type LoggedHike = { id: number; hike_difficulty_id: number; name: string; points_awarded: number };
export type LoggedActivity = { id: number; activity_id: number; name: string; points_awarded: number };
export type LoggedSighting = { id: number; animal_id: number; name: string; points_awarded: number };
export type SightingResult = LoggedSighting & { visit_id: number; next_eligible_date: string | null };

export type VisitDetails = {
  id: number;
  park_id: number;
  park_name: string;
  visited_date: string;
  points_awarded: number; // the park check-in award
  hikes: LoggedHike[];
  activities: LoggedActivity[];
  sightings: LoggedSighting[];
  total_points: number;
};

// Public lists. They never change while the app is open, so keep them after the first load.
const cache = new Map<string, Promise<unknown>>();
function cachedList<T>(path: string): Promise<T[]> {
  let request = cache.get(path) as Promise<T[]> | undefined;
  if (!request) {
    request = apiFetch<T[]>(path);
    request.catch(() => cache.delete(path)); // allow a retry after a failure
    cache.set(path, request);
  }
  return request;
}

export const fetchHikeDifficulties = () => cachedList<HikeDifficulty>('/hike-difficulties');
export const fetchActivities = () => cachedList<Activity>('/activities');
export const fetchAnimals = () => cachedList<Animal>('/animals');

export function fetchVisit(authFetch: AuthFetch, visitId: number): Promise<VisitDetails> {
  return authFetch<VisitDetails>(`/visits/${visitId}`);
}

export function logHike(authFetch: AuthFetch, visitId: number, hikeDifficultyId: number): Promise<LoggedHike> {
  return authFetch<LoggedHike>(`/visits/${visitId}/hikes`, {
    method: 'POST',
    body: { hike_difficulty_id: hikeDifficultyId },
  });
}

export function logActivity(authFetch: AuthFetch, visitId: number, activityId: number): Promise<LoggedActivity> {
  return authFetch<LoggedActivity>(`/visits/${visitId}/activities`, {
    method: 'POST',
    body: { activity_id: activityId },
  });
}

export function logSighting(authFetch: AuthFetch, visitId: number, animalId: number): Promise<SightingResult> {
  return authFetch<SightingResult>(`/visits/${visitId}/sightings`, { method: 'POST', body: { animal_id: animalId } });
}
