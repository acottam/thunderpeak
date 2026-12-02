# Database reference

Thunderpeak uses PostgreSQL. A new database is created from `api/schema.sql`, followed by migrations 001 and 002 and `api/seed.sql`. For an existing database, apply the numbered migrations as described in the README; do not rerun the non-idempotent reference seed.

## Tables

| Table | Purpose and relationships |
|---|---|
| `users` | Usernames and password hashes. |
| `parks` | Park catalogue, NPS park code, coordinates, image and current point value. |
| `visits` | A user's dated check-in at a park; multiple check-ins are allowed. |
| `hike_difficulties` | Hike difficulty names and point values. |
| `visit_hikes` | Hikes on a visit; one of each difficulty per visit. |
| `activities` | Activity names and point values, including camping. |
| `visit_activities` | Activities on a visit; one of each activity per visit. |
| `animals` | Species, base points and rarity multipliers. |
| `visit_animal_sightings` | Species seen on a visit; one of each species per visit. |
| `parks_activities` | Park/activity availability pairs; not used to restrict activities currently. |

Visits reference users and parks. Hikes, activities and sightings reference a visit and their respective reference table. Deleting a user or park cascades to its visits and visit records. The NPS importer populates parks; the reference seed populates difficulties, activities and animals.

## Scoring views

| View | Purpose |
|---|---|
| `scored_visits` | Park check-ins and their current awards. |
| `scored_hikes` | Hike records and awards. |
| `scored_activities` | Activity records and awards. |
| `scored_sightings` | Wildlife records, eligibility and awards. |
| `user_scores` | Visit count and the park, hike, activity, wildlife and combined totals for every user, including users without visits. |

The views calculate awards rather than storing them. A backdated visit or a correction to a current point value can change past awards and totals. `user_scores` aggregates each category separately to avoid multiplying points when a visit has multiple records.

## Scoring rules

- **Park:** The first check-in by a user at a park scores its current `point_value`; the next award is available 12 months after the last scoring check-in. Visits are ordered by `visited_date`, then visit ID. A park without a point value scores zero.
- **Hikes and activities:** Each difficulty or activity scores once per user, park and visit date, even if logged on multiple check-ins that day. The lowest visit ID wins the same-day tie. Camping is an activity worth 8 points; nights are not recorded.
- **Wildlife:** The first sighting of a species by a user at a park scores `ROUND(base_points * rarity_multiplier)`; the next award is available 12 months after the last scoring sighting. Sightings use their visit date and are ordered by date, then sighting ID.
- A check-in with zero park points can still earn hike, activity and wildlife points. On a leap-day award, PostgreSQL's 12-month date arithmetic makes February 28 the anniversary in a non-leap year.
- The proposed leaderboards rank the combined `user_scores.total_points`, excluding zero scores. Equal totals share a rank, and the next rank skips (for example 1, 2, 2, 4). The park leaderboard uses the same scoring views filtered to one park; see the proposed contract in [api.md](api.md).

The reference values are in `api/seed.sql`, and the park assignment rules are in [park-monument-point-values.md](park-monument-point-values.md). Changes to reference values affect previously calculated scores; park reimports also refresh park point values.
