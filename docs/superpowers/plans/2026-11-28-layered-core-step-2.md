# Step 2: Shuffle domain and draw ritual — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Shuffle on the server from a seed that mixes server randomness with an optional gesture hash from the visitor, and give that gesture a small ritual in the draw pages.

**Architecture:** Pure functions in `server/domain/shuffle/`; `cardService` consumes one shuffler per reading. The browser collects pointer samples in `client/features/draw/`, hashes them with Web Crypto and sends the digest as the optional `entropy` field.

**Tech Stack:** Node `crypto`, Web Crypto `subtle`, React 18. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-28-layered-core-refactor-design.md` (section "洗牌")

## Global Constraints

- `seed = HMAC-SHA256(32 server random bytes, entropy)`; stream block `i` = `HMAC-SHA256(seed, uint64be(i))`.
- Unbiased indices by rejection sampling, then Fisher-Yates; reversals come from the same stream.
- `entropy` is optional, exactly 64 lowercase hex characters, and is not stored.
- Each spread keeps its server-side deck.
- Drawing must work without the ritual, by keyboard, and without `crypto.subtle`.
- UI copy never claims the gesture makes the shuffle "more random". Colors only through CSS variables.

## Review Focus

- A client choosing its entropy to steer the cards → same entropy with a fresh server seed gives unrelated orders.
- Touch drag on the ritual area scrolling the page instead of shuffling → `touch-action: none`.
- `crypto.subtle` missing (plain HTTP) → draw succeeds, no `entropy` sent.
- A second draw silently reusing the first gesture → the collector resets after each draw.
- Narrow phones → no horizontal overflow.

---

### Task 1: Shuffle domain

**Files:** Create `server/domain/shuffle/{seed,randomStream,fisherYates,index}.js`; Modify `server/services/cardService.js`, `server/scripts/build.js`; Test `tests/server/shuffle.test.js`, `tests/server/layering.test.js`

**Interfaces:**
- `createSeed(entropy?: string, randomBytes?): Buffer`
- `createRandomStream(seed): () => number` (uint32)
- `randomInt(nextUint32, maxExclusive): number`
- `shuffle(items, nextInt: (maxExclusive) => number): array` (copy)
- `createShuffler({ entropy?, randomBytes? }): { shuffle(items), coinFlip() }`
- `drawCards(deckName, count, shuffler?)`, `drawSpread(spreadKey, shuffler?)`

- [x] Tests: known-answer stream, rejection of out-of-range words, argument validation, permutation, fixed-seed reproducibility, entropy sensitivity, position distribution within 5%, domain purity. Run: FAIL.
- [x] Implement. Run: PASS. Commit.

### Task 2: Accept entropy at the API

**Files:** Modify `server/schemas/index.js`, `server/services/readingService.js`; Test `tests/server/createReadingSchema.test.js`, `tests/server/routes.integration.test.js`

- [x] Tests: valid digest accepted, malformed rejected, stored `input_data` has no `entropy`. Run: FAIL.
- [x] Implement. Run: PASS. Commit.

### Task 3: Collector and ritual

**Files:** Create `client/features/draw/entropy/collector.ts`, `client/features/draw/useDrawEntropy.ts`, `client/features/draw/components/ShuffleRitual.tsx`; Modify the tarot, spreads and astrology pages, `client/app/globals.css`, `client/package.json`, `client/tsconfig.test.json`; Test `tests/client/entropy.test.ts`, `tests/client/e2e/draw.spec.ts`

**Interfaces:**
- `createEntropyCollector(subtle?): { add(x, y, t): boolean; size; digest(drawTime): Promise<string | undefined>; reset() }`, `RITUAL_TARGET = 64`, `MAX_SAMPLES = 512`
- `useDrawEntropy(): { progress; addSample(x, y, t); collectEntropy(): Promise<string | undefined> }`
- `<ShuffleRitual progress onSample />`

- [x] Unit tests for the collector. Run: FAIL. Implement. PASS.
- [x] Browser tests for the Review Focus lines. Run: FAIL. Implement UI. PASS.
- [x] Commit.

### Task 4: Documentation and verification

- [x] Update `README.md`, `AGENTS.md`, `docs/PROGRESS.md`, the spec status.
- [x] Run server tests (with `TEST_DATABASE_URL`), client unit tests, both builds, full browser suite. Commit.
