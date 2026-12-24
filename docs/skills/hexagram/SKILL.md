---
name: hexagram
description: "Use when interpreting a seven-card Hexagram tarot spread for Tarawing, or when changing how the site deals, shows or reports it (reading type hexagram)."
---

# Hexagram Spread

Seven cards that look at one problem from every side.

## Quick reference

|  |  |
|---|---|
| Reading type | `hexagram` |
| Page | `/spreads?type=hexagram` |
| Deck | 78 tarot cards, upright or reversed |
| Cards | 7 |
| Price category | `spreads` |
| Card meanings | [tarotDeck.js](../../../server/data/tarotDeck.js) |

## Positions

| Position | Reads as |
|---|---|
| Past | What led to this |
| Present | The state now |
| Future | What is coming next |
| Internal Influence | What is at work inside the querent |
| External Influence | What acts from outside |
| Advice | What to do |
| Likely Outcome | Where it heads if followed |

## How to read it

1. Read the time line first: Past, Present, Future.
2. Compare Internal Influence with External Influence: say which has more room to change.
3. Turn Advice into one or two actions, tied to the influences.
4. Close with Likely Outcome, and note any tension between it and Future.

## Common mistakes

- Listing seven meanings without connecting them.
- Letting Likely Outcome override Advice.
- Using it for a vague question; ask for one concrete problem.

## Worked example

Question: "Should I take on the team lead role?"

| Position | Card | Reads as |
|---|---|---|
| Internal Influence | Strength (reversed) | Self-doubt, insecurity, forcing an outcome. |
| External Influence | The Emperor (upright) | Structure, authority, discipline that builds something lasting. |
| Advice | The Hermit (upright) | Introspection, solitude, seeking inner guidance. |

Only the cards discussed are shown.

**Reading:** Inside, Strength reversed shows self-doubt; outside, The Emperor offers structure and authority. The Hermit advises quiet reflection first: write down what the role asks and which support you need before answering.

## Reports

- Simple report: THE BIG PICTURE (which cards to start from, and major arcana, a repeated suit or reversals where there are any), then CARD BY CARD with each position and meaning, then a closing line.
- Detailed report section: HOW THE CARDS CONNECT (what the cards say about one another, without repeating their meanings); the first of the NEXT 7 DAYS actions comes from this draw.

## Developing

- Positions and card count: `SPREADS.hexagram` in `server/data/spreads.js`; deck: `READING_TYPES.hexagram` (`deck: 'tarot'`) in `server/domain/readingTypes.js`.
- Interface: `SPREAD_OPTIONS` in `client/app/(site)/spreads/page.tsx` repeats the label, count and deck name; keep them in step with the server.
- Change positions, deck or meanings in the code first, then this page in both languages.

## Shared rules

- [Card draws](../shared/card-draws.md)
- [Reports and boundaries](../shared/reports.md)
