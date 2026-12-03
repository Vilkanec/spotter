# Spotter

A multi-client (SaaS) web app that builds a weekly training plan with AI and checks it against the user's time, equipment, pain and level (rules R1–R6). Plans can also be edited by hand or by asking the AI for a change; every result goes through the same checks.

- Part I design document: [projektavimo-dokumentas.md](projektavimo-dokumentas.md)
- Part III architecture document: [architekturos-dokumentas.md](architekturos-dokumentas.md)

## Setup

```bash
cp .env.example .env        # fill in GEMINI_API_KEY and SESSION_SECRET
```

`.env.example`:

```
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.8-flash
SESSION_SECRET=             # any long random string, e.g. openssl rand -hex 32
```

Without `GEMINI_API_KEY` the app still runs: plan generation falls back to the simplified plan, and the onboarding chat reports that the assistant is unavailable. `SESSION_SECRET` is required: it signs the login cookie.

## Run in containers (one command)

Requires Docker with Compose.

```bash
docker compose up --build   # http://localhost:3000
```

`docker-compose.yml` passes every variable from `.env` into the container as environment variables (`env_file: .env`) and sets `DATABASE_PATH` to a named volume, so the data survives a restart. The server reads them from `process.env` in `src/server/tenantContext.js`. To start from scratch: `docker compose down -v`.

## Run without Docker

Requires Node.js 22.13 or newer (built-in `node:sqlite`) and npm 10 or newer.

```bash
npm install
npm run dev                 # http://localhost:3000
```

No database server is needed: the app creates `data/spotter.db` on first start. To start from scratch, stop the app and delete the `data/` folder.

## Demo accounts

Created on first start (`src/storage/sampleData.js`). Password for all: `demo123`.

| Login | Client (tenant) | Role | Profile | Plan |
|---|---|---|---|---|
| `alex` | Alex | admin | Beginner at home, Mon/Wed/Fri, 45 min, dumbbells, knee pain | none |
| `tomas` | Alex | member | (same client as `alex`) | |
| `rita` | Rita | admin | Intermediate in a gym, Tue/Thu/Sat, 60 min, barbell, bench, dumbbells, pull-up bar | a ready weekly plan |
| `admin` (password `admin`) | Rita | admin | (same client as `rita`) | |

Roles: `admin` creates and changes the plan and the profile and changes the client's settings; `member` sees the plan and ticks completed exercises, but cannot change the plan, the profile or the settings (403). The role table is `PERMISSIONS` in `src/server/access.js`.

Client setting: **Griežtas režimas** (strict mode, `tenant_settings.strict_rules`). Off: a hand-made plan that breaks R1–R6 is saved with a warning. On: such a plan is not saved.

## Tests

```bash
npm test
```

The tests never call the real AI. `ScriptedAiClient` (`tests/support.js`) returns prepared answers, so every run gives the same result.

| File | What it checks |
|---|---|
| `tests/PlanGenerator.test.js` | Core module: valid AI plan accepted; R2 and R5 violations sent back and fixed; AI breaks R4 twice so a simplified plan is built; AI error or malformed answer counts as a failed attempt; too few exercises, so the AI is not called |
| `tests/PlanService.test.js` | A manual plan that breaks R2 is saved together with its warning |
| `tests/OnboardingService.test.js` | A new profile drops a plan that no longer fits |
| `tests/TenantIsolation.test.js` | One client cannot read or change another client's plan and progress |
| `tests/Access.test.js` | Login password check; signed session cannot be changed, forged or used after expiry; another client's id gives 403; `member` cannot change settings or the plan, `admin` can |
| `tests/TenantSettings.test.js` | The same kind of manual plan is rejected for Alex (strict mode on) and saved with a warning for Rita (off) |
| `tests/Reliability.test.js` | Quality attribute test (below) |

## Quality attribute test: reliability

Goal from part I: the system finds the error in every one of 30 broken AI answers and names the right rule, and no generated plan with an error reaches the user (50 test profiles).

```bash
npx vitest run tests/Reliability.test.js --reporter=verbose
```

Every one of the 30 cases is listed by name with the rule it must find. Actual result: 30 of 30 broken answers found with the right rule; for each, the user got a valid simplified plan; 50 of 50 profiles got a plan with 0 violations. Details are in the architecture document, section "Pagrindinis kokybės atributas".

## Demo

The interface is in Lithuanian. The code and this README are in English.

1. Open http://localhost:3000 and log in as `alex` / `demo123`. The header shows the user, the client and the role.
2. Click **Generuoti planą**. The AI plan is checked against R1–R6. If it breaks a rule, the AI gets the errors and one more try. If it fails again, a simplified plan is built.
3. Tick exercises or click **Pažymėti dieną**. The counter shows progress, for example "1 iš 3".
4. Click **Redaguoti planą**, add **Goblet squat** (Alex has knee pain) and save. The plan is saved with an R2 warning.
5. Tick **Griežtas režimas** in the header and save the same plan again. Now it is rejected. Log in as `rita`: her strict mode is still off, and a plan with a broken rule is saved with a warning.
6. Log in as `tomas` (member of Alex) and tick **Griežtas režimas**: the server answers 403, only the admin may change it.
7. Access check with a changed id (the cookie is saved to `alex.txt`):

   ```bash
   curl -c alex.txt -H "Content-Type: application/json" -X POST localhost:3000/api/session -d '{"login":"alex","password":"demo123"}'
   curl -b alex.txt localhost:3000/api/tenants/alex/settings     # 200 {"strictRules":...}
   curl -b alex.txt localhost:3000/api/tenants/rita/settings     # 403
   curl -b alex.txt -H "Content-Type: application/json" -X PUT localhost:3000/api/tenants/rita/settings -d '{"strictRules":true}'   # 403
   ```

8. Run `npm test`.

## Structure

| Folder | Responsibility |
|---|---|
| `src/core` | Core module. Pure logic with no database, HTTP or AI calls: profile and plan schemas, the list of 125 exercises, rules R1–R6 (`planRules.js`), AI generation with one retry (`PlanGenerator.js`), the fallback plan and weekly progress |
| `src/ai` | `GeminiClient.js`, the only place that calls the AI |
| `src/storage` | SQLite tables, sample data, password hashing and the tenant-scoped `TenantStore.js` |
| `src/services` | Use cases that connect the core, the storage and the AI: plans and progress, onboarding chat |
| `src/server` | Login session, access and role checks (`access.js`); picks the client from the session and builds its services (`tenantContext.js`); API error handling |
| `src/app` | Next.js pages and API routes |
| `src/ui` | React components |
| `tests` | Vitest tests |

Every stored row (`profiles`, `plans`, `completions`, `tenant_settings`, `users`) has a `tenant_id`. All queries for client data are in `src/storage/TenantStore.js`. A `TenantStore` is created for one client and adds that client's `tenant_id` to every query. The client is taken from the signed session cookie, never from the request body.

How plan generation flows: `ui/PlanDashboard.jsx` → `app/api/plan/generate/route.js` → `server/tenantContext.js` (who is logged in, which client) → `services/PlanService.js` → `core/PlanGenerator.js`. The generator filters the exercises (`core/exercises.js`), builds the prompt (`core/planPrompt.js`), asks the AI (`ai/GeminiClient.js`), checks the answer (`core/planRules.js`) and, after two failed attempts, builds a plan without AI (`core/fallbackPlan.js`). `PlanService` saves the result through `storage/TenantStore.js`.

Exercise images come from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain) and are stored in `public/exercises`. The photos in `public/images` (login, onboarding and empty plan) were generated with Gemini.
