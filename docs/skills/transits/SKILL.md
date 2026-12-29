---
name: transits
description: "Use when interpreting transits to a birth chart for Tarawing, or when changing how the site calculates, shows, shares or reports them (reading type astrology_transit)."
---

# Transits

The sky on a chosen date against a birth chart: what is close now.

## Quick reference

|  |  |
|---|---|
| Reading type | `astrology_transit` |
| Page | `/astrology?mode=transit` |
| Price category | `transit` |
| Inputs | One person, plus `transitDate` (the page fills in today; the server defaults to today in UTC) and `transitTime` (noon by default), read in the birth time zone or offset with that date's daylight saving. |

## How to read it

1. Name the date. Everything you say belongs to it.
2. Read the tightest aspects first, as "transiting X to natal Y".
3. Weigh duration: Saturn, Uranus, Neptune and Pluto describe weeks to months; Sun, Mercury, Venus and Mars days; the Moon hours, so it depends on the time used.
4. Where there are houses, say which natal house the slower bodies are passing through.
5. Offer how to meet the theme, never what will happen.

## Common mistakes

- Giving a Moon transit the weight of an outer-planet transit.
- Predicting an event for the date.
- Reading transiting houses without exact birth time and place.

## Worked example

The same fictional birth, transits at noon on 1 December 2026

Calculated:

- Transiting Saturn square natal Uranus (orb 0.16°, separating)
- Transiting Moon square natal Mercury (orb 0.99°, separating)
- Transiting Pluto trine natal Mercury (orb 1.6°, applying)

**Reading:** On this date the closest and slowest theme is Saturn square Uranus: structure presses against the need for room, so adjust one commitment rather than break it. It is separating, but Saturn is retrograde and about to turn direct: it is exact again in late December, so do not call the theme over. Pluto trine Mercury is applying, still building, and supports saying something that has depth. The Moon square Mercury lasts hours; mention it lightly or not at all.

## Beyond the chart (detailed report)

- Progressions and returns are the same as for a natal chart, but look from the transit date.
- With no close aspect, say so: the site reads that as a time to act from one's own priorities.

## Reports

- Simple report: THE BIG PICTURE (the main contact), the three CLOSEST CONTACTS, and WHAT LIMITS THIS READING.
- Detailed report section: TRANSIT GUIDANCE, with SECONDARY PROGRESSIONS, SOLAR RETURN and LUNAR RETURN from the transit date

## Developing

- Calculation: `computeTransitChart` in `server/domain/astrology/transit.js`. Interface: `TransitMode.tsx`, `PairedResult.tsx`. Orbs: `transit` in `orbs.js`.

## Shared rules

- [Birth data and charts](../shared/charts.md)
- [Reports and boundaries](../shared/reports.md)
