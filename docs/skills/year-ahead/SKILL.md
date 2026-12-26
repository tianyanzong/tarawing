---
name: year-ahead
description: "Use when interpreting the twelve months ahead for Tarawing, or when changing how the site calculates, shows, shares, prices or reports them (reading type astrology_yearly)."
---

# Year ahead

When the slower planets meet a birth chart during one year, and in which months.

## Quick reference

|  |  |
|---|---|
| Reading type | `astrology_yearly` |
| Page | `/astrology?mode=yearly` |
| Price category | `forecast` (US$19 for the detailed report and US$39 for Deep Insights by default) |
| Inputs | One person, plus `transitDate` as the first day of the year (today by default). |

## What is calculated

- Mars, Jupiter, Saturn, Uranus, Neptune and Pluto against the birth Sun, Moon, Mercury, Venus, Mars, Jupiter, Saturn, Ascendant and Midheaven.
- The day each major aspect is exact, including retrograde repeats. Mars is listed only for conjunction, square and opposition.
- The day Jupiter and Saturn cross into another birth house, forward or backward (only with birth time and place).
- Without a birth time the Moon is left out: noon positions would date it wrongly.

## How to read it

1. Name the two or three themes that the slowest planets and repeated passes make.
2. Then go month by month. A month with no contact is a time to consolidate.
3. A date is when a theme is strongest, never when an event will happen.

## Reports

- Simple report: THE YEAR AT A GLANCE and the MAIN THEMES with their dates.
- Detailed report: YOUR TWELVE MONTHS, then SECONDARY PROGRESSIONS, SOLAR RETURN and LUNAR RETURN from the first day.
- Deep Insights: 1300-1700 words, month by month.

## Developing

- Calculation: `computeYearChart` in `server/domain/astrology/yearAhead.js`. Wording: `server/services/yearReport.js`. Interface: `YearMode.tsx`, `YearResult.tsx`.
- It runs in a worker thread (`yearChart` in `server/services/computeService.js`), and one address or account may ask for ten year or relationship charts in ten minutes.
- Tests: `tests/server/yearAhead.test.js`, `yearReading.integration.test.js`; browser: `tests/client/e2e/year.spec.ts`.

## Shared rules

- [Birth data and charts](../shared/charts.md)
- [Reports and boundaries](../shared/reports.md)
