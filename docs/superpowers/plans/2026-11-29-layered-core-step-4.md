# Layered Core Step 4: Frontend Layers and Tab State Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Form data, current results and this tab's draw history survive a refresh, and frontend feature code lives under `client/features/`.

**Architecture:** A pure reducer (`client/state/reducer.ts`) holds all drawing and birth-form state; `persist.ts` is the only code that touches `sessionStorage`; `sessionStore.tsx` provides it through React Context inside the public site layout and ties it to the signed-in user. Pages read and write the store instead of local `useState`.

**Tech Stack:** Existing only. No new dependencies, no server changes.

**Spec:** `docs/superpowers/specs/2026-11-28-layered-core-refactor-design.md` (前端状态, step 4)

## Global Constraints

- React Context + reducer; no state library.
- `sessionStorage` only, key `tarawing_session_v1`. Cleared by closing the tab and by signing out.
- The server stays authoritative: a reading it reports missing, or owned by someone else, is dropped from the tab.
- All HTTP through `lib/api.ts`; colors only from CSS variables.
- Admin page structure unchanged.

## Decisions made in this plan

- One birth record for the visitor, shared by natal, transit and the "You" side of synastry; the partner is separate.
- The tab history is shown as "Earlier in this tab" on the tarot, spreads and astrology pages (20 entries kept).
- State belongs to one identity. Anonymous work is kept when someone signs in; it is discarded when a signed-in session ends or a different user appears.
- Forms are disabled until the session is known, so restored values never overwrite typing.
- Changing the deck, spread or astrology tab rewrites the URL query, so a refresh returns to the same view.

## Review Focus

- Signing out (button, expiry, another tab) leaves birth details behind → everything cleared.
- A draw still in flight at sign-out writes its result afterwards → ignored.
- Corrupt, old-shaped or blocked storage → empty state, page still works.
- A free report shown without an account disappears on refresh → restored.
- A deleted reading keeps showing from the tab copy → dropped.

---

### Task 1: State and persistence
**Files:** Create `client/state/{reducer,persist}.ts`; Modify `client/tsconfig.test.json`; Test `tests/client/sessionState.test.ts`
**Interfaces:**
- `EMPTY_STATE: SessionState`; `sessionReducer(state, action): SessionState`; `HISTORY_LIMIT = 20`
- Surfaces: `tarot | spreads | planets | natal | transit | synastry`
- Actions: `restore`, `owner`, `draft`, `requested`, `received`, `failed`, `cleared`, `forgot`, `simpleReport`
- `loadState(storage): SessionState`; `saveState(storage, state): void`; both accept `null` and swallow storage errors
- [ ] Tests, FAIL, implement, PASS, commit.

### Task 2: Store, pages and server authority
**Files:** Create `client/state/sessionStore.tsx`, `client/features/readings/{useReadingRequest.ts,SessionForm.tsx,TabHistory.tsx}`; Modify site layout, tarot, spreads, astrology pages, the astrology modes, report flow, privacy page, `globals.css`; Delete `features/astrology/useReadingRequest.ts`; Test `tests/client/e2e/session.spec.ts`
**Interfaces:**
- `useSession()` → `{ state, ready, dispatch }`; `useDraft(slice)` → `[draft, patch]`
- `useReadingRequest(surface)` → `{ loading, error, reading, request(buildBody, fallbackMessage), setError, clear }`
- [ ] Browser tests, FAIL, implement, PASS, commit.

### Task 3: Layers
**Files:** Move card components and art to `features/draw/`, report components to `features/report/` (extract `useReportFlow.ts`), account and admin panels to `features/`; Test `tests/client/layering.test.ts`
- [ ] Layering test, FAIL, move, PASS, commit.

### Task 4: Verification and documentation
- [ ] All suites, both builds, screenshots; README, AGENTS, PROGRESS, spec status. Commit.
