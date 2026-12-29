---
name: natal-chart
description: "Use when interpreting a natal (birth) chart for Tarawing, or when changing how the site calculates, shows, shares or reports it (reading type astrology_natal)."
---

# Natal chart

The sky at one person's birth, read as tendencies to reflect on.

## Quick reference

|  |  |
|---|---|
| Reading type | `astrology_natal` |
| Page | `/astrology?mode=natal` |
| Price category | `astrology` |
| Inputs | One person (see the shared chart page). |

## How to read it

1. Start with Sun, Moon and, if present, the Ascendant, then how the Sun and Moon elements sit together.
2. Take the three to five tightest aspects; they matter more than long lists.
3. Add planets by sign and house, personal planets before outer ones. Outer-planet signs are shared by a generation.
4. Retrograde (except the node): the theme is turned inward or revisited.
5. Tie everything to the question and end with something the person can try.

## Common mistakes

- Reading an Ascendant or house when there is none.
- Treating the noon Moon as certain.
- Reading the south or true north node: they are listed for comparison only, and the reports use the mean north node.
- Turning a tendency into a fixed trait or a diagnosis.

## Worked example

Fictional birth: 15 June 1990, 14:30, Sydney

Calculated:

- Sun Gemini, Moon Pisces, Ascendant Scorpio
- Chiron trine Ascendant (orb 0.1°)
- Jupiter trine Ascendant (orb 0.11°)
- Jupiter conjunction Chiron (orb 0.21°, applying)

**Reading:** A curious Gemini Sun works with an absorbent Pisces Moon: thought and feeling may talk past each other before they agree. The Scorpio Ascendant gives an intense first impression. Jupiter trine the Ascendant, almost exact, suggests growth comes readily when the person shows up as they are; Jupiter with Chiron, still closing at birth, suggests an old sore spot can increasingly become something offered to others. An aspect to an angle has no phase in a birth chart, so nothing is said about it.

## Beyond the chart (detailed report)

- Secondary progressions: one day after birth for each year of life; only progressed Sun to Mars, contacts within 1°.
- Solar and lunar returns: need exact birth time and place, cast for the birthplace.
- These run from the date the report is generated.

## Reports

- Simple report: Sun, Moon and Ascendant signs, how Sun and Moon fit together, the three CLOSEST ASPECTS, and WHAT LIMITS THIS READING (for example a missing birth time or place).
- Detailed report section: CHART-POINT GUIDANCE, with SECONDARY PROGRESSIONS, SOLAR RETURN and LUNAR RETURN

## Developing

- Calculation: `computeNatalChart` in `server/domain/astrology/chart.js`. Interface: `client/features/astrology/NatalMode.tsx`.

## Shared rules

- [Birth data and charts](../shared/charts.md)
- [Reports and boundaries](../shared/reports.md)
