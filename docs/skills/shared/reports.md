# Reports and boundaries

Shared by every skill.

## Three stages

| Stage | Written by | Access |
|---|---|---|
| Simple report | Fixed rules, no AI | Free; shown without an account, saved when signed in |
| Detailed report | Fixed rules, no AI | Signed in; can be opened before payment and stays marked unpaid |
| Deep Insights | AI provider or an admin | Verified detailed payment, then its own verified payment |

Prices are per category and set in Admin settings. A share link only ever shows the draw
or chart and the simple report.

## Detailed report layout

1. DIRECT RESPONSE
2. CENTRAL PATTERN
3. The method's own section (each skill names it)
4. PRACTICAL GUIDANCE
5. NEXT 7 DAYS (three actions)
6. QUESTIONS TO REFLECT ON
7. IMPORTANT BOUNDARY

The question picks a focus by English keyword, checked in this order: wellbeing,
relationships, career, money, transition, decision, otherwise general. The focus sets the
practical guidance and actions.

## Writing a Deep Insights report

- Roughly 700 to 900 words.
- Begin with a direct answer to the question, then the central pattern, the main choices,
  a seven-day plan and several reflective questions.
- Deepen the detailed report; do not repeat it line by line.
- Be specific to the question and to these cards or chart points. Warm, grounded language.
- Separate insight from certainty.
- Return only the report.
- The PDF can print Latin, Chinese, Japanese, Greek and Cyrillic text. Leave out emoji
  and other scripts, such as Korean or Arabic: they come out blank.

## Boundaries

- No medical, legal or financial advice, and no diagnosis of any health condition.
- No promise that anything will happen.
- For health, legal or high-stakes money matters, recommend a qualified professional.
- The detailed report closes with: "This is reflective guidance, not a prediction,
  diagnosis, legal opinion, or financial instruction. You remain responsible for choices
  that affect your health, money, relationships, and legal obligations."

## Developing

| Part | Files in `server/services/` |
|---|---|
| Simple and detailed text, AI prompt | `reportService.js` |
| Card wording by position | `cardReport.js`, with `server/data/spreadText.js` |
| Provider calls and fallback order | `aiReading.js` |
| When Deep Insights is generated or queued | `deepInsightsService.js` |
| Payment states | `reportFlowService.js` |
| PDF | `pdfService.js`, with the font in `server/assets/fonts/` |

- Reports already stored on a reading are not rewritten when the wording changes.
- Card reports are worded by position name, never by card order: each position has its
  own sentence, and each layout its own central pattern and closing line. Only Holy
  Triangle and Hexagram describe movement through time. A position the code does not
  know, or a layout missing one, gets neutral wording.
- The AI request allows 4000 output tokens and 55 seconds per provider. A reply stopped
  at the token limit counts as a failed provider, so a cut-off report is never saved.
- After a verified payment the report is written in the background and saved only if
  the reading still has none. Until then the order stays in the admin queue.
- Admin generation by hand waits for the answer. If a second provider has to be tried,
  the proxy may show an error although the report is saved.
- PDF text with any character the built-in fonts lack is set in Noto Sans SC, which is
  regular weight only and slower to render. The footer stays on the report's last page,
  for the built-in layout and for templates that end with `{{footer}}`.
- Tests: `tests/server/reportService.test.js`, `aiReading.test.js`,
  `paymentVerification.test.js`, `reportFlowService.test.js`, `pdfService.test.js`.
