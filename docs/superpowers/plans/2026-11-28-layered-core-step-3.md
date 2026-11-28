# Step 3: Planets, houses, aspects and chart wheel — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compute Sun–Pluto, Placidus houses and major aspects on the server and show them as tables and a chart wheel.

**Architecture:** Pure modules in `server/domain/astrology/`, positions from `astronomy-engine`. `services/astrologyService.js` stays as the entry point. The client draws from the stored result in `client/features/astrology/`.

**Tech Stack:** `astronomy-engine` 2.1 (MIT, server only), inline SVG. No other new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-28-layered-core-refactor-design.md`

## Global Constraints

- Apparent geocentric true-ecliptic longitude of date, Sun through Pluto.
- Ascendant, Midheaven and houses only when both birth time and location are given; never from an assumed noon.
- Placidus by semi-arc iteration; whole sign when `|latitude| >= 90 - obliquity`, stated in the result.
- In the polar fallback the Ascendant is the horizon point in the half following the Midheaven.
- Aspects between planets: conjunction 8°, sextile 6°, square 7°, trine 8°, opposition 8°.
- Records saved before this step keep their old shape and still open, without a wheel.
- Colors only through CSS variables; wheel identity never by color alone; a table carries the same data.

## Result shape

```
{ utcDate, sun, moon,                       // { sign, degreeInSign, longitude, precisionNote? }
  ascendant, midheaven,                     // same, or null
  planets: [{ body, sign, degreeInSign, longitude, house }],   // house null without houses
  houses: null | { system: 'placidus' | 'whole_sign', cusps: [{ house, sign, degreeInSign, longitude }] },
  aspects: [{ a, b, type, orb }],
  caveats: [string] }
```

## Review Focus

- Birth latitude inside the polar circle → whole-sign houses with an explanation, never NaN or an endless loop.
- No birth time → no angles or houses, planets still listed, a note that the Moon assumes noon.
- A house spanning 0° Aries → planets assigned correctly.
- Planets bunched together on the wheel → glyphs stay separate, markers stay at the true degree.
- An old stored chart on the reading page and in reports → opens without errors.

---

### Task 1: Planets and aspects

**Files:** Create `server/domain/astrology/{zodiac,time,ephemeris,aspects}.js`; Test `tests/server/ephemeris.test.js`, `tests/server/aspects.test.js`; Modify `tests/server/layering.test.js` (allow `astronomy-engine` in `ephemeris.js` only)

**Interfaces:** `norm360(x)`, `signFromLongitude(lon)`, `ZODIAC`; `toUtcDate({birthDate,birthTime,timezoneOffsetMinutes}): Date`; `BODIES`, `planetLongitudes(date): [{body,longitude}]`, `skyFrame(date): {siderealDeg, obliquity}`; `findAspects(planets): [{a,b,type,orb}]`

- [x] Tests against JPL Horizons values (tolerance 0.025°), orb edges, wrap at 0°. FAIL, implement, PASS, commit.

### Task 2: Angles and houses

**Files:** Create `server/domain/astrology/angles.js`, `houses/{placidus,wholeSign,index}.js`; Test `tests/server/houses.test.js`

**Interfaces:** `chartAngles({ramc, latitude, obliquity}): {ascendant, midheaven}`; `houseCusps({ramc, latitude, obliquity}): {system, cusps: number[12]}`; `houseOf(longitude, cusps): 1..12`

- [x] Tests: each Placidus cusp sits at its third of the semi-arc; equator gives equal right-ascension steps; opposite cusps; polar fallback; Ascendant side. FAIL, implement, PASS, commit.

### Task 3: Chart, reports and prompts

**Files:** Create `server/domain/astrology/chart.js`; Modify `server/services/{astrologyService,reportService,aiReading}.js`; Test `tests/server/astrologyService.test.js`, `reportService.test.js`, `aiReading.test.js`

- [x] Tests: result shape, null angles without time or place, report and prompt list planets, houses and aspects, old shape still reports. FAIL, implement, PASS, commit.

### Task 4: Tables and wheel

**Files:** Create `client/features/astrology/{wheelGeometry.ts,ChartWheel.tsx,ChartTables.tsx,ChartResult.tsx}`; Modify `client/lib/types.ts`, the astrology and reading pages, `globals.css`; Test `tests/client/wheelGeometry.test.ts`, `tests/client/e2e/chart.spec.ts`

**Interfaces:** `pointAt(longitude, anchor, radius, centre): {x,y}`; `spreadLabels(longitudes, minGap): number[]`

- [x] Geometry tests, then browser tests (full chart, no birth time, old record, phone width). FAIL, implement, PASS, commit.

### Task 5: Documentation and verification

- [x] Full suites, screenshots, `README.md`, `AGENTS.md`, `docs/PROGRESS.md`, spec status. Commit.
