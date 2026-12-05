# Thunderpeak

**Explore the Parks. Score the Wild. Summit the Ranks.**

Thunderpeak is a gamified app for U.S. National Parks and Monuments. You check in at parks, log hikes, camping and other activities, record wildlife sightings, and earn points for each. Your score, visit history and rank on a leaderboard show how far you've explored. It runs on iPhone and Android with Expo, and in a web browser.

## Favorite Quotes

> "Work Hard... Be Nice." — Adam Cottam

> "The more you sweat in training, the less you bleed in combat." - Godwin Bassey

> "Without hard work, nothing grows but weeds" -Arlin Jones

> "The mountains are calling, and I must go." — Aruzhan Abilmazhin

## Try It

| What | Where |
|---|---|
| Web app | https://thunderpeak-web.onrender.com |
| API | https://thunderpeak-api.onrender.com (`/health` and `/health/db` show its status) |
| Phone | Run the app with Expo Go (see [Run the mobile app](#4-run-the-mobile-app)) |

The app runs on Render's free plan, so the first request after a quiet period can take about a minute while the server wakes up. Sign up for your own account in the app. Grader login details are in the project submission worksheet, not in this repository.

## Features

| Requirement | Type | Status | What you can do |
|---|---|---|---|
| Park Catalog | Core | Complete | Browse 149 National Parks and Monuments from the National Park Service API, each with its point value. Search by name or state, and filter parks and monuments. |
| Park Check-In | Core | Complete | Check in at a park to earn its points (15 to 75). A repeat check-in within 12 months is saved but scores 0. |
| Activity Logging | Core | Complete | Log hikes by difficulty (Easy 5, Moderate 10, Hard 20) and activities such as camping (8), fishing (6) or photography (3) on a visit |
| Wildlife Sighting Log | Core | Complete | Search 19 animals and log a sighting. Points come from rarity (for example Grizzly Bear 35, Bald Eagle 20), once per species per park every 12 months. |
| Score & History | Core | Complete | See your total with a breakdown by parks, hikes, activities and wildlife, and open any visit to see everything logged on it |
| Leaderboards | Enhancement | Complete (global and by park) | Compare totals with everyone, or for one park. Ties share a rank, and your own row is highlighted. A friends leaderboard isn't built. |
| Badges & Rank Tiers | Enhancement | Not started | |
| GPS + Photo Verification | Enhancement | Not started | |
| Offline Capture & Sync | Enhancement | Not started | |

Accounts use a username and password. Passwords are hashed with scrypt, and the app keeps a signed 7-day token. Full scoring rules are in [docs/park-monument-point-values.md](docs/park-monument-point-values.md) and [docs/database.md](docs/database.md).

## How It Works

```
 React Native app (Expo)       Node.js + Express API          PostgreSQL
 iPhone, Android and web  -->  REST, JSON, signed tokens  -->  tables + scoring views
                                         |
                                         v
                             National Park Service API (park data import)
```

| Layer | Technology | Notes |
|---|---|---|
| App | React Native with Expo and Expo Router, TypeScript | One codebase for iPhone, Android and the web version |
| API | Node.js, Express 5 | Validates input, checks the signed-in user and reads scores from the database |
| Database | PostgreSQL 17 | Scoring lives in SQL views (`scored_visits`, `scored_hikes`, `scored_activities`, `scored_sightings` and `user_scores`), so points can't be faked by the app |
| Hosting | Render | API (web service), web app (static site) and database. Every merge to `main` deploys. |
| Quality | Jest, Node test runner, ESLint, GitHub Actions | Lint, tests and type-check on every pull request. `main` requires a pull request, an approval and passing checks. |

## Team

| Member | Main contributions |
|---|---|
| Adam Robert Cottam (lead) | Project setup, login and tokens, rate limiting, leaderboard API, CI, Render hosting and the web version |
| Arlin Parker Jones | Database design, scoring views and migrations, database tests and docs, demo data |
| Godwin Obi Bassey | NPS park import, visit, hike and activity endpoints, API tests and the live smoke test |
| Aruzhan Abilmazhin | Wireframes and every app screen: catalog, park, login, check-in, Log Activity, Wildlife, visit, My Score and Leaderboard |

## Project Structure

| Folder | What it is |
|---|---|
| `mobile/` | React Native app. Screens are in `src/app/` (Expo Router), API calls in `src/api/`, shared parts in `src/components/`. |
| `api/` | Express API. Routes in `src/routes/`, SQL in `src/queries/`, login in `src/auth/` and `src/middleware/`. |
| `api/migrations/` | Scoring migrations 001 (parks and visits) and 002 (hikes, activities and wildlife) |
| `api/test/`, `api/__tests__/`, `api/tests/` | Jest tests, and database tests in `tests/` |
| `docs/` | API reference, database and scoring reference, point values, login design and wireframes |
| `docker-compose.yml` | Local PostgreSQL for development |
| `.github/workflows/ci.yml` | Lint, test and type-check on every pull request |

## Getting Started

### Prerequisites

| Tool | Needed for | Install |
|---|---|---|
| Node.js 22.13 or newer (24 recommended) | Everyone | https://nodejs.org (or `nvm use`, this repo has an `.nvmrc`) |
| git | Everyone | https://git-scm.com/downloads |
| Expo Go app (iOS or Android) | Running the mobile app on a phone | Search "Expo Go" in the App Store or Google Play |
| A PostgreSQL database | Anyone working on the API or database | Option A: Docker Desktop, or Option B: PostgreSQL (see step 2) |

Check your versions:

```bash
node -v    # should print v22.13.0 or higher
git --version
```

You do not need Xcode or Android Studio. If you only work on mobile screens with sample data, you do not need a database or Docker at all.

### 1. Clone and install

```bash
git clone https://github.com/acottam/thunderpeak.git
cd thunderpeak
cd api && npm install && cd ..
cd mobile && npm install && cd ..
```

### 2. Start a local database

Pick one option.

**Option A: Docker (easiest)**

Install Docker Desktop from https://www.docker.com/products/docker-desktop, open it, wait until it says it is running, then:

```bash
docker compose up -d
```

If port 5432 is already in use on your machine, see Troubleshooting below for how to use a different port.

On Windows, Docker Desktop needs WSL 2 and virtualization enabled in BIOS.

**Option B: Install PostgreSQL directly (no Docker)**

Install PostgreSQL 17 from https://www.postgresql.org/download, then create the user and a UTF-8 database the API expects:

```bash
psql -U postgres
```

```sql
CREATE USER thunderpeak WITH PASSWORD 'thunderpeak';
CREATE DATABASE thunderpeak OWNER thunderpeak ENCODING 'UTF8' TEMPLATE template0;
```

If your database uses different credentials, change `DATABASE_URL` in `api/.env` to match.

### 3. Configure, load the database and run the API

```bash
cd api
cp .env.example .env     # never commit .env
# Set JWT_SECRET in api/.env before using login (see "Login secret" below)
npm run migrate          # creates the tables and loads the reference data
npm run dev
```

`npm test` runs the API tests (no database needed).

A new database is empty, so `npm run migrate` is required once. It creates 10 tables and seeds hike difficulties, animals and activities.
Running it a second time on the same database fails on the seed step. To start over locally, run `docker compose down -v` and then `docker compose up -d` and `npm run migrate` again.

Check it works: open http://localhost:3000/health (API) and http://localhost:3000/health/db (database).

#### Run the tests

| Command (from `api/`) | What it checks | Needs |
|---|---|---|
| `npm test` | 124 Jest tests: every route's responses, validation, errors, login, rate limits, scoring responses and leaderboard ranking. Database calls are mocked. | Nothing else running |
| `npm run test:database` | 19 tests of the scoring migrations and views: repeat visits, the 12-month boundary, backdated entries and rankings | `TEST_DATABASE_URL` set to a disposable PostgreSQL database |
| `npm run smoke` | End to end against a running API: signs up, checks in, logs a hike, activity and sighting, then checks every award and the score | `API_URL` set to the API to test (see [Smoke test](#smoke-test)) |
| `npm run lint` | ESLint | Nothing |

In `mobile/`, run `npm run lint` and `npm run typecheck`.

#### Updating an existing database: migration 001 (parks and visits)

For an existing database already loaded with the Sprint 1 schema, run `npm run migrate:park-scoring` from `api/`. This adds the park catalogue fields and scoring views without rerunning the reference seed. It can be run again safely. New databases get the same update through `npm run migrate`.

The migration leaves existing park point values empty until `npm run import:parks` fills them (see NPS API key below). Until then, visits to those parks score zero, and their totals update when a value is added. Do not reset a shared database to apply the update. Confirm the target database and arrange a backup before applying it on Render.

For local or disposable test databases only, `api/sample-visits.sql` creates sample parks, users and visits. After applying the migration, load it with `psql` against the local test database, for example:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sample-visits.sql
```

Run this from `api/` with `DATABASE_URL` set in your shell to the local database. The sample accounts cannot log in. Never run this sample seed against Render.

The scoring views and example queries are described in [docs/api.md](docs/api.md). Database integration tests require a disposable PostgreSQL database and create a schema inside a rolled-back transaction:

```bash
# Set TEST_DATABASE_URL in your shell to a disposable PostgreSQL database first.
cd api
npm run test:database
```

#### Updating an existing database: migration 002 (hikes, activities and wildlife)

For an existing database with the Sprint 2 migration, run `npm run migrate:activity-scoring` from `api/`. This creates the hike, activity and wildlife scoring views and adds a breakdown to `user_scores`. It can be run again safely. New databases get both scoring migrations through `npm run migrate`.

The update requires each activity to appear at most once per visit. If duplicate rows already exist, the migration fails and rolls back; review the duplicates before deciding how to resolve them:

```sql
SELECT visit_id, activity_id, COUNT(*)
FROM visit_activities
GROUP BY visit_id, activity_id
HAVING COUNT(*) > 1;
```

The existing reference seed already supplies hike difficulties, activities and animals. Do not rerun it on an existing database: its inserts are not idempotent. Verify the reference data before using scoring. Back up the shared database and coordinate with the team before applying a migration there.

Hikes and activities score once per user, park, date and difficulty or activity, even if there are multiple check-ins that day. Wildlife scores once per user, park and species per rolling 12 months. Awards are calculated from the current reference values and visit dates, so corrections or backdated visits can change previous scores. Each category is aggregated separately in `user_scores`.

The full table, view and scoring reference is in [docs/database.md](docs/database.md).

#### Back up and restore PostgreSQL

Render's free databases don't include managed backups, so make a manual backup when needed. See [Render's backup documentation](https://render.com/docs/postgresql-backups) for more details.

You'll need PostgreSQL client tools (`pg_dump`, `pg_restore`, and `psql`) at least as new as the source server, and a compatible PostgreSQL version for the restore. Find the current connection details on the database's Render dashboard.

If external access needs an IP rule, allow only your IP and remove the rule when you're done. Keep credentials and backups out of the repo; backups can contain user data and password hashes.

**Windows (PowerShell):** Enter the source details below. Pick a new filename in a private folder outside the repo, and don't put the password in a command or URL:

```powershell
$env:PGHOST = Read-Host 'Source host'
$env:PGPORT = Read-Host 'Source port'
$env:PGUSER = Read-Host 'Source user'
$env:PGDATABASE = Read-Host 'Source database'
$env:PGSSLMODE = 'require'
$backup = Read-Host 'New backup file path outside the repository'
if (Test-Path -LiteralPath $backup) { throw 'Backup file already exists; choose a new path.' }
pg_dump --format=custom --no-owner --no-acl --no-password --file="$backup"
if ($LASTEXITCODE -ne 0) { throw 'Backup failed; do not use the incomplete file.' }
pg_restore --list "$backup" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Backup archive could not be read.' }
```

**macOS (zsh):** In Terminal, enter the source details below. Pick a new filename in a private folder outside the repo, and don't put the password in a command or URL:

```zsh
read -r "PGHOST?Source host: "
read -r "PGPORT?Source port: "
read -r "PGUSER?Source user: "
read -r "PGDATABASE?Source database: "
export PGHOST PGPORT PGUSER PGDATABASE
export PGSSLMODE=require
read -r "backup?New backup file path outside the repository: "
if [[ -e "$backup" ]]; then
  print -u2 'Backup file already exists; choose a new path.'
elif ! pg_dump --format=custom --no-owner --no-acl --no-password --file="$backup"; then
  print -u2 'Backup failed; do not use the incomplete file.'
elif ! pg_restore --list "$backup" >/dev/null; then
  print -u2 'Backup archive could not be read.'
fi
```

Before running these commands, set up authentication privately, such as with a protected [PostgreSQL password file](https://www.postgresql.org/docs/current/libpq-pgpass.html). `PGSSLMODE=require` encrypts the connection but doesn't verify the server's identity on its own; use `verify-full` with a trusted CA when available. Listing the archive checks that it can be read, but doesn't prove it can be restored.

To check the backup, restore it into a **new, empty, isolated** database—not one with important data. Change the connection variables for your shell to point to that test database, including the appropriate SSL setting, then run:

```powershell
pg_restore --exit-on-error --no-owner --no-acl --no-password --dbname="$env:PGDATABASE" "$backup"
if ($LASTEXITCODE -ne 0) { throw 'Restore failed; inspect the error before continuing.' }
psql --no-password --dbname="$env:PGDATABASE" -c "SELECT count(*) FROM parks"
if ($LASTEXITCODE -ne 0) { throw 'Restore verification query failed.' }
```

On macOS, run:

```zsh
if ! pg_restore --exit-on-error --no-owner --no-acl --no-password --dbname="$PGDATABASE" "$backup"; then
  print -u2 'Restore failed; inspect the error before continuing.'
elif ! psql --no-password --dbname="$PGDATABASE" -c "SELECT count(*) FROM parks"; then
  print -u2 'Restore verification query failed.'
fi
```

Check the expected tables and data, and try a scoring query before relying on the backup. A dump only captures the database at the time it was made and doesn't include cluster-wide roles, so access and ownership need to be set up separately. When you're done, clear the connection variables and keep the backup private:

```powershell
Remove-Item Env:\PGHOST, Env:\PGPORT, Env:\PGUSER, Env:\PGDATABASE, Env:\PGSSLMODE
```

On macOS, run:

```zsh
unset PGHOST PGPORT PGUSER PGDATABASE PGSSLMODE backup
```

#### Login secret

Sign-up and sign-in need a secret in `api/.env` to sign login tokens. `.env.example` leaves it empty, so set your own:

1. Generate a value (at least 32 characters):
   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
2. Paste it after `JWT_SECRET=` in `api/.env`, with no quotes or spaces.
3. Restart the API.

Each person uses their own secret and never shares or commits it. The live API on Render has a different one, so a token from one environment does not work in the other. Without a secret, `/auth` and `/me` answer 503 and the park routes keep working. If a secret changes, everyone signed in with the old one has to sign in again.

#### NPS API key

Anything that calls the National Park Service API needs a key. Each person registers their own free key at https://www.nps.gov/subjects/developer/get-started.htm and puts it in `api/.env` as `NPS_API_KEY`. Never commit a key, and do not put one in any other file in the repo, because this repository is public. If a key is ever committed, get a new one: deleting the file does not remove it from Git history.

To populate the park catalogue, set `NPS_API_KEY` in `api/.env`, then run:

```bash
cd api
npm run import:parks
```

This imports National Parks and National Monuments from NPS into the existing `parks` table. The script maps NPS `fullName`, `description`, and `states` to the table's `name`, `description`, and `location` fields.

### 4. Run the mobile app

```bash
cd mobile
npm start
```

Scan the QR code with the Expo Go app on your phone, or press `w` to open it in a web browser.
iOS Simulator needs Xcode and Android Emulator needs Android Studio, but neither is required.
The app uses the live API (https://thunderpeak-api.onrender.com) by default, because a phone cannot reach `localhost`. To use your own API instead, start Expo with your computer's local network address, for example `EXPO_PUBLIC_API_URL=http://192.168.1.20:3000 npm start` (phone and computer on the same Wi-Fi).

## Web Version

The app also runs in a browser at https://thunderpeak-web.onrender.com.

- It is a Render Static Site built from `mobile/` (`npx expo export --platform web`) and uses the live API.
- Every merge to `main` that changes `mobile/` redeploys it.
- Sign-in is saved in the browser's local storage, so a reload stays signed in until the 7-day token expires or you sign out. On a shared computer, sign out when you finish.

## Live API

The API runs on Render at https://thunderpeak-api.onrender.com (check `/health` and `/health/db`).

Endpoint reference with request and response examples: [docs/api.md](docs/api.md).

- It uses Render's free plan and goes to sleep after 15 minutes without traffic. The first request afterward takes about a minute.
- Every merge to `main` deploys automatically.
- The team database is hosted on Render and is not open to outside connections. If you need access, ask Adam in the private Teams channel. Never post a connection string anywhere public.
- Render's free database was recreated on 2026-11-30 and expires on 2026-12-31. Free databases last 30 days and have no backups, so Adam keeps a backup outside the repo.
- Login needs a `JWT_SECRET` environment variable on the Render service. Without it the API still runs, but `/auth` and `/me` answer 503.
- Login rate limiting (10 failed sign-ins per IP per 15 minutes) needs two settings on Render: `TRUST_PROXY=1` and `CLIENT_IP_HEADER=cf-connecting-ip`. Render sits behind Cloudflare, so with `TRUST_PROXY` alone every visitor coming through the same Cloudflare edge shares one limit. Cloudflare sets `CF-Connecting-IP` to the visitor's real IP and visitors can't forge it, so the limit applies per visitor. Without `TRUST_PROXY` the limiter is off and the API logs a warning. Never set `CLIENT_IP_HEADER` locally or on a host without Cloudflare, because there anyone could send the header themselves.

### Smoke test

Run an end-to-end API smoke check from `api/` by setting `API_URL` to the target API and running `npm run smoke`. It creates a fresh test account, check-in, hike, activity and wildlife sighting, then checks the recorded awards, visit total and `/me/score` breakdown against the reference point values. The generated account and records remain in that API database. Set `SMOKE_USERNAME` and `SMOKE_PASSWORD` to use explicit credentials instead. Each run adds a new account to the live leaderboard, so prefer a local API unless you're checking a deploy.

## Known Limits

| Limit | Notes |
|---|---|
| Not built | Badges and rank tiers, GPS and photo verification, offline capture, a friends leaderboard |
| Scoped down (team decision, Nov 27) | Camping scores once per visit with no night count, and each hike difficulty counts once per visit |
| Accounts | No password change or reset, and no account deletion |
| Free hosting | The API sleeps after 15 minutes idle, and the free database expires Dec 31, 2026 |
| Public leaderboard | Usernames and totals are visible to anyone |

## Documentation

| File | Contents |
|---|---|
| [docs/api.md](docs/api.md) | Every endpoint with requests, responses and errors |
| [docs/database.md](docs/database.md) | Tables, views and scoring rules |
| [docs/park-monument-point-values.md](docs/park-monument-point-values.md) | Point values for parks, hikes, activities and wildlife |
| [docs/login-approach.md](docs/login-approach.md) | Why username, password and signed tokens |
| [docs/wireframes.md](docs/wireframes.md) | Screen wireframes and flow |

## Team Workflow

1. Start from the latest `main`: `git checkout main`, then `git pull`.
2. Work on a branch named `yourname/short-description`, never directly on `main`.
3. Write meaningful commit messages. Before you open a pull request, run the checks for the part you changed:
   - `api/`: `npm run lint` and `npm test`, then run the API and check `/health/db`
   - `mobile/`: `npm run lint` and `npm run typecheck`

   GitHub runs the same checks on every pull request (the CI workflow). A red X on the PR means a check failed, so open the details and fix it before asking for a review.
4. Open a pull request with a short description of what changed and how you tested it.
5. A teammate other than the author reviews it. Reviewers check that it runs, that nothing secret is committed and that the change matches the description.
6. Merge with a regular merge commit so each author's commits stay in the history. Delete the branch afterward.

Never commit `.env` files, passwords, connection strings or API keys. If one is committed by accident, tell the team and replace the secret, because it stays in Git history.

## Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| `npm install` fails or prints an engine or version error | Node is too old. Run `node -v`, then install Node 22.13 or newer (`nvm install` and `nvm use` read the `.nvmrc`). |
| `/health/db` returns 503 | The database is not running or `DATABASE_URL` in `api/.env` is wrong. Start Docker or PostgreSQL and check the URL. `/health` can still return 200. |
| `Cannot connect to the Docker daemon` | Docker Desktop is installed but not open. Start it and wait until it is running. |
| `port 5432 is already allocated` or `address already in use` | Another PostgreSQL (or container) already uses port 5432. Either stop it, or run ours on a different port: create a `.env` file in the repo root with `POSTGRES_PORT=5433`, set `DATABASE_URL` in `api/.env` to use `localhost:5433`, then run `docker compose up -d` again. Or skip Docker and use Option B. |
| Phone cannot reach the API | Use your computer's local network address instead of `localhost`, and keep both on the same Wi-Fi. |
| `relation does not exist` or the tables are missing | The database has not been loaded. Run `npm run migrate` inside `api/`. |
| `npm run migrate` fails with `duplicate key value` | The seed already ran on this database. Reset a local database with `docker compose down -v`, then start it again and migrate. |
| `503` with `Login is not configured` from `/auth` or `/me` | `JWT_SECRET` is missing, or shorter than 32 characters, in `api/.env`. Add it (see Login secret) and restart the API. |
| `401 Sign in required` right after signing in | The token was made with a different `JWT_SECRET`, for example a local token sent to the live API, or a secret that changed. Sign in again against the same server. |
| `.env` is missing | Run `cp .env.example .env` inside `api/`. Never commit `.env`. |
