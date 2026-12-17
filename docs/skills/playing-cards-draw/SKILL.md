---
name: playing-cards-draw
description: "Use when interpreting a single playing card (cartomancy) draw for Tarawing, or when changing how the site draws, shows or reports it (reading type playing_cards)."
---

# Playing card single draw

One card from a 52-card pack: quick and practical.

## Quick reference

|  |  |
|---|---|
| Reading type | `playing_cards` |
| Page | `/tarot?deck=playing_cards` |
| Deck | 52 playing cards, no reversals |
| Cards | 1 |
| Price category | `tarot` |
| Card meanings | [playingCardsDeck.js](../../../server/data/playingCardsDeck.js) |

## Positions

| Position | Reads as |
|---|---|
| Draw | The central lens for the question |

## How to read it

1. The suit gives the area: Hearts love and relationships, Diamonds money and material matters, Clubs work, ambition and communication, Spades challenge, effort and hard truth.
2. The rank gives the movement, from a fresh start (A) to completion (10); J, Q and K are influences or ways of acting.
3. Combine them in one or two plain sentences about the question, then give one practical step.
4. There are no reversed cards in this method.

## Common mistakes

- Importing tarot meanings or reversals.
- Treating Spades as bad news: they mark effort and honesty.
- Reading J, Q or K as a specific named person.

## Worked example

Question: "How will the new budget go?"

| Position | Card | Reads as |
|---|---|---|
| Draw | 9 of Diamonds | A welcome surprise or gain in money matters. |

**Reading:** Diamonds put this squarely in money matters and this nine brings a welcome surprise or gain. The budget may go better than feared, so check the figures before counting on it. This is reflection, not financial advice.

## Reports

- Simple report: THE BIG PICTURE (which cards to start from, and major arcana, a repeated suit or reversals where there are any), then CARD BY CARD with each position and meaning, then a closing line.
- Detailed report section: HOW THE CARDS CONNECT (what the cards say about one another, without repeating their meanings); the first of the NEXT 7 DAYS actions comes from this draw.

## Developing

- A single card: `computeResult` in `readingService.js` draws one card from `playing_cards` into the position `Draw`.
- Interface: `DECKS` in `client/app/(site)/tarot/page.tsx`.
- Change positions, deck or meanings in the code first, then this page in both languages.

## Shared rules

- [Card draws](../shared/card-draws.md)
- [Reports and boundaries](../shared/reports.md)
