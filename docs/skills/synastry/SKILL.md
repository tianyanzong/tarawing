---
name: synastry
description: "Use when interpreting synastry between two birth charts for Tarawing, or when changing how the site calculates, shows, shares or reports it (reading type astrology_synastry)."
---

# Synastry

Two birth charts compared: where they connect and whose planets fall in whose houses. No score.

## Quick reference

|  |  |
|---|---|
| Reading type | `astrology_synastry` |
| Page | `/astrology?mode=synastry` |
| Price category | `synastry` |
| Inputs | Two people: the first in the main fields with optional `name`, the second in `partner` (`birthDate` required). Names are at most 40 characters. Enter another person's details only with their permission; they are stored with the reading. |

## How to read it

1. Read the tightest cross aspects, naming whose point is whose.
2. Give contacts involving Sun, Moon, Venus, Mars and the angles more weight. Contacts between two outer planets are shared by people born around the same time.
3. Use house overlays (Sun, Moon, Venus, Mars) where the host has houses.
4. Describe patterns both people can notice and talk about, covering ease and friction.
5. Keep the two people equal; do not take a side.

## Common mistakes

- Scoring compatibility.
- Predicting whether the relationship lasts.
- Judging the absent person's character or intentions.

## Worked example

Fictional pair: Ana (15 June 1990, 14:30, Sydney) and Ben (2 November 1988, 08:15, Melbourne)

Calculated:

- Ana's Uranus conjunction Ben's Neptune (orb 0.23°)
- Ana's Midheaven trine Ben's Mars (orb 0.28°)
- Ana's Pluto square Ben's Moon (orb 0.65°)
- Ana's Sun trine Ben's Mercury (orb 0.99°)

**Reading:** The closest contact, Uranus with Neptune, is a generational one, so give it little weight. Ben's drive supports Ana's public direction (Mars trine Midheaven). Ana's Pluto square Ben's Moon can feel intense for Ben: worth naming as something to talk about. Ana's Sun trine Ben's Mercury suggests Ben can readily put into words what Ana is aiming at.

## Beyond the chart (detailed report)

- Composite chart: the midpoint of each body both charts have, and of the angles when both have them, with natal orbs. No composite houses.

## Reports

- Simple report: THE BIG PICTURE (the main contact), the three CLOSEST CONTACTS between the charts, named for each person, and WHAT LIMITS THIS READING.
- Detailed report section: SYNASTRY GUIDANCE, with COMPOSITE CHART

## Relationship report

Ticking "Relationship report" on the synastry form makes the reading type `astrology_relationship` (price category `relationship`, US$19 for the detailed report and US$39 for Deep Insights by default).

- Same synastry result, plus `timing`: exact contacts of Jupiter to Pluto with each person's Sun, Moon, Venus, Mars and Ascendant over twelve months from `transitDate` (today by default). The Moon and Ascendant need a birth time.
- The detailed report adds THE NEXT TWELVE MONTHS. Deep Insights is 1300-1700 words about both people.
- A share link leaves `timing` out.
- `pairTiming` is in `server/domain/astrology/yearAhead.js`; the wording is `pairTimingLines` in `server/services/yearReport.js`. The chart is calculated in a worker thread (`relationshipChart` in `server/services/computeService.js`).

## Developing

- Calculation: `computeSynastryChart` in `server/domain/astrology/synastry.js`; `composite.js` for the report. Interface: `SynastryMode.tsx`, `PairedResult.tsx`. Orbs: `synastry` in `orbs.js`.

## Shared rules

- [Birth data and charts](../shared/charts.md)
- [Reports and boundaries](../shared/reports.md)
