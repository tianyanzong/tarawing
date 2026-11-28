# Transits and Synastry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add transit and synastry readings that go through the existing free, detailed and Deep Insights report pipeline.

**Architecture:** Pure calculation in `server/domain/astrology/{transit,synastry}.js` built on the natal chart; report text in `server/services/pairedChartReport.js`; two new reading types and price categories; the existing wheel gains an outer ring.

**Tech Stack:** Existing only. No new dependencies, no schema migration.

**Spec:** `docs/superpowers/specs/2026-11-28-transits-synastry-design.md` (approved with its defaults)

## Global Constraints

- Types `astrology_transit` and `astrology_synastry`; categories `transit` and `synastry`; defaults 599 / 999 cents.
- Transit orbs: conjunction, square, trine, opposition 3°; sextile 2°. Synastry: conjunction, opposition 6°; square, trine 5°; sextile 4°.
- No compatibility score.
- Share links expose no birth instant and no time zone for either new type.
- Settings saved without the new categories stay valid and keep their prices.
- The form states that another person's details are entered only with their permission.

## Result shapes

```
transit:  { kind:'transit',  natal, transit:{ date, utcDate, time, planets:[… house = natal house] },
            aspects:[{a: transiting body, b: natal point, type, orb}], caveats }
synastry: { kind:'synastry', first:{ name, chart }, second:{ name, chart },
            aspects:[{a: first's point, b: second's point, type, orb}],
            overlays:{ firstInSecond:[{body,house}]|null, secondInFirst:[…]|null }, caveats }
```

## Review Focus

- A shared synastry link leaking either person's birth instant → redacted.
- An admin saving settings from an old form → new prices survive.
- Existing databases without the new price categories → seeded at boot, not charged the fallback.
- Partner without birth time or place → no invented houses; overlays null on that side.
- Two crowded rings on a phone → no horizontal overflow.

---

### Task 1: Calculation
**Files:** Create `server/domain/astrology/{transit,synastry}.js`; Modify `aspects.js`, `chart.js`; Test `tests/server/pairedCharts.test.js`
**Interfaces:** `crossAspects(first, second, orbs)`; `computeTransitChart(input)`; `computeSynastryChart(input)`
- [ ] Tests, FAIL, implement, PASS, commit.

### Task 2: API, reports and privacy
**Files:** Create `server/services/pairedChartReport.js`; Modify `schemas`, `readingService`, `reportService`, `aiReading`, `deepInsightsService`, `pdfService`, `data/categories.js`; Test `pairedChartReport.test.js`, `createReadingSchema.test.js`, `routes.integration.test.js`
- [ ] Tests, FAIL, implement, PASS, commit.

### Task 3: Prices
**Files:** Modify `db/index.js`, `schemas`, `settingsService.js`, admin settings page, `client/lib/types.ts`
- [ ] Tests for seeding, old-format saves and price resolution, FAIL, implement, PASS, commit.

### Task 4: Interface
**Files:** Create `client/features/astrology/{BirthFields,TransitMode,SynastryMode,PairedResult}.tsx`; Modify `ChartWheel.tsx`, astrology and reading pages; Test `tests/client/e2e/paired.spec.ts`
- [ ] Browser tests, FAIL, implement, PASS, commit.

### Task 5: Verification and documentation
- [ ] All suites, screenshots, README, AGENTS, PROGRESS, spec status. Commit.
