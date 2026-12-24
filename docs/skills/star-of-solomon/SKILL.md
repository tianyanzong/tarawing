---
name: star-of-solomon
description: "Use when interpreting an eight-card Star of Solomon tarot spread for Tarawing, or when changing how the site deals, shows or reports it (reading type solomon_star)."
---

# Star of Solomon

Eight cards for deep or layered situations; give it a real question.

## Quick reference

|  |  |
|---|---|
| Reading type | `solomon_star` |
| Page | `/spreads?type=solomon_star` |
| Deck | 78 tarot cards, upright or reversed |
| Cards | 8 |
| Price category | `spreads` |
| Card meanings | [tarotDeck.js](../../../server/data/tarotDeck.js) |

## Positions

| Position | Reads as |
|---|---|
| Root Cause | Where it began |
| Present State | How it stands now |
| Hidden Influence | What is not yet seen |
| What Blocks You | The obstacle |
| What Supports You | The resource |
| Near Future | What approaches |
| Deeper Lesson | What it asks you to learn |
| Ultimate Outcome | The longer result |

## How to read it

1. Pair the cards: Root Cause with Present State; What Blocks You with What Supports You; Near Future with Ultimate Outcome.
2. Bring Hidden Influence in as the explanation for the first pair, framed as a possibility.
3. Make Deeper Lesson the thread that joins the pairs.
4. Finish with actions for the near term; the Ultimate Outcome stays open.

## Common mistakes

- Stating a Hidden Influence as a fact about another person.
- Treating Ultimate Outcome as fate.
- Writing eight separate mini-readings.

## Worked example

Question: "Why do I keep stalling on my own work?"

| Position | Card | Reads as |
|---|---|---|
| What Blocks You | The Devil (upright) | Attachment, temptation, a pattern that has become a trap. |
| What Supports You | The Magician (upright) | Willpower, resourcefulness, turning ideas into action. |
| Deeper Lesson | The Hanged Man (upright) | Surrender, a new perspective gained by pausing. |

Only the cards discussed are shown.

**Reading:** The block is a habit that has become a trap (The Devil); the support is your own resourcefulness (The Magician). The lesson (The Hanged Man) is that a deliberate pause and a new angle serve better than pushing harder.

## Reports

- Simple report: THE BIG PICTURE (which cards to start from, and major arcana, a repeated suit or reversals where there are any), then CARD BY CARD with each position and meaning, then a closing line.
- Detailed report section: HOW THE CARDS CONNECT (what the cards say about one another, without repeating their meanings); the first of the NEXT 7 DAYS actions comes from this draw.

## Developing

- Positions and card count: `SPREADS.solomon_star` in `server/data/spreads.js`; deck: `READING_TYPES.solomon_star` (`deck: 'tarot'`) in `server/domain/readingTypes.js`.
- Interface: `SPREAD_OPTIONS` in `client/app/(site)/spreads/page.tsx` repeats the label, count and deck name; keep them in step with the server.
- Change positions, deck or meanings in the code first, then this page in both languages.

## Shared rules

- [Card draws](../shared/card-draws.md)
- [Reports and boundaries](../shared/reports.md)
