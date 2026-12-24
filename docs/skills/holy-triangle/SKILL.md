---
name: holy-triangle
description: "Use when interpreting a Holy Triangle (past, present, future) tarot spread for Tarawing, or when changing how the site deals, shows or reports it (reading type holy_triangle)."
---

# Holy Triangle

A three-card arc from what led here to where it is heading.

## Quick reference

|  |  |
|---|---|
| Reading type | `holy_triangle` |
| Page | `/spreads?type=holy_triangle` |
| Deck | 78 tarot cards, upright or reversed |
| Cards | 3 |
| Price category | `spreads` |
| Card meanings | [tarotDeck.js](../../../server/data/tarotDeck.js) |

## Positions

| Position | Reads as |
|---|---|
| Past | What led to this |
| Present | What is active now |
| Future | Where the current pattern leads |

## How to read it

1. Read left to right as one story: cause, pressure, direction.
2. Name the change between Past and Future; that arc is the answer.
3. Present is where the querent can act, so put the advice there.
4. Several cards of one suit, or several major arcana, are worth naming as a theme.

## Common mistakes

- Presenting Future as settled.
- Reading three unrelated cards.
- Giving advice that ignores the Present card.

## Worked example

Question: "Where is this friendship going?"

| Position | Card | Reads as |
|---|---|---|
| Past | The Tower (upright) | Sudden upheaval, a foundation giving way to truth. |
| Present | Temperance (upright) | Balance, moderation, patient blending of opposites. |
| Future | The Star (upright) | Hope, renewal, quiet faith after difficulty. |

**Reading:** Something broke open (The Tower); now the work is patient blending (Temperance); that leads toward renewed hope (The Star). The turn depends on keeping the present pace, so suggest one calm, honest conversation rather than a demand for an answer.

## Reports

- Simple report: THE BIG PICTURE (which cards to start from, and major arcana, a repeated suit or reversals where there are any), then CARD BY CARD with each position and meaning, then a closing line.
- Detailed report section: HOW THE CARDS CONNECT (what the cards say about one another, without repeating their meanings); the first of the NEXT 7 DAYS actions comes from this draw.

## Developing

- Positions and card count: `SPREADS.holy_triangle` in `server/data/spreads.js`; deck: `READING_TYPES.holy_triangle` (`deck: 'tarot'`) in `server/domain/readingTypes.js`.
- Interface: `SPREAD_OPTIONS` in `client/app/(site)/spreads/page.tsx` repeats the label, count and deck name; keep them in step with the server.
- Change positions, deck or meanings in the code first, then this page in both languages.

## Shared rules

- [Card draws](../shared/card-draws.md)
- [Reports and boundaries](../shared/reports.md)
