# Layered Core Step 5: Performance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Send less on first load: card art manifests only when a card is shown, a smaller homepage artwork, and fonts that do not block rendering.

**Architecture:** One manifest module per deck behind a cached dynamic `import()`; AVIF output from the existing Next image optimizer; `next/font/google` instead of the CSS `@import`.

**Tech Stack:** Existing only. No new dependencies, no server changes.

**Spec:** `docs/superpowers/specs/2026-11-28-layered-core-refactor-design.md` (性能, step 5)

## Global Constraints

- Card images stay static imports through `next/image` (content hash, long cache).
- Fonts through `next/font`; Fraunces, Inter and Pirata One are SIL OFL 1.1. The build needs access to Google Fonts (checked from the live server).
- Measure the homepage and draw pages before and after the change; report only measured numbers.

## Decisions made in this plan

- AVIF with WebP fallback applies to all optimized images, not only the homepage artwork; the artwork uses quality 85.
- The deck manifest is requested when the draw is sent, so it arrives with the answer.
- Only Inter is preloaded; Fraunces and Pirata One load when a page uses them. The unused Fraunces italic is not loaded.
- The unoptimized horizontal logo is out of this step's scope; report it.

## Review Focus

- A manifest chunk that fails to load (offline, redeploy) → readable fallback, and a later draw retries.
- A restored result before its manifest arrives → placeholder of the same height, no layout jump.
- A card the resolver knows but a deck file lacks → caught by a test over every image file.
- Fonts requested from a third party → none.
- A browser without AVIF → still gets WebP.

---

### Task 1: Card art per deck
**Files:** Create `client/features/draw/art/{deckCache.ts,load.ts,useCardArt.ts,decks/{tarot,playing,lenormand}.ts}`; Modify `CardImage.tsx`, `useReadingRequest.ts`; Delete `art/assets.ts`; Test `tests/client/deckArt.test.ts`, `tests/client/e2e/performance.spec.ts`
**Interfaces:**
- `createDeckCache(loaders)` → `{ peek(deck), load(deck) }`; a failed load is forgotten
- `deckForType(readingType)` → `'tarot' | 'playing' | 'lenormand' | null`
- `preloadDeckArt(readingType)`; `useCardArt(card)` → `{ status: 'missing' | 'loading' | 'ready' | 'failed', asset }`
- [x] Tests, FAIL, implement, PASS, commit.

### Task 2: Homepage artwork
**Files:** Modify `client/next.config.js`, `app/(site)/page.tsx`; Test `performance.spec.ts`
- [x] Browser test (AVIF to browsers that accept it, WebP otherwise), FAIL, implement, PASS, commit.

### Task 3: Fonts
**Files:** Create `client/app/fonts.ts`; Modify `app/layout.tsx`, `globals.css`; Test `performance.spec.ts`, `tests/client/layering.test.ts`
- [x] Tests (no third-party font requests, the three families render), FAIL, implement, PASS, commit.

### Task 4: Measurement, verification and documentation
- [x] Same measurement as the baseline; all suites; screenshots; README, AGENTS, FONTS, AUTO-DEPLOY, PROGRESS, spec status. Commit.
