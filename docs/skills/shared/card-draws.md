# Card draws

Shared by every skill that deals cards.

## Interpreting

1. Read the question first. Without one, read the draw as "what should I understand right now?".
2. Read the position before the card: the position says what the card is about.
3. Quote the card's meaning from the deck data, then apply it to the question. Do not
   replace it with a different tradition's meaning in the same reading.
4. Connect the cards into one account. A list of separate meanings is not a reading.
5. Reversed (tarot only): read the theme as delayed, turned inward or blocked, not as
   its opposite.
6. A draw is a prompt for reflection. Do not offer a redraw because a card is unwelcome,
   and do not present an outcome as fixed.

## Developing

### How a draw works

1. The page sends `POST /api/readings` with `type`, an optional `question`, an optional
   `entropy` (64 hex characters, SHA-256 of the visitor's gesture) and a `requestId`. A
   question that reads as a crisis stops here: nothing is drawn or stored.
2. [readingService.js](../../../server/services/readingService.js) calls
   [cardService.js](../../../server/services/cardService.js).
3. [domain/shuffle](../../../server/domain/shuffle/index.js) builds the seed as
   `HMAC-SHA256(32 server bytes, entropy)`, streams `HMAC-SHA256(seed, counter)`, and runs
   Fisher-Yates with rejection sampling. Tarot reversals are coin flips from the same stream.
4. The result is stored as `resultBasic.cards`: a list of `{ position, positionIndex,
   positionMeaning, cardId, isReversed, card }`; older readings have only `position` and `card`.
   Single draws also store `deck`; layouts store `spread`, `label` and `deck`.
5. The seed is stored apart, in `readings.draw_proof`, and answered as `drawProof` once the
   cards are dealt.

### Rules that must hold

- Card order comes only from `domain/shuffle`, one shuffler per reading. Never
  `Math.random()`.
- The client never supplies cards or chooses a layout's deck.
- `entropy` is used once and never stored. Drawing works without it.
- The seed goes to whoever may open the reading, never into `resultBasic`, a share link or an
  admin answer. Repeating the draw shows that the cards fit the seed, not how the seed was
  chosen; do not claim more.
- The gesture adds participation. Do not describe it as making the draw more random.
- Drawing needs no account. One address or account may ask for 30 readings in ten minutes.
- Sending the same `requestId` again gives the stored reading, not new cards, and only to the
  person who drew it. Keep that when changing how a page asks.
- A draw whose answer was lost keeps its number in the tab (`draws` in `client/state/reducer.ts`),
  so the same question asked again after a reload gives the same cards. Signing out or closing the
  tab forgets it.
- A share link and its preview picture show the cards, never the question.

### Client

- Ritual and gesture digest: `client/features/draw/` (`ShuffleRitual`, `useDrawEntropy`,
  `entropy/collector.ts`). The ritual is hidden where Web Crypto is unavailable.
- Cards: `features/draw/components/CardDisplay.tsx`. Art downloads per deck through
  `features/draw/art/load.ts`; `client/lib/readingTypes.ts` names each type's deck.
- Repeating a draw: `features/draw/proof/replay.ts` and `components/DrawProofPanel.tsx`.
- Drawing: `features/draw/useCardDraw.ts` and `components/CardDrawPanel.tsx`, used by every page that deals cards.
- Requests and tab memory: `features/readings/useReadingRequest.ts`, `drawNumber.ts` beside it, `client/state/`.
- Preview picture of a share link: `features/share/SharePreview.tsx`, with the card art of `server/assets/cards/`.

### Adding a new layout

1. `server/data/spreads.js` (label, card count, positions).
2. `server/domain/readingTypes.js` (name, price category, deck) and its copy
   `client/lib/readingTypes.ts`; `tests/client/readingTypes.test.ts` compares them.
3. Report wording: a sentence for each new position name in `server/data/spreadText.js`,
   and the layout's central pattern and closing line in `server/services/cardReport.js`.
4. `SPREAD_OPTIONS` in
   `client/app/(site)/spreads/page.tsx`.
5. Tests, and a skill in `docs/skills/` in both languages.

### Tests

`tests/server/spreads.test.js`, `shuffle.test.js`, `createReadingSchema.test.js`,
`reportService.test.js`, `cardMeanings.test.js`, `reliability.integration.test.js` (a
repeated draw); `tests/client/entropy.test.ts`, `cardArt.test.ts`,
`deckArt.test.ts`, `drawNumber.test.ts`; browser: `tests/client/e2e/draw.spec.ts`,
`reliability.spec.ts`, `sharePreview.spec.ts`.
