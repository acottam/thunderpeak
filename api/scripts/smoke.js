const crypto = require('node:crypto');

const baseUrl = process.env.API_URL?.replace(/\/+$/, '');

if (!baseUrl) {
  console.error('Set API_URL to the API base URL, for example https://your-api.example.com.');
  process.exit(1);
}

async function request(path, { method = 'GET', body, token, expectedStatus = 200 } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`${method} ${path} returned non-JSON (${response.status}): ${text.slice(0, 200)}`);
  }

  if (response.status !== expectedStatus) {
    throw new Error(`${method} ${path} expected ${expectedStatus}, got ${response.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function positiveInteger(value, label) {
  const number = Number(value);
  assert(Number.isSafeInteger(number) && number >= 0, `${label} was not a valid point value`);
  return number;
}

async function main() {
  const [parks, hikes, activities, animals] = await Promise.all([
    request('/parks'),
    request('/hike-difficulties'),
    request('/activities'),
    request('/animals'),
  ]);
  assert(Array.isArray(parks) && parks.length > 0, 'No parks are available');
  const park = parks[0];
  const hike = hikes.find((item) => item.name.toLowerCase() === 'hard');
  const activity = activities.find((item) => item.name.toLowerCase() === 'camping');
  const animal = [...animals].sort((a, b) => b.point_value - a.point_value)[0];
  assert(hike, 'The Hard hike difficulty is missing');
  assert(activity, 'The Camping activity is missing');
  assert(animal, 'No animals are available');

  const username = process.env.SMOKE_USERNAME || `smoke_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const password = process.env.SMOKE_PASSWORD || `Tp_${crypto.randomBytes(24).toString('base64url')}!`;
  const registration = await request('/auth/register', {
    method: 'POST',
    body: { username, password },
    expectedStatus: 201,
  });
  assert(registration.token && registration.user?.id, 'Registration did not return a user and token');
  console.log(`Created smoke account ${username} (user ${registration.user.id}).`);
  const { token } = registration;

  const visit = await request('/visits', {
    method: 'POST', token, body: { park_id: park.id }, expectedStatus: 201,
  });
  assert(visit.id, 'Check-in did not return a visit id');
  const hikeResult = await request(`/visits/${visit.id}/hikes`, {
    method: 'POST', token, body: { hike_difficulty_id: hike.id }, expectedStatus: 201,
  });
  const activityResult = await request(`/visits/${visit.id}/activities`, {
    method: 'POST', token, body: { activity_id: activity.id }, expectedStatus: 201,
  });
  const sightingResult = await request(`/visits/${visit.id}/sightings`, {
    method: 'POST', token, body: { animal_id: animal.id }, expectedStatus: 201,
  });

  const [details, score] = await Promise.all([
    request(`/visits/${visit.id}`, { token }),
    request('/me/score', { token }),
  ]);
  const expected = {
    parks: positiveInteger(park.point_value, 'Park catalogue'),
    hikes: positiveInteger(hike.base_points, 'Hike difficulty'),
    activities: positiveInteger(activity.base_points, 'Activity'),
    wildlife: positiveInteger(animal.point_value, 'Animal list'),
  };
  assert(positiveInteger(visit.points_awarded, 'Check-in') === expected.parks,
    `Check-in awarded ${visit.points_awarded}; expected ${expected.parks}`);
  assert(positiveInteger(hikeResult.points_awarded, 'Hike') === expected.hikes,
    `Hike awarded ${hikeResult.points_awarded}; expected ${expected.hikes}`);
  assert(positiveInteger(activityResult.points_awarded, 'Activity') === expected.activities,
    `Activity awarded ${activityResult.points_awarded}; expected ${expected.activities}`);
  assert(positiveInteger(sightingResult.points_awarded, 'Sighting') === expected.wildlife,
    `Sighting awarded ${sightingResult.points_awarded}; expected ${expected.wildlife}`);
  const expectedTotal = Object.values(expected).reduce((sum, points) => sum + points, 0);

  assert(details.id === visit.id, 'Visit detail returned the wrong visit');
  assert(details.total_points === expectedTotal, `Visit total was ${details.total_points}; expected ${expectedTotal}`);
  assert(details.hikes?.length === 1, 'Visit detail did not include the logged hike');
  assert(details.activities?.length === 1, 'Visit detail did not include the logged activity');
  assert(details.sightings?.length === 1, 'Visit detail did not include the logged sighting');
  assert(score.visit_count === 1, `Score reported ${score.visit_count} visits; expected 1`);
  assert(score.total_points === expectedTotal, `Score total was ${score.total_points}; expected ${expectedTotal}`);
  for (const [category, points] of Object.entries(expected)) {
    assert(score.breakdown?.[category] === points,
      `Score ${category} was ${score.breakdown?.[category]}; expected ${points}`);
  }

  console.log(`Smoke test passed for ${baseUrl}`);
  console.log(`Created visit ${visit.id} at ${park.name}.`);
  console.log(`Verified ${score.total_points} points: parks ${expected.parks}, hikes ${expected.hikes}, activities ${expected.activities}, wildlife ${expected.wildlife}.`);
  console.log('The test account and its records remain in the API database.');
}

main().catch((error) => {
  console.error(`Smoke test failed: ${error.message}`);
  process.exitCode = 1;
});
