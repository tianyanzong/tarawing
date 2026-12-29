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

Before 1972 Node gives some countries the history of a neighbour (the Netherlands that of
Belgium, Sweden that of Germany); `data/historicalZones.json` corrects those zones. Two more
questions are put in `caveats` when a birth time is given: a birthplace on `Asia/Urumqi`
(many records there use Beijing time), and coordinates without a chosen zone within about
25 km of a zone whose clocks showed another time that day.

## What is calculated

- Sun through Pluto and Chiron, apparent geocentric longitude in the tropical zodiac, from a table of
  NASA JPL's DE441, within an arcsecond of it from 1800 to 2200.
- The mean North Node. It always moves
  backwards, so its retrograde flag carries no meaning.
- `nodes`: the mean north and south nodes and, for comparison, the true north node, up to
  2° away. Reports, houses and aspects never use the south or the true node.
- Ascendant, Midheaven and houses **only when both birth time and place are given**.
- Placidus houses; whole-sign houses inside the polar circles (beyond about 66.56°), marked
  by `houses.houseSystemFallback: true`. Older charts lack the mark: `system` tells the same.
- Major aspects between bodies and angles (not the node, and not angle to angle),
  tightest first.

| Aspect | Angle | Transit orb | Synastry orb |
|---|---|---|---|
| conjunction | 0° | 3° | 6° |
| sextile | 60° | 2° | 4° |
| square | 90° | 3° | 5° |
| trine | 120° | 3° | 5° |
| opposition | 180° | 3° | 6° |

In a birth chart, and in returns and composite charts, the orb depends on the bodies:

| Aspect | Sun, Moon | Mercury, Venus, Mars | Jupiter, Saturn | Uranus, Neptune, Pluto, Chiron | Ascendant, Midheaven |
|---|---|---|---|---|---|
| conjunction, opposition | 8° | 7° | 6° | 5° | 6° |
| trine | 8° | 6° | 6° | 5° | 5° |
| square | 7° | 6° | 6° | 5° | 5° |
| sextile | 5° | 4° | 4° | 3° | 3° |

Progressions use 1° for every aspect. All orbs are data in `server/domain/astrology/orbs.js`:
each aspect has one for each group of bodies, and transits, synastry and progressions use the
same for every group. Of two bodies the wider orb counts, and a separating aspect can be held to a share of it (now the whole).

`phase` is `applying` while the orb is shrinking and `separating` while it grows, from both
bodies' motion at that moment, retrograde included. It is `null`:

- for an angle inside one birth chart, and in synastry and composite charts, whose two halves
  belong to different moments;
- when the birth or transit time is missing, or its zone unknown, and the start, middle and
  end of what the moment may be do not agree.

In a transit or a progression the birth chart stands still, so its angles have a phase too.
Charts saved before it existed have no `phase`.

## Interpreting

- State every entry of `caveats` that affects what you say. Without a birth time, say that
  the Moon is a noon position and that there is no Ascendant or house.
- Never infer or guess an Ascendant or a house.
- Read the tightest aspects first; the smaller the orb, the more weight.
- An applying contact is still building, a separating one is easing. A planet that turns
  retrograde may never reach an applying aspect, so do not promise that it will; one that turns
  direct again can come back to a separating one, so do not call that over. With no
  `phase`, say nothing about it.
- Sign wording: [zodiacTraits.js](../../../server/data/zodiacTraits.js). Planet, point and
  aspect wording: [chartThemes.js](../../../server/data/chartThemes.js).
- A chart describes tendencies and timing for reflection. It does not predict events.

## Developing

### Where it lives

| Part | Files |
|---|---|
| Time and zone | `server/domain/astrology/time.js`, `timezone.js`, `historicalOffsets.js`, `zoneLookup.js`; data from `scripts/build-historical-zones.mjs` |
| Positions | `ephemerisTable.js` (the JPL table; data from `scripts/build-ephemeris.mjs`), `ephemeris.js` (only user of `astronomy-engine`: Earth's rotation, the Moon's orbit, dates beyond the table), `deltaT.js`, `lunarNode.js` |
| Angles, houses, aspects | `angles.js`, `houses/`, `aspects.js`, `orbs.js` |
| Chart assembly | `chart.js`, `transit.js`, `synastry.js`, `composite.js`, `forecast.js`, `yearAhead.js` |
| Year charts off the main thread | `server/services/computeService.js`, `server/workers/compute.js` |
| Report text | `server/services/chartText.js`, `pairedChartReport.js`, `forecastReport.js`, `natalReport.js`, `yearReport.js`, `reportService.js` |
| Sharing | `server/services/shareService.js` |
| Interface | `client/features/astrology/`, `client/app/(site)/astrology/page.tsx` |

### Rules that must hold

- `server/domain/` is pure calculation with no I/O beyond its own data files.
- No Ascendant or houses without both birth time and place.
- Year and relationship charts are calculated in a worker thread, because each can take up to
  a tenth of a second. What goes in and comes out must survive a structured clone. When the queue
  is full or a calculation takes over 30 seconds the visitor is asked to try again.
- `longitude` is stored with six decimals and is what later calculations start from;
  `degreeInSign` has two and is only for showing.
- Charts saved in older shapes (Sun, Moon and Ascendant only) must stay readable.
- Anything a share link returns for a chart goes through `shareService.js`: no birth
  instant and no time zone. Its preview picture names only the kind of chart.

### Known limits

- Beyond the table (before late 1799, after the first days of 2202) positions come from
  `astronomy-engine`, up to about 30 arcseconds off. Beside the Sun, where its gravity bends
  a planet's light abruptly, the table is off by up to 0.9 arcseconds.
- Chiron's orbit is itself known less well: JPL's own uncertainty is up to about 2 arcseconds
  around 1800 and under 1 since 1900.
- A saved chart is not recalculated: it keeps the aspects and orbs it was cast with.
- Birth times are known to the minute at best: a minute is about 15 arcminutes of the
  Ascendant and 33 arcseconds of the Moon.
- Time zone boundaries are approximate near borders; the 25 km warning finds about two
  thirds of the listed cities that would get another time.
- The tz project itself calls the history before 1970 less reliable.
- A shared chart's planet positions still show roughly when someone was born.
- Returns are cast for the birthplace; there are no progressed angles or composite houses.

### Tests

`tests/server/astrologyService.test.js`, `aspects.test.js`, `houses.test.js`,
`ephemeris.test.js`, `deltaT.test.js`, `swissReference.test.js`, `timezone.test.js`,
`pairedCharts.test.js`, `pairedChartReport.test.js`, `forecast.test.js`,
`yearAhead.test.js`, `wheel.test.js`, `computeService.test.js`, `places.test.js`;
`tests/client/wheelGeometry.test.ts`; browser: `tests/client/e2e/chart.spec.ts`,
`paired.spec.ts`, `year.spec.ts`, `birthplace.spec.ts`, `sharePreview.spec.ts`.

A birthplace can be searched by city name (`server/domain/places.js`, GeoNames data, read into memory when the server starts). It only fills latitude, longitude and time zone; a chart is cast from those, as before.

The PDF of a chart reading opens with the chart wheel, drawn by `server/services/pdfWheel.js` from the stored result. It follows the page's wheel (`client/features/astrology/ChartWheel.tsx`); change both together.
