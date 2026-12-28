# Reports and boundaries

Shared by every skill.

## Three stages

| Stage | Written by | Access |
|---|---|---|
| Simple report | Fixed rules, no AI | Free and shown at once; no account needed, saved when signed in |
| Detailed report | Fixed rules, no AI | A visitor sees its first section; free for an account's first 7 days (setting; the email must be confirmed while the site can send mail), then one payment per report; a donation may be offered beside it while it is free |
| Deep Insights | AI provider or an admin, published by an admin | One payment: a QR order an admin verifies, or a card payment Stripe confirms |

Prices are per category and set in Admin settings. A personal reading
(`personal_reading`) is the exception: it has no detailed report and no AI draft, a person
writes the answer, and it cannot be shared. A share link only ever shows the draw
or chart and the simple report, and its preview picture only the type and the cards. A question about self-harm or harming someone gets
support contacts instead: nothing is drawn or stored.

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
practical guidance and actions. For a card draw the first action comes from the cards drawn.
For a question about relationships, career or money, each card is read with its sentence for
that topic (`server/data/*Topics.js`); other questions use the card's general meaning.

## Writing a Deep Insights report

- Roughly 700 to 900 words.
- Four parts: a one-sentence summary that answers the question, three to five dimensions,
  three to five concrete steps (what, with whom, when) and one blind spot to check.
- Build it around the few tensions that stand out; do not go through every card or planet.
  Read each card in its position against another, each planet with its house and an aspect.
- Restrained and concrete: no fatalism, no alarm, no general encouragement.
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
| Simple and detailed text | `reportService.js`, `natalReport.js` (birth charts), `reportGuidance.js` (topic, guidance and section order) |
| Card wording by position | `cardReport.js`, with `server/data/spreadText.js` |
| How cards connect, and the card action | `cardConnections.js`, with `server/data/cardTones.js` and `lenormandPhrases.js` |
| What stands out (`core_focus`) | `featureExtractor.js` |
| AI prompt | `deepInsightsPrompt.js` |
| Parts of an AI report: schema, check and layout | `deepInsightsFormat.js` |
| Fallback order between providers | `aiReading.js` |
| Provider calls, token and time limits | `aiProviders.js` |
| Daily limits of automatic drafts, and the record of AI calls | `aiUsageService.js` |
| Drafting, queueing and publishing | `deepInsightsService.js` |
| Payment states and order references | `reportFlowService.js` |
| Queued drafts and emails | `jobQueue.js`, `jobRunner.js`, `jobHandlers.js` |
| Payment and draft emails | `paymentNoticeService.js` |
| Crisis questions | `server/domain/safety/crisis.js` |
| PDF | `pdfService.js`, with the font in `server/assets/fonts/`; made in a worker thread through `computeService.js` |

- Reports already stored on a reading are not rewritten when the wording changes.
- Card reports are worded by position name, never by card order: each position has its
  own sentence, and each layout its own central pattern and closing line. Only Holy
  Triangle and Hexagram describe movement through time. A position the code does not
  know, or a layout missing one, gets neutral wording.
- The prompt is built when generation runs: rules in the system prompt (language of the
  question, method, tone, safety) and the reading in one JSON data block, `core_focus` first.
- The AI request allows 5000 output tokens (16000 for the OpenAI format) and 55 seconds per
  provider. Refused,
  filtered, cut-off or very short replies are not kept, Markdown marks are removed and
  failures are recorded in Admin > Monitor.
- A paid order queues its draft in the same transaction. A failed draft is tried again and one
  cut off by a restart is picked up again; a draft an admin has written is never overwritten.
- Automatic drafts have a daily limit: 20 attempts an account, 200 for the site. Over it, or when
  the AI answers `[[NEEDS_REVIEW]]`, the report is left to a person and the admin is told. A draft
  an admin asks for is not counted. Admin > AI usage shows calls and tokens by day and by model.
- AI text is only a draft: the customer sees it when an admin publishes it, and only the
  first publication sends a notice.
- PDF text with any character the built-in fonts lack is set in Noto Sans SC, which is
  regular weight only and slower to render. The footer stays on the report's last page,
  for the built-in layout and for templates that end with `{{footer}}`.
- Tests: `tests/server/reportService.test.js`, `reportWording.test.js`,
  `safetyAndPrompt.test.js`, `aiReading.test.js`, `paymentVerification.test.js`,
  `reportFlowService.test.js`, `reportDoc.test.js`, `followUp.test.js`,
  `jobs.integration.test.js`, `jobRunner.test.js`, `aiLimits.integration.test.js`,
  `detail.integration.test.js`, `pdfService.test.js`.

Reports are stored as sections (`server/domain/reportDoc.js`): a writer marks a heading line as `== Title ==`, lines starting `1.` or `-` become lists, and the detailed report opens with IN SHORT.

## Membership prices and consultations

Deep Insights (per category), the detailed report (one discount row for all categories) and a consultation have a membership discount; the simple report is free for everyone. The detailed report is free in an account's first days (`detailFreeDays`) and for a level whose price is 0; a visitor gets only its first section from `getDetailPreview`. A free trial leaves personal readings and consultations at list price.
The price a customer pays is the list price less the discount their level earns (`server/services/pricingService.js`), kept on the order beside the list price. A discount code or coupon works from the list price and is never added to the member discount: the lower price counts (`server/domain/promo.js`, `server/services/promoOrderService.js`). A price of 0 skips payment (an order a code makes free is confirmed with a button first): the order is recorded as paid for 0 and the report joins the writing queue as usual.
A consultation is a paid product: the question is saved as `awaiting_payment` with its own order and reaches an admin only after the payment is verified.

## The follow-up question

A published Deep Insights report takes one follow-up question (up to 500 characters, included in the price). Answer only what was asked, in terms of the same cards or chart and the report. It follows the same rules as the report and reaches the customer only when an admin publishes it (`server/services/followUpService.js`). The answer is promised within three days of the question.
