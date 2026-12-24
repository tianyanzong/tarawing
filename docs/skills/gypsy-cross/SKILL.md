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
| The Querent | 7 of Hearts | Indecision of the heart; hopes need testing. |
| What Helps | King of Clubs | Skilled, dependable leadership in work. |
| What Hinders | 10 of Spades | A heavy burden or restriction at the end of a cycle. |

Only the cards discussed are shown.

**Reading:** Hopes in love are being tested (7 of Hearts). Steady, experienced handling of the practical side can help (King of Clubs), while a heavy load at the end of a cycle weighs against you (10 of Spades).

## Reports

- Simple report: THE BIG PICTURE (which cards to start from, and major arcana, a repeated suit or reversals where there are any), then CARD BY CARD with each position and meaning, then a closing line.
- Detailed report section: HOW THE CARDS CONNECT (what the cards say about one another, without repeating their meanings); the first of the NEXT 7 DAYS actions comes from this draw.

## Developing

- Positions and card count: `SPREADS.gypsy_cross` in `server/data/spreads.js`; deck: `READING_TYPES.gypsy_cross` (`deck: 'playing_cards_36'`) in `server/domain/readingTypes.js`.
- Interface: `SPREAD_OPTIONS` in `client/app/(site)/spreads/page.tsx` repeats the label, count and deck name; keep them in step with the server.
- Change positions, deck or meanings in the code first, then this page in both languages.

## Shared rules

- [Card draws](../shared/card-draws.md)
- [Reports and boundaries](../shared/reports.md)
