---
name: lenormand-pair
description: "Use when interpreting a two-card Lenormand Pair for Tarawing, or when changing how the site deals, shows or reports it (reading type lenormand_pair)."
---

# Lenormand Pair

Two cards read as one phrase: a subject and what changes it.

## Quick reference

|  |  |
|---|---|
| Reading type | `lenormand_pair` |
| Page | `/spreads?type=lenormand_pair` |
| Deck | 36 Lenormand cards, no reversals |
| Cards | 2 |
| Price category | `spreads` |
| Card meanings | [lenormandDeck.js](../../../server/data/lenormandDeck.js) |

## Positions

| Position | Reads as |
|---|---|
| Subject | What the matter is |
| Modifier | How it is coloured or changed |

## How to read it

1. Read the first card as a noun and the second as the word that describes it.
2. Make one sentence from the pair before explaining either card alone.
3. Stay concrete: messages, places, people, money, delays. Avoid long psychological readings.
4. Man and Woman may stand for the querent or another person; say which you assume, or leave it open.

## Common mistakes

- Swapping the order of the cards.
- Using reversals: this deck has none.
- Treating the second card as an outcome; it is the modifier.

## Worked example

Question: "What is happening with my application?"

| Position | Card | Reads as |
|---|---|---|
| Subject | Ship | Travel, distance, movement away from home. |
| Modifier | Letter | A document, message, or piece of written news. |

**Reading:** Ship is movement or distance and Letter turns it into paperwork: something moving through documents, perhaps over a distance. Check what has been sent, what is awaited and where it has to travel.

## Reports

- Simple report: THE BIG PICTURE (which cards to start from and, for the Lenormand pair, the two cards as one phrase, and major arcana, a repeated suit or reversals where there are any), then CARD BY CARD with each position and meaning, then a closing line.
- Detailed report section: HOW THE CARDS CONNECT (what the cards say about one another, without repeating their meanings); the first of the NEXT 7 DAYS actions comes from this draw.

## Developing

- Positions and card count: `SPREADS.lenormand_pair` in `server/data/spreads.js`; deck: `READING_TYPES.lenormand_pair` (`deck: 'lenormand'`) in `server/domain/readingTypes.js`.
- Interface: `SPREAD_OPTIONS` in `client/app/(site)/spreads/page.tsx` repeats the label, count and deck name; keep them in step with the server.
- Change positions, deck or meanings in the code first, then this page in both languages.

## Shared rules

- [Card draws](../shared/card-draws.md)
- [Reports and boundaries](../shared/reports.md)
