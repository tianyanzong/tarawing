---
name: tarot-draw
description: "Use when interpreting a single tarot card draw for Tarawing, or when changing how the site draws, shows or reports it (reading type tarot)."
---

# Tarot single card

One card as the central lens on one question.

## Quick reference

|  |  |
|---|---|
| Reading type | `tarot` |
| Page | `/tarot?deck=tarot` |
| Deck | 78 tarot cards, upright or reversed |
| Cards | 1 |
| Price category | `tarot` |
| Card meanings | [tarotDeck.js](../../../server/data/tarotDeck.js) |

## Positions

| Position | Reads as |
|---|---|
| Draw | The central lens for the question |

## How to read it

1. Name the card and say whether it is upright or reversed.
2. Quote its meaning, then say what that theme looks like in the question asked.
3. Major arcana (22 cards) point to larger themes; minor arcana (56) to everyday matters. Suits: Wands drive, Cups feeling, Swords thought and conflict, Pentacles work and resources.
4. End with one concrete thing to notice or do. One card cannot carry a timeline or a verdict.

## Common mistakes

- Reading a reversed card as simply the opposite meaning.
- Answering yes or no as a fact.
- Pulling a "clarifier" card: the site draws exactly one.

## Worked example

Question: "Will I get the job offer next week?"

| Position | Card | Reads as |
|---|---|---|
| Draw | The Star (upright) | Hope, renewal, quiet faith after difficulty. |

**Reading:** The Star upright speaks of hope and renewal after difficulty. It supports staying open and steady rather than bracing for the worst, but it does not say the offer will come. A useful step this week: decide what you will do on Friday in either case.

## Reports

- Simple report: THE BIG PICTURE (which cards to start from, and major arcana, a repeated suit or reversals where there are any), then CARD BY CARD with each position and meaning, then a closing line.
- Detailed report section: HOW THE CARDS CONNECT (what the cards say about one another, without repeating their meanings); the first of the NEXT 7 DAYS actions comes from this draw.

## Developing

- A single card: `computeResult` in `readingService.js` draws one card from `tarot` into the position `Draw`.
- Interface: `DECKS` in `client/app/(site)/tarot/page.tsx`.
- Change positions, deck or meanings in the code first, then this page in both languages.

## Shared rules

- [Card draws](../shared/card-draws.md)
- [Reports and boundaries](../shared/reports.md)
