---
name: seven-planets
description: "Use when interpreting the Seven Planets tarot layout for Tarawing, or when changing how the site deals, shows or reports it (reading type seven_planets)."
---

# Seven Planets Layout

Seven tarot cards, one for each classical planet's area of life. It needs no birth data and calculates no positions.

## Quick reference

|  |  |
|---|---|
| Reading type | `seven_planets` |
| Page | `/astrology?mode=seven_planets` |
| Deck | 78 tarot cards, upright or reversed |
| Cards | 7 |
| Price category | `astrology` |
| Card meanings | [tarotDeck.js](../../../server/data/tarotDeck.js) |

## Positions

| Position | Reads as |
|---|---|
| Sun — Core Self | Identity and vitality |
| Moon — Emotions | Feelings and needs |
| Mercury — Mind & Communication | Thinking and talking |
| Venus — Love & Values | Affection and worth |
| Mars — Drive & Conflict | Action and friction |
| Jupiter — Growth & Luck | Expansion and opportunity |
| Saturn — Discipline & Limits | Duty and boundaries |

## How to read it

1. Read each card inside its planet's area.
2. Group them: Sun and Moon (who you are and what you need), Mercury, Venus and Mars (how you relate and act), Jupiter and Saturn (where to grow and where to hold back).
3. With a question, begin at the planet closest to it.
4. Name the area that most needs attention and give one step for it.

## Common mistakes

- Claiming where any planet is in the sky or in the querent's chart.
- Mixing in birth data.
- Ranking the seven cards as good or bad.

## Worked example

Question: "What should I focus on this year?"

| Position | Card | Reads as |
|---|---|---|
| Jupiter — Growth & Luck | Ace of Pentacles (upright) | A solid new opportunity in money, work or health. |
| Saturn — Discipline & Limits | Four of Wands (reversed) | Unease at home or a celebration put off; the joy is quieter or private. |

Only the cards discussed are shown.

**Reading:** Growth points to a solid new opening in work, money or health, while the limit card shows unease at home or a celebration put off. Put this year's effort into one practical new start and give the home matter a calm, definite date.

## Reports

- Simple report: THE BIG PICTURE (which cards to start from, and major arcana, a repeated suit or reversals where there are any), then CARD BY CARD with each position and meaning, then a closing line.
- Detailed report section: HOW THE CARDS CONNECT (what the cards say about one another, without repeating their meanings); the first of the NEXT 7 DAYS actions comes from this draw.

## Developing

- Positions and card count: `SPREADS.seven_planets` in `server/data/spreads.js`; deck: `READING_TYPES.seven_planets` (`deck: 'tarot'`) in `server/domain/readingTypes.js`.
- Interface: the `seven_planets` tab in `client/app/(site)/astrology/page.tsx`.
- Change positions, deck or meanings in the code first, then this page in both languages.

## Shared rules

- [Card draws](../shared/card-draws.md)
- [Reports and boundaries](../shared/reports.md)
