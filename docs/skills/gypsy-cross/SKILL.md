---
name: gypsy-cross
description: "Use when interpreting a five-card Gypsy Cross playing-card spread for Tarawing, or when changing how the site deals, shows or reports it (reading type gypsy_cross)."
---

# Gypsy Cross

Five cards from a 36-card pack (2 to 5 removed): helps, hindrances, foundation and outcome. Suited to blockages in relationships.

## Quick reference

|  |  |
|---|---|
| Reading type | `gypsy_cross` |
| Page | `/spreads?type=gypsy_cross` |
| Deck | 36 playing cards (2 to 5 removed), no reversals |
| Cards | 5 |
| Price category | `spreads` |
| Card meanings | [playingCardsDeck.js](../../../server/data/playingCardsDeck.js) |

## Positions

| Position | Reads as |
|---|---|
| The Querent | The person asking, as they stand now |
| What Helps | Support that can be used |
| What Hinders | The obstacle, possibly hidden |
| The Foundation | What the situation rests on |
| The Outcome | Where it heads as things stand |

## How to read it

1. Start with The Querent, then The Foundation beneath them.
2. Weigh What Helps against What Hinders; this pair is the heart of the spread.
3. Read The Outcome as what follows if that balance does not change, and say what could change it.
4. Count suits: many of one suit shows which area dominates. No reversals.

## Common mistakes

- Dealing from a full 52-card pack or including 2 to 5.
- Blaming another person for What Hinders.
- Reading The Outcome without the helping and hindering cards.

## Worked example

Question: "Why do we keep arguing?"

| Position | Card | Reads as |
|---|---|---|
| The Querent | 7 of Hearts | Points to a test of patience within love and relationships. |
| What Helps | K of Clubs | Points to an authoritative, mature influence steering work, ambition, and communication. |
| What Hinders | 10 of Spades | Points to completion or a full cycle in challenge, effort, and hard truth. |

Only the cards discussed are shown.

**Reading:** Patience in love is being tested (7 of Hearts). A steady, experienced voice on how you communicate can help (K of Clubs), while a long cycle of effort or hard truth weighs against you (10 of Spades).

## Reports

- Simple report: Each card with its position and meaning, then a closing line.
- Detailed report section: CARD-BY-CARD GUIDANCE

## Developing

- Positions and card count: `SPREADS.gypsy_cross` in `server/data/spreads.js`; deck: `SPREAD_DECK.gypsy_cross = 'playing_cards_36'` in `cardService.js`.
- Interface: `SPREAD_OPTIONS` in `client/app/(site)/spreads/page.tsx` repeats the label, count and deck name; keep them in step with the server.
- Change positions, deck or meanings in the code first, then this page in both languages.

## Shared rules

- [Card draws](../shared/card-draws.md)
- [Reports and boundaries](../shared/reports.md)
