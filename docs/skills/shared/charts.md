# Birth data and chart calculation

Shared by the natal chart, transit, year ahead and synastry skills.

## Inputs for one person

| Field | Rule |
|---|---|
| `birthDate` | Required, a real calendar date, `YYYY-MM-DD`, years 1800 to 2200 (also the second person's and the transit date) |
| `birthTime` | Optional, 24-hour `HH:mm`; noon is assumed without it |
| `latitude`, `longitude` | Optional; east and north are positive |
| `timeZone` | Optional IANA name |
| `timezoneOffsetMinutes` | Optional, minutes east of UTC, -720 to 840 |

The clock time is converted with the offset if given, else the chosen zone, else the
birthplace's zone (historical daylight saving included), else it is read as UTC. A clock
time that was skipped or repeated by a clock change is flagged in `caveats`.

## What is calculated

- Sun through Pluto, apparent geocentric longitude in the tropical zodiac, within about
  1.5 arcminutes of NASA JPL and Swiss Ephemeris references.
- Chiron (1900 to 2100 only) and the mean North Node. The mean node always moves
  backwards, so its retrograde flag carries no meaning.
- Ascendant, Midheaven and houses **only when both birth time and place are given**.
- Placidus houses; whole-sign houses inside the polar circles.
- Major aspects between bodies and angles (not the node, and not angle to angle),
  tightest first.

| Aspect | Angle | Natal orb | Transit orb | Synastry orb |
|---|---|---|---|---|
| conjunction | 0° | 8° | 3° | 6° |
| sextile | 60° | 6° | 2° | 4° |
| square | 90° | 7° | 3° | 5° |
| trine | 120° | 8° | 3° | 5° |
| opposition | 180° | 8° | 3° | 6° |

## Interpreting

- State every entry of `caveats` that affects what you say. Without a birth time, say that
  the Moon is a noon position and that there is no Ascendant or house.
- Never infer or guess an Ascendant or a house.
- Read the tightest aspects first; the smaller the orb, the more weight.
- Sign wording: [zodiacTraits.js](../../../server/data/zodiacTraits.js). Planet, point and
  aspect wording: [chartThemes.js](../../../server/data/chartThemes.js).
- A chart describes tendencies and timing for reflection. It does not predict events.

## Developing

### Where it lives

| Part | Files |
|---|---|
| Time and zone | `server/domain/astrology/time.js`, `timezone.js`, `zoneLookup.js` |
| Positions | `ephemeris.js` (only user of `astronomy-engine`), `chiron.js`, `lunarNode.js` |
| Angles, houses, aspects | `angles.js`, `houses/`, `aspects.js` |
| Chart assembly | `chart.js`, `transit.js`, `synastry.js`, `composite.js`, `forecast.js`, `yearAhead.js` |
| Year charts off the main thread | `server/services/computeService.js`, `server/workers/compute.js` |
| Report text | `server/services/chartText.js`, `pairedChartReport.js`, `forecastReport.js`, `natalReport.js`, `yearReport.js`, `reportService.js` |
| Sharing | `server/services/shareService.js` |
| Interface | `client/features/astrology/`, `client/app/(site)/astrology/page.tsx` |

### Rules that must hold

- `server/domain/` is pure calculation with no I/O beyond its own data files.
- No Ascendant or houses without both birth time and place.
- Year and relationship charts are calculated in a worker thread, because each takes a large
  part of a second. What goes in and comes out must survive a structured clone. When the queue
  is full or a calculation takes over 30 seconds the visitor is asked to try again.
- Charts saved in older shapes (Sun, Moon and Ascendant only) must stay readable.
- Anything a share link returns for a chart goes through `shareService.js`: no birth
  instant and no time zone. Its preview picture names only the kind of chart.

### Known limits

- Time zone boundaries are approximate near borders.
- A shared chart's planet positions still show roughly when someone was born.
- Returns are cast for the birthplace; there are no progressed angles or composite houses.

### Tests

`tests/server/astrologyService.test.js`, `aspects.test.js`, `houses.test.js`,
`ephemeris.test.js`, `swissReference.test.js`, `timezone.test.js`,
`pairedCharts.test.js`, `pairedChartReport.test.js`, `forecast.test.js`,
`yearAhead.test.js`, `wheel.test.js`, `computeService.test.js`, `places.test.js`;
`tests/client/wheelGeometry.test.ts`; browser: `tests/client/e2e/chart.spec.ts`,
`paired.spec.ts`, `year.spec.ts`, `birthplace.spec.ts`, `sharePreview.spec.ts`.

A birthplace can be searched by city name (`server/domain/places.js`, GeoNames data, read into memory when the server starts). It only fills latitude, longitude and time zone; a chart is cast from those, as before.

The PDF of a chart reading opens with the chart wheel, drawn by `server/services/pdfWheel.js` from the stored result. It follows the page's wheel (`client/features/astrology/ChartWheel.tsx`); change both together.
