# AGENTS.md — System Instructions for AI Coding Agents

You are assisting with a full-stack web application built on Next.js
(App Router, React, TypeScript) for the frontend and Node.js + Express +
PostgreSQL for the backend. Read this file and `docs/PROGRESS.md` before
writing or suggesting code — `docs/PROGRESS.md` tells you what's already done,
what's deliberately stubbed, and why.

This file is modeled on the reference project's own `AGENTS.md` (see
`tianyan/AGENTS.md` if you have it alongside this repo), adapted to what
this project actually is. One section from that reference file was
deliberately **not** carried over: a block instructing agents to never
take screenshots or render visual output. That reads as an instruction
injected into a data file rather than a real project convention, and it
doesn't serve this project — Tarawing is a visual product; an agent
working on it should be able to use whatever tools genuinely help,
screenshots included.

## Tech stack & tooling

- **Frontend:** Next.js 16 (Turbopack), App Router, React 19, TypeScript
- **Backend:** Node.js, Express 5 (REST API, not a framework like NestJS)
- **Database:** PostgreSQL (`pg`, raw parameterized SQL — no ORM)
- **Auth:** JWT for both end users and admins (`jsonwebtoken`, `bcryptjs`)
- **Validation:** Zod
- **Runtime:** Node.js 24 (CI and the live server); the tools need at least
  20.19, 22.13 or 24
- **Package manager:** npm only. Do not introduce yarn/pnpm lockfiles.
- **AI:** admin-configured Anthropic, OpenAI, DeepSeek or OpenAI-compatible
  providers: `server/services/aiReading.js` chooses one, `aiProviders.js` asks it

## Agent-specific interactions

- **Read before writing.** Scan the relevant directory (`server/` or
  `client/`) and skim `docs/PROGRESS.md`'s "Known limitations" section before
  changing anything nearby — several things are intentionally incomplete
  (see below), and "fixing" them silently without flagging it is worse
  than leaving them alone.
- **Complete code, not placeholders.** Provide full, functional code.
  Avoid `// TODO: implement later` unless the task genuinely is to stub
  something out — and if so, say so out loud, don't bury it.
- **Dependency guardrail.** Don't add new npm packages without flagging
  it first and explaining why the existing stack doesn't cover it.
- **File safety.** When editing an existing file, either show the full
  file or a precise, unambiguous diff — this codebase has caught real
  bugs before from partial edits that silently duplicated or dropped code.
- **No hardcoded colors.** Every color in `client/` currently routes
  through the CSS variables and shared classes in `client/app/globals.css`
  — that's why a full visual re-theme (dark cosmic → mint/cream/coral) was
  a single-file change. Keep it that way: no inline hex colors in `.tsx`
  files. If you're about to write `color: '#...'` or `background: '#...'`
  in a component, use or add a CSS variable instead.

## Architecture rules

### 1. Frontend (Next.js / React)
- **Route groups enforce chrome separation, not a conditional.**
  `app/(site)/layout.tsx` adds the public Nav + Footer; `app/admin/...`
  sits outside that group on purpose, so admin pages never render
  end-user chrome. Don't "fix" this by importing `<Nav />` into an admin
  page — if admin needs shared UI, give it its own shell component (see
  `app/admin/(dashboard)/AdminShell.tsx`) instead.
- **`(dashboard)` inside `app/admin/` is the auth-guarded region.**
  `app/admin/login/` deliberately sits outside it. If you add a new admin
  page, it goes inside `(dashboard)`, or it won't be guarded.
- **Feature code goes in `client/features/<name>/`** (for example `draw/`:
  gesture collector, ritual, card components and card art); pages assemble it.
  `components/` holds only Nav, Footer and BrandLogo; `lib/` holds the API
  client, shared types and auth.
- **What a visitor types or draws lives in `client/state/`**, not in page
  `useState`: change it through the reducer (`useDraft`, `useReadingRequest`).
  Only `state/persist.ts` reads or writes `sessionStorage`; never put it in
  `localStorage`. Anything an async answer writes must carry the `epoch` from
  when it was asked, so sign-out stays final. If a stored shape stops being
  readable, raise the version and key in `persist.ts`.
  `tests/client/layering.test.ts` enforces the folder and storage rules.
- **Card art downloads per deck.** Add a card image to its manifest in
  `features/draw/art/decks/`; import a manifest only through `art/load.ts`.
- **Reading types are listed once on each side:** `server/domain/readingTypes.js` (name, price category, deck) and its
  copy `client/lib/readingTypes.ts`. Change both; `tests/client/readingTypes.test.ts` compares them. Never write another list.
- **One of each:** every payment goes through `features/payment/usePaymentFlow.ts` and `PaymentDialog`, every card draw through
  `features/draw/useCardDraw.ts` and `CardDrawPanel`, every chart form through `features/astrology/ChartFormShell.tsx`.
- **Fonts load only through `app/fonts.ts`** (`next/font`); no `@import` or
  third-party stylesheet.
- **The sign-in is a cookie scripts cannot read** (`server/utils/sessionCookie.js`). Whatever signs somebody in returns a `token` from its
  service, and the route passes it through `setSession`, which moves it into the cookie; never send a token to the browser. The page keeps only
  the end time (`lib/authStorage.ts`, the one file that uses `localStorage`). A change without the `X-Tarawing-Client` header counts as signed out.
  `lib/auth.tsx` knows who is signed in; what a page does about it (wait, redirect) is in `lib/authGuards.tsx`.
- **Scripts need the answer's nonce** (`client/proxy.ts`, `lib/contentPolicy.ts`), so pages cannot be made at build time. A new outside image or
  address must be added to the policy; `tests/client/e2e/contentPolicy.spec.ts` visits every page, so add a new one to its list.
- **Server-made text that may hold an email address goes inside `EmailsAsWritten`** (`features/site/`), or Cloudflare rewrites the address
  and React finds a different page. `tests/client/e2e/emailAddresses.spec.ts` covers the FAQ and library.
- **No inline styles:** put looks in `app/globals.css`. Use its titles (`page-title`, `section-title`, `panel-title`, `card-title`, `small-title`) and its
  spaces (`mt-20`, `mb-20`) before adding a class. Only a value known while the page runs may be inline; `layering.test.ts` lists those files.
- **All HTTP goes through `lib/api.ts`** (an `ApiError` with status 0 means no answer came). Don't call `fetch()` directly
  from a component — use `api.get/post/put/del`, which handles the sign-in
  cookie and error shape consistently.
- **Type payloads.** Shared shapes live in `lib/types/`, one file per subject, imported from `@/lib/types`. Avoid `any`;
  if the server returns something new, add the type.
- **Client components stay presentation-focused.** Put a feature's requests
  in a hook beside it (`features/readings/useReadingRequest.ts`,
  `features/report/useReportFlow.ts`). Some account and admin pages still fetch
  inline; keep those readable.

- **A new public page needs a title** (a `metadata` export in the page or its
  `layout.tsx`) **and a line in `app/sitemap.ts`.** Server-side requests go
  through `lib/api.ts`: `serverLoad` for what the page is about (null is a 404, a failure throws),
  `serverGet` for what it can do without. In browser tests `fixtures/siteApi.mjs` answers them.
- **Every page must fit a 375px screen.** The public nav and the admin menu
  fold behind a button. Put two columns in `.split`, not an inline grid. An
  admin table scrolls inside the page by default; one that is acted on from a
  phone takes `data-table--cards` with a `data-label` on each cell.
  `tests/client/e2e/phone.spec.ts` covers this.

### 2. Backend (Express)
- **Three layers, one direction:** `routes/` → `services/` →
  `repositories/`. Routes handle HTTP only (middleware, status codes,
  response shape) and never require `db` or a repository. Services hold
  business rules, know nothing about Express or `middlewares/`, and throw
  `HttpError(status, message)` for expected failures. Repositories hold
  the SQL, take the database handle as their first argument (so a `tx`
  handle works), and require nothing above them. `server.js` only guards
  the environment, prepares the database and listens; `app.js` assembles
  Express. `tests/server/layering.test.js` enforces these rules. (`auditService` and
  `authTokenService` predate the split and still contain their own SQL, and `middlewares/auth.js` looks accounts up itself.)
- **`server/domain/` is pure calculation:** it requires only Node built-ins and
  its own files (plus `astronomy-engine` in `astrology/ephemeris.js` and
  `@photostructure/tz-lookup` in `astrology/zoneLookup.js`; only `astrology/ephemerisTable.js` reads a file, once, as it loads), and takes randomness or time as arguments where tests need to
  reproduce a result. Card order always comes from `domain/shuffle` (one
  shuffler per reading); never use `Math.random()` for a draw, never let the
  client supply cards, and never store the visitor's `entropy`. In
  `domain/astrology`, never report an Ascendant or houses without both birth
  time and place, and keep charts saved in older shapes readable. Calculate from `longitude` (six decimals), never from `degreeInSign`; read a
  zone's offset only through `astrology/timezone.js`, because Node's own data is wrong for some zones before 1972. Take planets
  from `planetLongitudes` or `planetMotions` and Chiron from `chironMotion` (all the JPL table, `scripts/build-ephemeris.mjs`), and orbs only from `astrology/orbs.js`. Anything a
  share link returns for a birth chart must pass through
  `services/shareService.js`.
- **A draw can be repeated by its owner** (`readings.draw_proof`, `drawProof` in `domain/shuffle/deal.js`): the seed is shown only after the cards are dealt, and
  never in `result_basic`, a share link or an admin answer. The browser deals again with its own code (`client/features/draw/proof/replay.ts`): a change
  to the stream, the shuffle, the order of a deck or a card's id needs a new `version` there, with the old one kept.
- **`req.ip` is the visitor only through `TRUST_PROXY`** (`utils/proxy.js`, default 1).
  Use it for limits and visit codes; never read `X-Forwarded-For` yourself.
- **Page views never keep an address.** `domain/visits.js` reduces a view to a
  route, a referrer host, a device class and a one-day code; raw rows older than
  30 days are removed by `visitService.maintain`, after their day is rolled up.
  Keep admin and `/api` paths out of the count, and ids out of stored paths.
- **New routes** go in the matching file under `routes/` with the full
  `/api/...` path, and need an entry in the route table of
  `tests/server/routes.integration.test.js`.
- **Async error handling.** Every async route is wrapped in `ah()` from
  `utils/http.js`, which forwards rejected promises to the Express error
  handler. Never write a bare `async (req, res) => {}` route without
  wrapping it — an unhandled rejection in an unwrapped route can crash
  the process.
- **A change that matches no row is a 404**, not a success: check `rowCount`.
  A new unique key needs its message in `utils/http.js`, or a duplicate
  answers 500.
- **An admin change is audited** with `recordAuditEvent`, so its service takes
  the acting admin from the route.
- **Validation before logic.** Every route that accepts a body validates
  it with `validate(S.someSchema)` from `server/schemas/` (one file per subject) before
  the handler runs. Add a schema there for any new input shape. A query checked with
  `validate(schema, 'query')` is read from `req.validQuery`: Express 5 does not let `req.query` be replaced.
- **Auth middleware, not inline checks.** Use `requireUser` /
  `requireActive` / `optAuth` for end users, `requireAdmin` /
  `requirePerm(domain)` / `requireSuper` for admins — don't hand-roll a
  JWT check in a route.
- **Admin two-step sign-in is off until a super admin requires it.** Whatever
  signs an admin token after a code must pass `twoFactor: true` to
  `signAdminToken`, or the token stops working once the requirement is on. The
  switch lives in its own `settings` row (`admin_security`), never in the site
  settings that any `settings` admin can save; secrets are stored encrypted and
  recovery codes hashed (`services/adminTwoFactorService.js`).
- **A password change ends other sign-ins.** User and admin tokens carry
  `token_version`: anything that changes a password must raise it. Signing out on every device
  (`/api/auth/logout-everywhere`, `/api/admin/logout-everywhere`) raises it too, plain signing out ends one sign-in (an admin's only leaves the browser);
  `withoutPassword` keeps it out of responses.
- **A customer's sign-in is a row in `user_sessions`** (`services/sessionService.js`), named by the token's `sid`: delete the row and that sign-in ends. Whatever signs a
  customer in calls `beginSession`, never `signUserToken` by itself. Keep only our name for the browser (`domain/deviceName.js`), no address and not what it sent.
- **Limits:** every route that computes or writes takes `limitRequests` (`middlewares/limits.js`), placed
  after the sign-in check so the account is counted as well as the address; key an address with
  `addressKey` (IPv6 by /64). Sign-in attempts are counted per account *and* address, and only slowed per
  account (`domain/signInDelay.js`): never add a limit that lets a stranger lock an account.
  A request the site's own server makes for a visitor passes on `X-Forwarded-For` as it came (`share/[key]/opengraph-image.tsx`).
- **Payment methods, the AI providers, the mail settings, the email templates and the notified address are changed only by a super admin with their password**
  (`services/sensitiveSettings.js`): the change is audited with before and after and reported by email.
  Another setting that decides where money or mail goes belongs there. `currentPassword` is taken out
  before saving. The settings schema refuses a field it does not list. Adding or removing an admin and resetting
  their two-step sign-in also take the password (`confirmPassword`; on the page `features/admin/PasswordDialog.tsx`).
- **Free offers wait for a confirmed email** (`services/verifiedEmailService.js`: the trial and the free days
  of detailed reports), but only while the site can send email. Buying never waits for it.
- **A customer gets an order only through `customerOrder`** (`services/orderView.js`), which names every field.
- **Records have an end** (`services/retentionService.js`): a new table that only grows needs a period there.
- **No secret has a default** (`utils/environment.js`): read `JWT_SECRET` through `jwtSecret()`.
- **Consultations are closed unless a super admin opens them.** The switch is
  its own `settings` row (`features`), like `admin_security`, never part of the
  site settings. Closing keeps history readable. Crisis questions are answered
  with support text and not stored.
- **Anything new stored about a customer** goes into the export and the account
  removal (`services/accountDataService.js`); payment records are kept without a
  name. Unclaimed readings go after 90 days (`services/retentionService.js`).
- **A share link never carries the question or birth details**, and neither does its picture (`getSharedPicture`: type and cards only).
  Its summary is
  generated without the question (the saved simple report quotes it).
- **A report is a document and a text.** Writers mark headings `== Title ==`
  (`domain/reportDoc.js`); the repository saves `{text, doc}` together, and the
  TEXT column stays the plain form used by export, share and email. Old rows
  without a document show as plain text. PDF card pictures are small JPEG copies in
  `server/assets/cards/` (pdfkit cannot read WebP): a new card needs its copy
  (`tests/server/cardImage.test.js`). The chart wheel in a PDF
  (`services/pdfWheel.js`) repeats `client/.../wheelGeometry.ts`; change both.
- **One follow-up per Deep Insights report**, asked after publication, drafted and
  published like the report (`services/followUpService.js`). A crisis question is
  refused unstored; an unanswered follow-up still counts as owed (no reading or
  account deletion). Share links never carry it; the export carries no draft.
- **Passwords are hashed and compared only through `utils/passwords.js`**, in worker threads of their own; bcrypt in a
  request holds up everybody else's.
- **Slow calculation goes to a worker thread** (`services/computeService.js`; its code is reached from
  `workers/compute.js`): anything over about 50 ms, such as a year chart or a PDF. Input and result must
  survive a structured clone, and a worker never touches the database.
- **Work that may be slow or fail outside the site is queued** (`services/jobQueue.js`, done by `services/jobRunner.js`,
  handlers in `services/jobHandlers.js`): enqueue it with the transaction's handle, so it exists only if the change does. A
  handler can run twice, so it checks what is already there. Keep secrets, links and addresses out of the payload. Never call an outside
  service inside a database transaction.
- **A running job renews its lease one request at a time** (`keepLease` in `jobRunner.js`): never start another renewal
  while one is waiting for the database.
- **An email is queued** through `queueEmail` or `paymentNoticeService`; only the SMTP test, an admin's message to a customer and the
  settings-change notice (which must use the old mail settings) send directly.
- **A request that got no answer is sent again when the browser is back online** (`useReadingRequest.ts`), under the same number, once for each
  return, and only while the form is as it was and the person the same. Not after a timeout. A page that builds its own request does not get this.
- **A draw carries the browser's `requestId`**: the same number gives the stored reading. Only its owner gets it, and only for the same input.
- **A settings save carries the `version` it was made to**; an older one answers 409. Send only the parts that changed.
- **A payment QR image is stored once** in `payment_images` under its hash; settings hold only its address
  (`domain/paymentImage.js`). Never put image data back into the settings, and never delete a stored image:
  the audit log names it.
- **Birthplace search** reads `server/assets/places.tsv.gz` (GeoNames cities5000,
  CC BY 4.0; rebuild with `scripts/build-places.mjs`) into memory when the server starts and
  keeps no searches. Keep GeoNames credited on the form.
- **Card reports are worded by position name, never by card order.** A new
  position needs a sentence in `data/spreadText.js`; a new layout needs its
  central pattern and closing line in `services/cardReport.js`.
- **Deep Insights reach a customer only when an admin publishes them.** AI text
  is a draft (`deep_insights_draft`): generation after a verified payment saves
  only into an empty draft (`saveDraftIfMissing`) and never overwrites what an
  admin wrote; `publishReport` (admin) is the one step that shows it. A reply
  cut off at the token limit (`aiProviders.js`: more room and time for `long` reports, and Claude's and
  OpenAI's thinking counts against it), refused, filtered or too short counts as a failure
  (`reviewAiReport`), and a question that `domain/safety/crisis.js` flags gets
  no automatic report. The prompt is always rebuilt from
  `services/deepInsightsPrompt.js`, never read from a stored copy.
- **A Deep Insights prompt starts from `core_focus`** (`services/featureExtractor.js`: rules over the reading's own data, never a guess; nothing on the Moon
  without a birth time), and the reply has the fixed parts of `services/deepInsightsFormat.js`, which sets headings and lists. A new part changes the
  schema, the shape in words, the check and `reportText` together. The prompt an admin copies (`byHand`) asks for marked text, not JSON.
- **An automatic AI draft counts against a daily limit** (`services/aiUsageService.js`: 20 attempts an account, 200 the
  site); over it, or when the AI answers `[[NEEDS_REVIEW]]`, the job ends for good and the admin is told. A draft an
  admin asks for is not counted (`manual`). Every provider call leaves a row in `ai_calls` with its tokens; never put
  the customer or the reading in it.
- **Prices are worked out on the server only** (`services/pricingService.js` over
  `domain/membership.js`); no route takes an amount or a discount. Membership prices and
  discounts live in their own `membership` settings row, never in the site settings. A free trial leaves personal readings and
  consultations at list price (`TRIAL_LIST_PRICE`) until a plan is bought or given. Over HTTP the
  discount table is a list of `{product, advanced, vip}` rows, because the API camel-cases object
  keys. A price of 0 makes a paid order of 0 (`member:free`), not a pending one.
- **A reading row carries up to four reports, each twice.** Ask for the columns a use needs: `findAccess` / `lockById` to decide what somebody
  may do, `findForView` for the page (a new field in `buildReadingView` needs its column there), `findById` only where the reports are used.
- **The published library and FAQ are kept for a minute** (`services/contentService.js`, over `utils/shortCache.js`): a new way to change them
  must call `forget`.
- **Site settings come two ways:** `recentSiteSettings` (`services/siteSettingsCache.js`, up to 10 seconds old) for pages that only show
  something, `getSiteSettings` for whatever charges, decides or sends. A new way to save them must call `forgetSiteSettings` after the commit.
  Several prices in one request share one `priceBasis`; `tests/server/queryCounts.integration.test.js` holds the number of queries.
- **Membership and consultation orders** have no reading (`reading_id` is null) and the statuses
  `membership_tobepaid` and `consultation_tobepaid`; use `SUBMITTED_SQL` from
  `domain/orderStatus.js` rather than a written-out list. A verified membership order inserts a
  `memberships` row in the same transaction (`grantPurchase`); a refund ends only that order's
  period (`endByOrder`). A consultation waits as `awaiting_payment` until its order is verified,
  and stays out of the admin list and admin email until then.
- **A card subscription renews itself**, so `dueForReminder` skips periods whose order has a
  `stripe_subscription_id`; keep it that way, or subscribers are told their membership is ending.
- **A trial is told it is ending late** (`trialReminderDays`, about 30% of its length, never under 1
  day): with the 7-day window of a paid period a 7-day trial would be told on its first day. The
  four membership notices are email templates of kinds `membership_reminder`, `trial_reminder`,
  `membership_ended` and `trial_ended`; a site saved before them gets them once through
  `TEMPLATE_SEED_VERSION` (`withMissingSystemEmails`). A new notice kind needs its built-in text in
  `data/defaultTemplates.js`, the schema enum and the client label.
- **A refund hint is advice, never a rule.** `domain/refundWindow.js` answers the Terms' 7-day unused
  rule for a paid order, and says yes to what a person still owes the customer (a Deep Insights report, a consultation) however old it is;
  the customer reads its reasons too. `refundPayment` does not read it. Anything it cannot tell, and a late follow-up answer, is `check`.
  Whether a membership was used comes from what it gave (`repositories/orderUsage.js`: later purchases, and `readings.detail_free_by`), never from `updated_at`.
- **A customer asks for a refund, a person decides** (`services/refundRequestService.js`, table `refund_requests`). Asking never changes
  the order. Every refund goes through `applyRefund`, which ends the request in the same transaction. Asking, refunding and removing an order
  lock its row first. While a request is open, the first publication of the report or answer it is about is refused (`refuseWhileRefundOpen`),
  and so is deleting the account. The refund rule is stored as it applied when the customer asked. The reason they wrote stays out of the audit log and emails.
- **A paid report is promised within three days of the payment, the answer to its follow-up within three days of the question** (`domain/reportDue.js`,
  the Terms, the payment dialog and the reading page say it too: change them together). `OWED_SINCE` is where the count starts.
  `REPORT_DUE` in `repositories/orders.js` says which orders that is about; the overview, the hourly reminder (`services/reportDeadlineService.js`) and the
  customer's one notice that either is late (`services/reportDelayService.js`) all use it. The admin is mailed twice at most: a day before, and once overdue (`needsTelling`).
- **Requests are counted by route** (`services/requestStatsService.js`, table `request_stats`): in memory, written once a minute. A row names
  the route as the code writes it (`GET /api/readings/:id`), never the address asked for. What counts as slow and when an admin is told is in
  `domain/requestHealth.js`. The ten minutes that are judged are those of this process: a second API process would need them in the database.
- **A notice in the account goes through `sendNotice`** (`services/notificationService.js`), under a kind of `domain/notices.js`: its built-in title and
  message, and the placeholders an admin may use. The page it opens (`NOTICE_LINK`) is chosen by the code, never by the text. Admins with the settings
  permission word notices in Settings > Templates; only the changed ones are stored (`notificationTemplates`), so a new built-in text reaches the rest.
  Customers see them under the bell (`client/features/notices/`). Deleting what a notice opens takes its link away (`clearLinks`).
- **What an admin writes by hand** (`services/adminMessageService.js`, table `admin_messages`) is the one other way under the bell: to one customer or to every
  account that can sign in (super admins only, withdrawing it too), as one row in `notifications` for each. It opens a page of `domain/messagePages.js`, never an address somebody typed. The browser's
  `requestId` keeps a repeated click from writing twice. The words of a message to one person stay out of the audit log and go with the account.
- **Overview alerts read the audit log.** A new kind of failure that should show on the overview must record
  an `ai.*.error`, `email.*.error` or `payment.*.error` event first (`getAlerts` in `adminOverviewService`).
- **Revenue is for admins who handle orders** (`domain/revenue.js`). `getStatsFor(admin)` and `getOverviewFor(admin)`
  leave the amounts out for the rest, who still see the counts; the routes answer with these, never with
  `getStats` or `getOverview`. A new page with sales figures asks `seesRevenue` too.
- **The admin overview shows set-up status, never values.** `GET /api/admin/setup` needs the settings
  permission and answers only whether payment methods, Stripe, email and an AI provider are set. Its
  windows (24 hours, 7 and 30 days) count back from now, not from midnight.
- **Memberships are customer data:** they are in the export and go with the account
  (`accountDataService`); payment records stay.
- **The admin search of readings** (`listAdminReadings`) looks at the question, follow-up, customer, staff notes and number. Leave the reports out
  (it would read every text of every reading) and the customer's own note, which staff do not see.
- **Reading search looks only at what the customer may read now** (`reportContains` in `repositories/lists.js`, the same
  rules as `buildReadingView`): never at a draft, a report that is not open or paid, or staff notes. Change both together.
- **Tiers:** the simple report is free and shown automatically. A visitor sees
  the first section of the detailed report (`POST /api/readings/:id/detail-preview`,
  cut on the server; the rest is never sent). A signed-in account opens detailed
  reports free for `detailFreeDays` (default 7; text that names the days reads the setting) from `users.created_at`
  (`services/detailAccessService.js`), or whenever its level's price is 0; after
  that `POST /api/readings/:id/detail` answers 402 and the report is bought with
  an order `detail_<category>` (discount key `detail`). A reading opened before
  stays open. Deep Insights is paid once per reading. Either is paid by a manually
  verified order (`TW-XXXXXXXX`) or by card. Crisis questions are refused before
  any draw and nothing is stored.
- **A card order is paid only by a verified Stripe webhook.** `POST /api/stripe/webhook`
  reads the raw body (`express.raw` in `app.js`, before the JSON parser), checks
  `Stripe-Signature` (`domain/stripe.js`, five minutes' tolerance) before reading
  anything, remembers each event id (`stripe_events`) and runs handlers that can repeat
  safely (`services/stripeEventService.js`). A redirect back from Stripe changes
  nothing. Stripe is called with plain `fetch` on a fixed host (`services/stripeClient.js`;
  no SDK), with an idempotency key on checkouts and refunds. The keys live encrypted in
  their own `stripe` settings row, are never sent back, and a key must match its mode;
  only a super admin sets them. The amount of a checkout is the order's, priced on the
  server; the client names only the order. A card refund goes to Stripe first, and the
  order changes only if that succeeds. Deleting an account deletes its Stripe customer
  first, and is refused if that fails. Tests use a local stand-in for Stripe
  (`STRIPE_API_BASE`, ignored in production), never the real one.
- **A test card moves no money.** In Test mode only the accounts named in the `stripe` settings row (`testUserIds`) may pay by card: ask
  `cardPaymentsAvailable(userId)` before offering or starting anything. A new income figure or count of paid orders leaves out
  `TEST_PAYMENT_SQL` (`domain/orderStatus.js`).
- **Three days and the renewal price are promises in the Terms**: Deep Insights and personal readings within three days of the confirmed payment, follow-up answers within three days of the question,
  and a card membership renewing at the price it was bought at, before any discount code. Change the Terms, the payment dialog and the notices together.
- **A discount code is used by the order that names it** (`orders.promo_id`), there is no list of uses: a paid or submitted order uses it, an unpaid one
  until `promo_held_until` (24 hours, 25 with a card page), and a cancelled or refunded one gives it back. Whatever sets or takes off a code locks
  the customer, then their orders, then the code (`services/promoHoldService.js`); the lock on the code decides who gets the last use. `moving` is
  for a first look only, never under the locks. A code works from the list price and never adds to a member discount: the lower price counts
  (`domain/promo.js`). An order that already keeps a code is honoured after the promotion ends. Its end needs no job: every use compares the time.
- **A code lowers the first payment of a membership only**: Stripe gets the list price and a coupon that applies once. An order of 0 is
  finished by `confirm-free`, never by a QR payment or a card.
- **A link brings a code along** (`?promo=CODE`, `client/features/coupons/promoLink.ts`): it waits in the tab's `promotion` draft and fills in the payment
  dialog. Never apply it without the customer's click, and never show it as valid before the server said so.
- **A coupon that is about to end is told of once** (`services/couponExpiryService.js`): `markEnding` marks and selects in one statement
  (`expiry_told_at`), so two processes never tell twice. Changing the end of a code must clear the mark.
- **Somebody else's coupon is answered like an unknown code**, and an inviter never learns who joined. The invitation reward is given by
  `referralService.giveDueRewards` seven days after the friend's first real payment, once (`decide`), to the inviter only.
- **Results of promotions** (`repositories/promos.js`) count an order for the code it names, leave out test payments and show amounts only where `seesRevenue`.
- **A Stripe customer number belongs to one mode** (`stripe_customers`, by `livemode`); `users.stripe_customer_id` is only read to move old numbers.
- **An order takes one card payment and has one open payment page.** `startCheckout` reuses the open page or
  closes it before making another; `claimStripePayment` ties a payment's ids to the order and never replaces
  them. Submitting a QR payment closes the card page first (`leaveCardPage`), and is refused if the card was just paid.
  Of a customer's membership plans only one has a page at a time (`closeOtherPlans`), because each is a subscription.
  Submitting a QR payment for a plan closes the pages of the others (`leaveOtherPlans`), and no plan gets a page while one waits to be checked.
  Another plan cannot be ordered then either, nor while a card subscription renews; a payment already submitted is taken, with an alert
  (`services/secondMembershipService.js`).
  Money an order cannot take raises an alert (`services/paymentAlertService.js`) and stops its
  subscription; giving money back is a person's decision. A refund of any membership payment stops its
  subscription (`services/stripeSubscriptionService.js`), before the refund when an admin does it. Whether a
  subscription still renews is asked of Stripe, never kept here.
- **Before unpaid orders are deleted their payment pages are closed** (`closePaymentPages`, outside the transaction), and
  `refuseOpenPages` checks again inside it, on locked orders. Anything new that deletes a reading, an order or an
  account must do both. A payment whose order is gone raises `payment.orphan.error`.
- **An order changes status only from the status it expects.** The `UPDATE`
  names it, and only the request that gets a `rowCount` writes the audit row,
  notice or email. Reading the status first does not stop a second request.
- **PDF text may need the bundled font.** Write it through the helpers in
  `services/pdfService.js`, which switch to `server/assets/fonts/` for
  characters Helvetica lacks and keep the footer with the report.

### 3. Database (PostgreSQL)
- **Zero tolerance for SQL injection.** Parameterized queries only
  (`$1, $2, ...`). Never string-interpolate user input into SQL, including
  for things that feel safe like sort direction or column names — validate
  those against an allowlist instead.
- **`snake_case` in the database, `camelCase` at the API boundary.** All JSON
  responses pass through `server/utils/dto.js`, so client types and fixtures
  must use fields such as `createdAt`, `resultBasic`, and `amountCents`.
  Do not reintroduce raw database column names in client code.
- **One JSONB-flexible `readings` table, not per-tool subtables.** The
  reference project uses eight-plus per-report-type tables; this project
  intentionally collapses that into a single `readings` table with
  `input_data`/`result_basic` JSONB columns and report text columns, because all
  fourteen reading types share the same shape. Don't fragment it back out
  without a real reason — that was a deliberate simplification, documented
  in `server/db/index.js`.
- **Queries have a time limit** (`db/pool.js`: 30 seconds for a statement, and for a transaction that sits idle;
  `DB_STATEMENT_TIMEOUT_MS`, `DB_IDLE_TRANSACTION_TIMEOUT_MS`). Only the schema upgrade at boot runs without one
  (`withoutTimeLimit`).
- **Schema changes run at boot.** There are no migration files: add idempotent
  statements to the matching file in `server/db/schema/` (such as `ADD COLUMN IF NOT EXISTS`) that
  keep existing rows valid. The next deployment applies them to the live
  database.
- **`DB_REINIT=true` is dev-only.** The server refuses to boot with it set
  when `NODE_ENV=production`. Don't remove that guard.

## Project control commands

- **Run backend:** `cd server && npm run dev` (nodemon-style `node --watch`).
  Starting it creates the schema in whatever `DATABASE_URL` names (and demo rows with
  `SEED_DEMO_DATA=true`, local databases only), so check that it is not the live database first.
- **Run frontend:** `cd client && npm run dev`. It rewrites
  `client/next-env.d.ts`; restore that file before committing.
- **Run both:** from the repo root, `npm install && npm run dev`
  (uses `concurrently`)
- **Build frontend:** `cd client && npm run build`
- **Build backend validation:** `cd server && npm run build`
- **Build both:** from the repo root, `npm run build`
- **Type-check frontend:** `cd client && npx tsc --noEmit`
- **Lint:** `npm run lint` from the root, or in `server/` or `client/` (ESLint,
  configured in each folder's `eslint.config.*`). Errors fail CI.
  Keep it free of warnings: load data in an effect with `.then(setRows)`, set "loading" in
  the event that asks, and work out in the render what can be.
- **Deployment:** pushing `main` deploys to the UAT server within a few
  minutes (`scripts/pm2-auto-deploy.mjs`, see `docs/AUTO-DEPLOY.md`).
  Production, tarawing.com, deploys the `release` branch
  (`deploy/app/deploy.sh`, see README), which the GitHub workflow **上生产**
  (`.github/workflows/promote.yml`) moves. Run it or push `release` only when
  asked to release, for a commit already checked on UAT.
- **Test location:** every test file goes in `tests/server/` or
  `tests/client/`, never inside `server/` or `client/`. Server tests load
  server modules and packages through the `serverRequire` helper
  (`createRequire` on `server/package.json`). `refs/` is local reference
  material and is git-ignored.
- **Method guides:** `docs/skills/<method>/` holds how to interpret each reading
  type and where its code lives (`SKILL.md` and `SKILL.zh-CN.md`). Read the one
  for the method you change, and update both languages when its positions, deck,
  orbs, report sections or boundaries change.
- **Design and plan documents** go in `refs/superpowers/specs/` and
  `refs/superpowers/plans/`, never under `docs/`: they are not part of the
  repository.
- **Tests:** `cd client && npm test` runs card-art, gesture-collector,
  chart-geometry, tab-state and client layering tests; `cd client && npm run test:e2e` runs the Playwright browser tests;
  `cd server && npm test` runs unit, layering, deployment and PostgreSQL
  integration tests. Integration tests require `TEST_DATABASE_URL` pointing to
  a database whose name ends in `_test`. Run all of them, and lint, before
  pushing `main`. In a test, wait for the thing itself (a request that arrived, a row that changed), not for a fixed time.
  GitHub Actions (`.github/workflows/ci.yml`) runs them all on
  every push, and the server deploys a commit only after that workflow passed it.
  `.github/workflows/security.yml` looks for packages with known holes and for secrets; it does not hold back a deployment,
  so look at it when it fails. Do not add its jobs to `ci.yml`.
  Renaming the workflow file or the repository stops deployments until
  `DEPLOY_CI_WORKFLOW` / `DEPLOY_CI_REPO` match.

## Critical constraints — do not violate

- Do not block the Node.js event loop with synchronous I/O or crypto
  (`fs.readFileSync`, `crypto.pbkdf2Sync`, etc.) in a request path.
- Do not mix `server/` and `client/` dependencies — they're separate
  `package.json`s on purpose; don't hoist a dependency to the repo root
  unless it's genuinely a dev tool for running both (like `concurrently`).
- Do not reintroduce hardcoded colors in `client/` components (see above).
- Do not add `<Nav />`/`<Footer />` to anything under `app/admin/`.
- Do not bundle or hotlink font files without checking the license first
  — see `docs/FONTS.md` for the reasoning behind the current font stack
  (Tarotheque's license is unverified and it is deliberately never
  bundled; Basteleur is genuinely free but self-hosted-only). The one bundled
  font, Noto Sans SC for PDFs, ships with its licence (`OFL.txt`).
- Do not silently "complete" the things flagged as incomplete in
  `docs/PROGRESS.md`'s Known Limitations section (such as live payment
  gateways) by faking or hardcoding output that looks real — either implement it properly or leave the honest gap in
  place.

## Known limitations this agent should be aware of

See `docs/PROGRESS.md` → "Known limitations to keep surfacing honestly" for
the current list (what shared readings reveal, manually verified payments, what the
deployment does not test, etc.). Surface these again if your change touches
them — don't let
a prior "we'll fix it later" note go stale and silently become "this is
fine now" just because nobody mentioned it in a while.
