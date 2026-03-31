# task-tests — E2E Test Suite for dasi-utm

Hey Cornel, this is the end-to-end test suite for the dasi-utm task management system. Below is everything you need to know about the system, what was done, what was fixed along the way, and what's left for you.

---

## System Overview

The project is a distributed task management system made up of 3 microservices that communicate over a shared Docker network (`taskflow-net`):

| Service | Stack | Port | Repo | What it does |
|---------|-------|------|------|--------------|
| **task-api** | .NET 10 / ASP.NET Core / EF Core | 3001 | `dasi-utm/task-api` | REST API + SignalR hub. Handles auth (JWT), task CRUD, publishes domain events to RabbitMQ |
| **task-processing** | TypeScript / NestJS | 3002 | `dasi-utm/task-processing` | Stateless RabbitMQ worker. Consumes `task.created` events, simulates processing, publishes status updates |
| **task-ui** | React 18 / TypeScript / Vite / Zustand | 3000 | `dasi-utm/task-ui` | Frontend dashboard. Task board, filters, real-time updates via SignalR, JWT auth |

**Shared infrastructure** (spun up by task-api's docker-compose):
- **PostgreSQL 16** on port `5433` (mapped from internal 5432 to avoid conflict with other local services)
- **RabbitMQ 3** on port `5673` / management UI `15673` (remapped from 5672/15672 to avoid conflict with existing infigo_rabbitmq)

### Architecture Flow

```
Browser (task-ui:3000)
   |
   |-- REST API calls --> task-api:3001 --> PostgreSQL
   |-- SignalR WebSocket --> task-api:3001 (real-time task updates)
   |
   task-api --> RabbitMQ (publishes task.created, task.updated, etc.)
   |
   task-processing --> RabbitMQ (consumes task.created, publishes task.processing/completed/failed)
```

---

## Bugs Found & Fixed During Testing

While setting up and testing the system, we found and fixed these issues:

### 1. SignalR 401 — JWT auth not working for WebSocket connections
- **Problem**: SignalR sends the JWT token as a `?access_token=` query parameter (not the Authorization header). The API wasn't reading it from there.
- **Fix**: Added `OnMessageReceived` event handler in `task-api/src/TaskManager.API/Extensions/InfrastructureServiceExtensions.cs` that extracts the token from the query string for `/hubs/*` paths.

### 2. Duplicate task rendering (React key collision)
- **Problem**: When creating a task, it was added to the store twice — once from the API response in `createTask()`, and again from the SignalR `TaskCreated` event via `addTask()`. The dedup check in `addTask` has a race condition.
- **Fix**: Added dedup check in `createTask()` as well (`task-ui/src/stores/taskStore.ts`).

### 3. Error message leaking between pages
- **Problem**: The "Email is already registered" error from the Register page persisted when navigating to Login, because the Zustand `authStore.error` wasn't cleared on page navigation.
- **Fix**: Added `useEffect(() => { clearError(); }, [clearError])` to both `Login.tsx` and `Register.tsx`.

### 4. Docker Compose issues
- **Missing `POSTGRES_USER`** in task-api's compose — connection string used `Username=taskmanager` but Postgres defaulted to `postgres`.
- **No health checks** — API started before Postgres/RabbitMQ were ready. Added `healthcheck` + `depends_on: condition: service_healthy`.
- **Missing `deps` stage** in task-ui Dockerfile — the compose referenced `target: deps` which didn't exist.

### 5. SignalR strict mode noise
- **Problem**: React strict mode (dev) double-mounts components, causing the first SignalR connection to be aborted during negotiation, producing console errors.
- **Fix**: Set SignalR logging to `LogLevel.None` and silenced the "stopped during negotiation" abort in the catch handler (`task-ui/src/services/signalr.ts`).

---

## What This Test Suite Covers

**22 E2E tests** using Playwright (Chromium), organized in 4 files:

### `tests/auth.spec.ts` (8 tests)
- Register new user → redirect to dashboard
- Duplicate email shows error
- Login with valid credentials
- Invalid credentials stays on login page
- Error state doesn't leak between register/login pages
- Logout redirects to login
- Can't access dashboard after logout
- Unauthenticated users redirected to login

### `tests/tasks-crud.spec.ts` (5 tests)
- Create task with title, description, priority
- Task count increases after creation
- Delete a task
- Cancel task creation form
- Create tasks with all priority levels (Low, Medium, High, Critical)

### `tests/tasks-status-filters.spec.ts` (6 tests)
- Pending → InProgress transition
- InProgress → Completed transition
- Pending → Cancelled transition
- InProgress → Pending (revert)
- Filter by status (Pending, InProgress, All)
- Filter by priority (Critical, All)

### `tests/signalr.spec.ts` (3 tests)
- Shows "connected" status after login
- Disconnects on logout
- No console errors on dashboard

### Test isolation
- Each test creates a **unique user** (random email) via the API, so tests don't interfere with each other
- Each task gets a **unique name** (timestamp + random suffix), so DB state from previous runs doesn't cause collisions
- Tests run sequentially (1 worker) to avoid race conditions

---

## How to Run Locally

### Prerequisites
- Node.js 20+
- Docker Desktop running

### 1. Start all services

From the parent `dasi-utm/` directory:

```bash
# Create shared network
docker network create taskflow-net 2>/dev/null || true

# Start API + Postgres + RabbitMQ (must be first — others depend on it)
cd task-api && docker compose -f deployment/containers/docker-compose.dev.yml up -d --build

# Start task processor
cd ../task-processing && docker compose -f deployment/containers/docker-compose.dev.yml up -d --build

# Start UI
cd ../task-ui && docker compose -f deployment/containers/docker-compose.dev.yml up -d --build
```

Wait until all healthy:
- http://localhost:3000 — UI
- http://localhost:3001/swagger/index.html — API docs
- http://localhost:15673 — RabbitMQ (guest/guest)

### 2. Run tests

```bash
cd task-tests
npm install
npx playwright install chromium

# Headless
npm test

# See the browser
npm run test:headed

# Interactive UI mode (best for debugging)
npm run test:ui

# View last HTML report
npm run report
```

### Environment variables

| Variable | Default | Description |
|----------|---------|-------------|
| `BASE_URL` | `http://localhost:3000` | Frontend URL |
| `API_URL` | `http://localhost:3001/api/v1` | Backend API URL |

---

## CI/CD with GitHub Actions

The workflow is at `.github/workflows/e2e.yml`. It runs on push/PR to `main` and can also be triggered manually.

### What the pipeline does

1. Checks out all 4 repos (task-tests, task-api, task-processing, task-ui)
2. Creates the `taskflow-net` Docker network
3. Builds and starts task-api (with Postgres + RabbitMQ), waits for health checks
4. Builds and starts task-processing and task-ui, waits for UI to respond
5. Installs Node.js 20 + Playwright + Chromium
6. Runs all 22 E2E tests
7. Uploads HTML report as artifact (always, kept 14 days)
8. Uploads test results + screenshots on failure (kept 7 days)
9. Dumps container logs on failure for debugging
10. Cleans up all containers, volumes, and network

### Setup for private repos

If repos are private, you need a PAT with `repo` scope:

1. Go to GitHub → Settings → Developer settings → Personal access tokens
2. Create a token with `repo` scope
3. Add it as a secret named `REPO_TOKEN` in the task-tests repo settings
4. Update each `actions/checkout` step in the workflow to include:
   ```yaml
   token: ${{ secrets.REPO_TOKEN }}
   ```

### Viewing results

- **Green check** on commit/PR = all tests passed
- **Red X** = download the `playwright-report` artifact, unzip it, open `index.html`
- **Container logs** = expand "Show container logs on failure" in the workflow run

---

## What's Left To Do

Here's what you should pick up next:

### Must-do
1. **Push all 3 service repos + this test repo to GitHub** under the `dasi-utm` org
2. **Add the `REPO_TOKEN` secret** if repos are private (see above)
3. **Run the GitHub Actions workflow** and verify it passes end-to-end
4. **Review the bug fixes** listed above — they're in the local code but may not be committed/pushed to each service repo yet

### Should-do
5. **Add test for task assignment** (`assignTask` action exists in the store but isn't tested)
6. **Add test for pagination** — the API supports `?page=1&pageSize=20`, not covered
7. **Add test for the analytics/statistics endpoints** if the UI exposes them
8. **Consider resetting the DB between CI runs** — right now tests are isolated via unique names, but the DB grows. You could add a step to wipe the `taskmanager` DB before each run.

### Nice-to-have
9. **Add Firefox/WebKit** to the Playwright config for cross-browser coverage
10. **Add visual regression tests** (Playwright screenshots) for the dashboard layout
11. **Move environment secrets** out of docker-compose files into proper `.env` files (there's a `# te rog Adrian` comment in task-api's compose about this)
12. **Fix the calendar/date picker** in the task creation form — Adrian mentioned it's not working

---

## Project Structure

```
task-tests/
  .github/workflows/e2e.yml     # GitHub Actions CI pipeline
  tests/
    fixtures.ts                  # Shared helpers (uniqueEmail, uniqueTask, createTaskViaUI, auth fixtures)
    auth.spec.ts                 # Authentication tests (8)
    tasks-crud.spec.ts           # Task CRUD tests (5)
    tasks-status-filters.spec.ts # Status transitions + filters (6)
    signalr.spec.ts              # Real-time connection tests (3)
  playwright.config.ts           # Playwright config (Chromium, single worker)
  tsconfig.json
  package.json
  .gitignore
```

---

## Quick Reference

| Command | What it does |
|---------|-------------|
| `npm test` | Run all tests headless |
| `npm run test:headed` | Run with visible browser |
| `npm run test:ui` | Interactive Playwright UI |
| `npm run report` | Open last HTML report |
| `npx playwright test tests/auth.spec.ts` | Run a single test file |
| `npx playwright test --grep "should login"` | Run tests matching a pattern |
| `npx playwright test --debug` | Run with Playwright inspector |
