# Step 1: Split server.js into layers — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 1400-line `server/server.js` with routes, services and repositories without changing any API behaviour.

**Architecture:** `routes/` handle HTTP only, `services/` hold business rules and throw `HttpError`, `repositories/` hold SQL. `app.js` assembles Express; `server.js` only boots.

**Tech Stack:** Node.js, Express 4, `pg`, `node --test`. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-28-layered-core-refactor-design.md`

## Global Constraints

- No interface changes: same methods, paths, middleware order, status codes, bodies and side effects. Existing bugs are preserved and reported, not fixed.
- SQL moves verbatim; parameterized queries only.
- Every async route is wrapped in `ah()`.
- Route tests need `TEST_DATABASE_URL` naming a database ending in `_test`; they run in a temporary schema and drop only that schema.

## Review Focus

- A route silently losing or gaining auth middleware → guard matrix over every route.
- A route dropped or renamed during the move → every listed route must be exercised.
- Response bodies drifting (field names, error text) → before/after transcript comparison is identical.
- Transaction boundaries lost when SQL moves → verify and reject payment still run their writes on the `tx` handle.
- `DB_REINIT` / production guards no longer running at boot → they stay in `server.js` and `db/index.js`.

---

### Task 1: Characterization tests for every route

**Files:** Create `server/test/support/apiServer.js`, `server/test/routes.integration.test.js`

**Interfaces:** Produces `startApiServer(connectionString)` → `{ call(method, path, { token, body }), database, stop() }`. It spawns `node server.js`, so it is independent of internal structure.

- [x] Write a route table of `[method, path, guard]` with guards `public | optional | user | active | admin | super | perm:<domain>`.
- [x] Assert: protected routes return 401 without a token; `perm:`/`super` routes return 403 for an admin without permission; `active` routes return 403 for a banned user.
- [x] Walk the user, payment and admin flows; assert that every table entry was called.
- [x] When `ROUTE_TRANSCRIPT=<file>` is set, write status and normalized body of each call.
- [x] Run against the unchanged server. Expected: PASS. Save a transcript as the baseline.
- [x] Commit.

### Task 2: Layering test

**Files:** Create `server/test/layering.test.js`

- [x] Assert `routes/` exists and its files require neither `db` nor `repositories`; `services/` require neither `express` nor `routes`; `repositories/` require neither `services` nor `routes`; no SQL keywords in `routes/`; `server.js` declares no routes.
- [x] Run. Expected: FAIL (`routes/` missing). Commit together with Task 3.

### Task 3: Move code into layers

**Files:**
- Create: `server/app.js`, `server/utils/http.js`
- Create: `server/routes/{index,auth,readings,orders,notifications,consultations,content}.js`
- Create: `server/routes/admin/{index,accounts,overview,users,orders,readings,consultations,settings,content}.js`
- Create: `server/repositories/{users,admins,authTokens?,readings,orders,notifications,consultations,content,settings,auditLogs}.js` (skip any that would be empty)
- Create: `server/services/{accountService,accountMailService,readingService,readingViewService,orderService,paymentVerificationService,deepInsightsService,reportNotificationService,notificationService,consultationService,contentService,adminAccountService,adminUserService,adminOverviewService,adminReadingService,settingsService}.js`
- Modify: `server/server.js`, `server/scripts/build.js` (add `routes`, `app.js`)

**Interfaces:**
- `utils/http.js`: `ah(fn)`; `class HttpError extends Error { constructor(status, message, details) }`; `errorHandler(err, req, res, next)` answers `HttpError` with `{ error, details? }`, anything else with 500.
- Repositories: `fn(database, ...args)`, so services can pass `db` or a `tx` handle.
- `app.js`: `createApp()` returns the configured Express app without listening.
- Routers declare full `/api/...` paths and are mounted at the root, so matching and `req.path` are unchanged.

- [x] Move code; run route and layering tests. Expected: PASS.
- [x] Re-record the transcript; `diff` against the baseline. Expected: no differences.
- [x] Run `npm test` and `npm run build`. Expected: PASS.
- [x] Commit.

### Task 4: Documentation

**Files:** Modify `AGENTS.md` (backend rules), `README.md` (layout), `docs/PROGRESS.md` (batch entry, findings)

- [x] Replace the single-file guidance with the layer rules. Commit.
