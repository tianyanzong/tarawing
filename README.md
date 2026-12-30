# Tarawing — Read the Cosmos. Find Your Path.

Astrology, Tarot, Lenormand, and sacred-geometry card spreads, with
AI-generated readings, per-user account management, and a full admin
portal. Built following the navigation and tool structure in the original
design brief (`tarawing_design.txt`), reusing the architectural patterns of
a reference Express/PostgreSQL/Angular project (auth, admin RBAC,
order/payment state machine, JSONB report storage) — reimplemented here
with **Next.js instead of Angular**, entirely in English. Visual identity
is mint / cream / coral with dark-ink line art (see "Design" below), not
the reference project's own look.

If you're an AI coding agent picking this repo up, read **`AGENTS.md`**
first — it has the actual architecture rules and constraints this project
follows. `docs/PROGRESS.md` has the full batch-by-batch build log.

## Stack

- **Frontend**: Next.js 16 with React 19 (App Router) — chosen per `tech_stack.txt`'s
  Next.js/Nuxt recommendation, for the same SSR/SEO reasons it gives.
- **Backend**: Node.js + Express 5 + PostgreSQL (`pg`), JWT auth (`jsonwebtoken`),
  password hashing (`bcryptjs`), validation (`zod`).
- **AI readings**: calls admin-configured Anthropic, OpenAI, DeepSeek, or
  OpenAI-compatible APIs through `server/services/aiReading.js`.
- **Payments**: admin-managed QR methods with manual admin verification, and optional
  card payments through Stripe (off until a super admin turns them on).
- **Email**: Nodemailer using SMTP credentials managed in Admin settings, sent from a
  queue in the database.

## Ports

- Frontend (Next.js): [http://localhost:3300](http://localhost:3300)
- Backend API (Express): [http://localhost:3301](http://localhost:3301)
- Browser requests to `/api/*` on port `3300` are proxied to port `3301` in
  development through `client/next.config.js`.

The backend port is controlled by `PORT` in `server/.env`. A non-default API
origin can be selected with `API_PROXY_TARGET` for the frontend, and Playwright
can target another frontend with `PLAYWRIGHT_BASE_URL`.

## Project layout

```
tarawing/
├── AGENTS.md          AI-agent contribution rules (kept at root — read this first)
├── README.md          this file (kept at root)
├── docs/              PROGRESS.md (build log), AUTO-DEPLOY.md, FONTS.md,
│                      skills/ (one guide per reading type, English and 中文)
├── .github/workflows/ CI: lint, tests and builds on every push
├── scripts/           UAT's automatic deployment, and the birthplace list builder
├── deploy/            Docker Compose files, deployment and backups for production
├── tests/             every test file: server/ and client/ (client/e2e/)
├── server/            Express API (server.js boots it, app.js assembles it)
│   ├── routes/        HTTP handlers, one file per domain (admin/ for the portal)
│   ├── services/      business rules, card drawing, astrology, AI, mail, PDF, Stripe,
│   │                  the job queue
│   ├── domain/        pure calculation with no I/O (shuffle/, astrology/, safety/)
│   ├── repositories/  PostgreSQL queries
│   ├── db/            schema + seed data
│   ├── middlewares/   sign-in and permissions, request limits, zod validation
│   ├── schemas/       zod request schemas
│   ├── data/          decks, spread layouts, report wording, templates
│   ├── assets/        fonts PDF reports use (non-Latin text, chart symbols), small JPEG
│   │                  copies of the card art, and the GeoNames city list
│   ├── workers/       code that runs in worker threads (year charts, PDFs)
│   └── utils/         HTTP helpers, sign-in cookie, environment checks, logger, DTOs
└── client/            Next.js app
    ├── features/      feature code: draw/ (ritual, cards, card art), astrology/,
    │                  readings/ (requests, tab history), report/, payment/, membership/,
    │                  daily/, consult/, share/, personal/, account/, admin/,
    │                  adminSecurity/ (two-step sign-in), analytics/, notices/ (the bell), site/ (error pages)
    ├── state/         what this tab remembers (reducer, storage, provider)
    ├── app/           pages (App Router)
    │   ├── layout.tsx      root layout — deliberately bare (no Nav/Footer)
    │   ├── (site)/         public pages — this route group's own layout.tsx
    │   │                   adds Nav + Footer, so only these pages get them
    │   └── admin/          admin portal — sits OUTSIDE (site), so it never
    │                       gets the end-user nav/footer.
    │                       (dashboard) route group inside is auth-guarded;
    │                       login/ deliberately sits outside that guard.
    ├── components/    shared site chrome only: Nav, Footer, BrandLogo
    ├── lib/           API client, shared types, user/admin auth providers
    └── proxy.ts       gives every page its content policy
```

## First run

Prerequisites: Node.js, npm, and PostgreSQL. Use Node.js 24, which CI and the
live server run; the tools need at least 20.19, 22.13 or 24.

Create the development database and, if you want to run PostgreSQL integration
tests, a separate test database whose name ends in `_test`. A development server creates tables and
demo rows in whatever `DATABASE_URL` names, so never point it at the database
the live site uses.

```bash
createdb tarawing
createdb tarawing_test

# Backend
cd server
cp .env.example .env     # set DATABASE_URL, TEST_DATABASE_URL, JWT_SECRET, ADMIN_TOKEN
npm install
npm run dev              # http://localhost:3301 — creates the schema

# Frontend, in a second terminal
cd client
npm install
npm run dev               # http://localhost:3300 — proxies /api/* to :3301 in dev
```

Demo user (with `SEED_DEMO_DATA=true`): `demo@tarawing.app` / `demo2026`.
Admin: username from `ADMIN_USERNAME` (default `admin`), password from
`ADMIN_TOKEN` in `server/.env`.

Or from the repo root, `npm install && npm run dev` runs both via `concurrently`.

With `SEED_DEMO_DATA=true` in `server/.env`, each start creates the demo user if
missing. It is refused in production, and for a database that is neither on this
computer nor named `..._test`. The user is seeded idempotently with six readings across Tarot, Lenormand Pair, playing cards,
astrology, and spreads; three orders; three notifications; and one answered
consultation. Stable demo IDs and `ON CONFLICT DO NOTHING` mean restarting the
server does not duplicate rows.

Lenormand is available as the first option in **The Sacred Layout Engine**:
`/spreads?type=lenormand_pair`. It draws two cards with `Subject` and
`Modifier` positions. The old single-card URL
`/tarot?deck=lenormand` redirects to the pair layout.

## Environment variables (`server/.env`)

See `server/.env.example` for the full list with inline explanations.
The ones that matter most:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `TEST_DATABASE_URL` | Separate database for integration tests; its name must end in `_test` |
| `PORT` | Express API port; defaults to `3301` |
| `JWT_SECRET` | Required everywhere: no value is built in. In production the server refuses to boot with a placeholder or fewer than 32 characters |
| `ADMIN_TOKEN` | The first super admin's password. In production the server refuses to boot with a placeholder or fewer than 12 characters |
| `SEED_DEMO_DATA` | Defaults to `false`; `true` adds the demo user and readings to a local database |
| `SETTINGS_ENCRYPTION_KEY` | Recommended dedicated key for encrypting the secrets stored in PostgreSQL (AI providers, SMTP, Stripe, admins' two-step sign-in); falls back to `JWT_SECRET` if unset |
| `ALLOWED_ORIGIN` | The site's exact address in production |
| `TRUST_PROXY` | How many reverse proxies stand in front of the API; request limits depend on it |
| `DB_STATEMENT_TIMEOUT_MS`, `DB_IDLE_TRANSACTION_TIMEOUT_MS` | How long one query, or a transaction doing nothing, may keep a database connection; both default to `30000` |
| `PUBLIC_SITE_URL` | Where Stripe sends a customer back to, only until the email settings are saved for the first time: from then on **Public site URL** in Admin > Settings counts, and it starts as `http://localhost:3300`, so set it there |
| `DB_REINIT` | Defaults to `false`; set `true` only when intentionally wiping the development database |

### Admin-managed AI and payment configuration

AI providers and QR payment methods live in the JSONB settings row and are
managed in Admin settings. Stored API keys and the SMTP password are encrypted
with AES-256-GCM and redacted in admin responses. Deep Insights generation
tries the enabled Anthropic, OpenAI, DeepSeek, or custom OpenAI-compatible
providers in the configured order (admin can add Gemini, Grok, Mistral, Qwen,
Kimi, GLM or OpenRouter from the same list), falling back after failures. Each provider
gets 3 minutes, or 4 for the two long reports (year ahead, relationship), and 4000
or 8000 output tokens (always 16000 for Claude and the OpenAI format, whose thinking
counts against it); a reply cut off at that limit counts as
a failure, so half a report is never saved. Drafts are queued in the database: a
failed one is tried again, and one cut off by a restart is picked up again.

Password recovery and email verification use single-use tokens. When mail is
enabled, registration and resend requests queue one-time links (sent within seconds,
and tried again while the mail server is down); when mandatory
verification is enabled, unverified users cannot sign in. SMTP and that switch
are on the **Features** settings tab.

## Sign-in, limits and page security

- **Sign-in:** customers and admins are signed in by a cookie that scripts cannot read
  (HttpOnly, SameSite=Strict; Secure and tied to the host in production). A request that
  changes something must also carry the header `X-Tarawing-Client`. The browser keeps only the
  time the sign-in ends. A program that calls the API needs the cookie and that header.
- **Content policy:** a script runs only with the nonce of the page it came with
  (`client/proxy.ts`, `client/lib/contentPolicy.ts`), so every page is made when it is asked
  for. A new outside image or address must be added to the policy.
- **Limits:** drawing, reports, exports, orders and sign-in are limited for each account and
  address. Many failed sign-ins slow an account down; they never lock it.
- **Admins:** two-step sign-in is available and can be required for all of them. Payment
  methods, mail settings, email templates and admin accounts are changed only by a super admin with their password.
- **Behind Cloudflare,** email addresses written into a page by the server go inside
  `EmailsAsWritten`: Cloudflare would replace them and restore them with a script the policy
  refuses.

How long data is kept: readings nobody claimed 90 days, used email links 7 days after they
end, a customer's sign-ins 30 days, read notifications 180 days and all notifications a year, the list of messages admins wrote 180 days, Stripe event numbers 90 days,
audit entries two years, refund requests two years after they were answered or withdrawn, request counts 30 days, and
discount codes two years after they ended unless a payment names them. Audit entries about payments, orders, memberships, Stripe and
sensitive settings stay.

## How cards are drawn

Every draw happens on the server (`server/domain/shuffle/`):

1. The browser may send `entropy`: a SHA-256 digest (Web Crypto) of the
   visitor's pointer or touch gesture and the time of the Draw click.
2. The server builds a seed as `HMAC-SHA256(32 random server bytes, entropy)`.
3. The seed drives a stream of `HMAC-SHA256(seed, block counter)` blocks.
   Indices come from rejection sampling, so a Fisher-Yates shuffle is unbiased;
   Tarot reversals come from the same stream.

A client cannot predict or steer the cards: the seed exists only once the server draws,
and is shown only after the cards are dealt.
The gesture adds participation, not measurably better randomness. It is
optional: drawing works without it, by keyboard, and over plain HTTP (where
Web Crypto is unavailable and the ritual is hidden). The digest is used once
and not stored. Each draw carries a number from the browser, so a request sent twice
gives the same cards. Each spread's deck is fixed on the server.

**Repeating a draw.** The seed of a draw is kept (`readings.draw_proof`) and shown to whoever
may open the reading, under "How these cards were drawn". The button there deals the cards
again in the browser with separate code (`client/features/draw/proof/replay.ts`) and compares
them; it needs HTTPS or localhost. This shows that the cards fit the seed, not that the server
did not choose the seed. The seed is never in a share link, and older readings have none.

## How natal charts are calculated

All calculation is on the server (`server/domain/astrology/`):

- **Birth time:** a manual UTC offset wins, then a chosen IANA time zone, then
  the zone of the birthplace ([tz-lookup](https://github.com/photostructure/tz-lookup),
  CC0). Daylight saving and offsets come from Node's time zone data, except for 111 zones
  whose clocks before 1972 it merges with a neighbour's: those come from
  `server/domain/astrology/data/historicalZones.json`, built from the tz database by
  `scripts/build-historical-zones.mjs`. Skipped or repeated clock times are flagged, and so
  are a birthplace on Xinjiang time (was it Beijing time?) and coordinates near a border
  with another clock. With no zone at all the time is read as UTC and the chart says so.
- **Birthplace search:** every birth form can look a city up by name, in English or
  Chinese (`GET /api/places`). The list is GeoNames `cities5000` (about 70,000 places,
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), credited on the form),
  built by `scripts/build-places.mjs` into `server/assets/places.tsv.gz` and read into
  memory when the server starts (about 60 MB). Places under 5,000 people are not listed; the
  latitude and longitude can still be typed.
- **Planets:** apparent geocentric longitudes (true ecliptic of date) for the Sun
  through Pluto and Chiron, with retrograde motion, from a table of NASA JPL's DE441
  (`server/domain/astrology/data/ephemeris.bin`, 6 MB, built from JPL Horizons by
  `scripts/build-ephemeris.mjs`), within an arcsecond of it from 1800 to 2200.
  [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT) gives the Earth's
  rotation and tilt and any date beyond the table. Also the Moon's mean north node, with the south and the true
  north node listed beside it. Since 1972 the difference between clock
  time and the planets' time follows the leap seconds (`deltaT.js`). Longitudes are
  stored with six decimals; the page shows two.
- **Ascendant, Midheaven and houses:** only when both birth time and location are
  given. Houses are Placidus; inside the polar circles, where Placidus is
  undefined, whole-sign houses are used and the chart says so
  (`houseSystemFallback` in the result).
- **Aspects** among planets, Chiron and the angles: conjunction, sextile,
  square, trine and opposition. In a birth chart the orb depends on the bodies: up to 8°
  with the Sun or Moon, 5° between outer planets; returns and composite charts use the same.
  All orbs are in `server/domain/astrology/orbs.js`. The full table is in
  [docs/skills/shared/charts.md](docs/skills/shared/charts.md). Saved charts are not recalculated
  when an orb changes.
  Aspects between moving bodies, and transits and progressions, say whether they are
  applying or separating; it is left open when the birth or transit time is not known
  well enough to tell.
- **Checks:** planet positions against NASA JPL Horizons at moments the table was not
  built from, and planets, mean node, angles and Placidus cusps against Swiss Ephemeris
  reference charts, all within an arcsecond (the Moon by the clock within 1.5, the true
  node within 60).

The result drives the report text, the AI prompt, and the tables and SVG chart
wheel in `client/features/astrology/`. Charts saved before this calculation
existed keep their three-point shape and are shown without a wheel.

### Transits and synastry

- **Transits** (`astrology_transit`): the planets on a chosen date and time
  (read in the birthplace's zone) against the birth chart, with the natal house
  each falls in. Orbs: 3° for conjunction, square, trine and opposition, 2° for
  sextile.
- **Synastry** (`astrology_synastry`): aspects between two birth charts and each
  person's planets in the other's houses. Orbs: 6° conjunction and opposition,
  5° square and trine, 4° sextile. There is no compatibility score.
- Both use the three report tiers, with their own price categories (default
  US$9 for the detailed report and US$29 for Deep Insights, editable in Admin settings). The detailed report is
  free for a new account's first 7 days, then bought (a visitor sees a preview).
- **Relationship report** (`astrology_relationship`, US$19 and US$39): synastry plus the
  dated contacts of the slower planets with both people over twelve months.
- **Year ahead** (`astrology_yearly`, US$19 and US$39): one chart over twelve months,
  month by month.
- The last two, and every PDF, are calculated in worker threads, so they do not hold up
  other visitors.
- A share link for any birth chart (natal, transit or synastry) omits every
  birth instant and time zone, and gives longitudes to 0.01° only. Planet positions are
  still shown, and they indicate roughly when someone was born.
- Chats and social sites show a picture beside a share link: the layout's name and its
  cards, or only the kind of chart. It never has the question or birth details.

### What the detailed report adds

Computed when the report is generated, and included in the AI prompt:

- **Secondary progressions** (one day after birth for each year of life), with
  the progressed personal planets and their contacts within 1° of the birth
  chart.
- **Solar and lunar returns**: the latest moment the Sun or Moon came back to
  its birth position, cast for the birthplace. Both need an exact birth time and
  place.
- A natal report looks from the day it is generated; a transit report from its
  transit date. A synastry report instead adds the **midpoint composite chart**
  (no composite houses).

Reports already generated are not rewritten.

## Ask a Reader

`/ask` takes one question (`personal_reading`, US$89) that a person answers.
It uses the same orders, verification, queue and publishing as Deep Insights.
Nothing is drawn or generated, there is no detailed report, and it cannot be
shared.

## Memberships and prices

Three levels: Normal, Advanced and VIP (`/membership`). Under Admin > Products > Membership an admin
sets the plan prices (monthly and yearly), the free trial (default 7 days of Advanced, once for each
account), the consultation price and, for each level, a discount percentage on every Deep Insights
category and on a consultation (100 makes it free). Report list prices stay under Admin > Settings >
Report pricing, and the detailed report (see below).

A membership is bought with an order and verified by an admin like any QR payment; an admin can also
give one (Admin > Users). The membership page lists an account's own periods and says whether a card
subscription renews the current one. Every six hours, members are told in the app (and by email when
SMTP is set up) that a membership ends within 7 days, a trial within about a third of its length (2 days
of 7), or either has ended; card subscriptions renew themselves and get no ending notice. These four
emails are worded in Admin > Settings > Templates (the built-in text is used until a template is enabled).
The membership page counts down a running trial. Admin > Products > Membership also shows members by level, trials
(with who had them and who bought afterwards), and what was paid in the last 30 days. Consultations (when a super admin opens them) are paid before an admin sees them. Prices are
worked out on the server only; the data export lists a customer's membership periods and removing
the account deletes them.

### Detailed reports

A visitor sees the first section of a detailed report as a preview. A new account reads detailed
reports free for its first 7 days (Admin > Products > Membership, "days a new account reads detailed reports
free"; 0 charges at once). The offer under a visitor's report names the number of days that is set,
and says nothing about free days at 0. While the site can send email, that and the free trial wait until
the account's email address is confirmed. After that each new detailed report costs its category's price under
Admin > Settings > Report pricing, less the member discount in the discount table (the "Detailed
report" row; VIP is free by default). Reports opened earlier stay open.

### Card payments (Stripe)

Off until a super admin turns it on under Admin > Stripe, so nothing here needs an `.env` entry. Enter
the secret key (`sk_test_…` in Test mode) and the webhook signing secret; keys are stored encrypted
and never shown again. In Test mode only the registered accounts named on that page can pay by card; their
orders are marked as test payments and left out of the income figures. In the Stripe dashboard add a webhook endpoint for `/api/stripe/webhook`
(API version 2024-06-20) with the events listed on that page. With it on, the payment dialog offers
"Pay by card" next to the QR codes, and memberships renew by themselves (Stripe subscription;
"Manage card subscription" opens Stripe's own page). A card order is paid only when Stripe's webhook
says so. Refunds from Admin > Orders are made at Stripe first. The public site address (Settings >
email) must be the real one, because Stripe sends the customer back to it. The server cannot reach
Stripe's webhook from inside a private network: use a tunnel or the Stripe CLI to test on UAT.

Discount codes are made under Admin > Products > Promotions: one code for everybody or codes that work once each, for three
months unless another end is chosen, with a channel to compare what they bring in. A customer applies a code or one of their own
coupons when paying; it is not added to a member discount, and on a membership it lowers the first payment only. New accounts get
a coupon for their first order, and customers get one for inviting a friend who pays. An admin gives or cancels a customer's
coupons under Admin > Users. A code keeps its price on an unpaid order for a day, and a refund or a cancelled order gives the
use back. A customer is told in the app, once, when a coupon they can still use ends within seven days. "Copy link" gives a link that brings a code along to the payment (`?promo=CODE` works on any
public page). The amounts of the welcome and invitation coupons, and how many one customer can earn, are set on the Promotions page.

## What the browser tab remembers

`client/state/` holds what a visitor has typed and drawn, so a refresh loses
nothing:

- The drawing and birth forms, the current result of each page, free reports
  shown without an account, and the last 20 readings ("Earlier in this tab").
- The number of a draw whose answer was lost, so that asking again after a refresh gives
  the same cards.
- One birth record is shared by natal charts, transits and the "You" side of
  synastry.
- It lives in `sessionStorage` only. Closing the tab or signing out removes it;
  so does a signed-in session ending or another account appearing. Work done
  before signing in is kept.
- Changes go through one reducer (`state/reducer.ts`); only `state/persist.ts`
  reads or writes storage, at most every 300 ms and when the page is hidden.
- The server stays authoritative: a reading it no longer has, or that belongs
  to someone else, is dropped from the tab. The dashboard is the lasting history
  of a signed-in user, and finds readings by words in the question, by type and by day.

## API DTOs

PostgreSQL rows remain `snake_case`. All JSON API responses pass through
`server/utils/dto.js`, which recursively converts keys to camelCase before
sending them. Client code must therefore consume `createdAt`, `resultBasic`,
`deepInsightsReport`, `amountCents`, and similar camelCase fields; it must not
read raw database column names.

## Tests

```bash
# All test files live under tests/server and tests/client.
# Server: unit tests, layering rules, deployment script, and PostgreSQL
cd server
npm test

# Client: card-art mapping, draw gesture collector, chart wheel geometry,
# tab state, the API client and layering rules (which also refuse inline styles)
cd client
npm test

# Client browser tests (uses local Chrome). Starts the development server
# unless one is already on port 3300; with CI=true it serves the built client.
cd client
npm run test:e2e

# Optional: run Playwright against another frontend origin
PLAYWRIGHT_BASE_URL=http://localhost:3300 npm run test:e2e

# Lint both packages (from the repository root)
npm run lint

# Client production build
cd client
npm run build
```

The PostgreSQL integration tests create random schemas inside
`TEST_DATABASE_URL`, write only to those schemas, then drop them. Most boot the API;
one exercises every route. They are skipped when `TEST_DATABASE_URL` is unset and
refuse to run against a database whose name does not end in `_test`. When a call to the API
gets no answer, the failure says whether the API is still running and what it last wrote.

GitHub Actions (`.github/workflows/ci.yml`) runs every suite, including the
PostgreSQL and browser tests, on each push and pull request. It publishes nothing itself;
UAT deploys a `main` commit, and production accepts one, only after this workflow passed it.

## Production deployment

| Site | Follows | How |
|---|---|---|
| UAT | `main`, within minutes of a push that passed CI | PM2, see [docs/AUTO-DEPLOY.md](docs/AUTO-DEPLOY.md) |
| Production, tarawing.com | `release`, moved by hand after checking UAT | Docker Compose, see [below](#the-tarawingcom-vps-traefik-already-on-the-server) |

The steps below are for a manual or new installation without containers. For a new VPS, see
[Docker Compose deployment](#docker-compose-deployment-vps).

Tarawing deploys as two Node.js services backed by PostgreSQL:

| Service | Default port | Production command |
|---|---:|---|
| Next.js frontend | `3300` | `npm start` in `client/` |
| Express API | `3301` | `npm start` in `server/` |

Do not use `npm run dev` or `node --watch` in production. Put both services
behind a process manager or supervisor such as systemd, Docker, or your
platform's process runner, and terminate TLS at a reverse proxy.

### 1. Prepare production environment

Create a PostgreSQL database and take a backup before the first deployment.
Populate `server/.env` from `server/.env.example`; at minimum set:

```dotenv
NODE_ENV=production
PORT=3301
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/tarawing
JWT_SECRET=<strong-random-secret>
ADMIN_TOKEN=<strong-bootstrap-admin-password>
ADMIN_USERNAME=admin
DB_REINIT=false
ALLOWED_ORIGIN=https://app.example.com
TRUST_PROXY=1
LOG_FORMAT=json
```

`JWT_SECRET` signs both user and admin sessions. `ADMIN_TOKEN` is the initial
super-admin password created on first boot, despite its historical name.
The server refuses to start in production if either value is missing, still a
placeholder or too short (`JWT_SECRET` 32 characters, `ADMIN_TOKEN` 12); see
[Replacing a weak JWT_SECRET](#replacing-a-weak-jwt_secret). `DB_REINIT=true` is also refused in production and must
never be used against a database containing real data.

#### Replacing a weak JWT_SECRET

Do this before deploying a version that checks the length, or the server will not
start. Keys saved in Admin (AI, SMTP, Stripe, two-step sign-in) are encrypted with
`SETTINGS_ENCRYPTION_KEY`, or with `JWT_SECRET` while that is empty.

1. If `SETTINGS_ENCRYPTION_KEY` is empty, set it to the **old** `JWT_SECRET`, so the
   saved keys stay readable. If it has a value, leave it alone.
2. Set `JWT_SECRET` to the output of `openssl rand -hex 32`.
3. Restart the API. Everyone, admins included, signs in again.

A short `SETTINGS_ENCRYPTION_KEY` gives only a warning in the log. To replace it,
turn off required two-step sign-in, change the value, then enter every saved key again.
A placeholder is refused: if the old `JWT_SECRET` was one, use a new key in step 1 and
enter the saved keys again.

The normal production boot creates missing tables, columns and indexes, seeds
admin settings/FAQ/articles, and does **not** seed the demo user. This project does
not yet have versioned migrations, so take a backup and apply deliberate schema
migrations before deploying breaking database changes.

### 2. Build and start the API

```bash
cd server
npm ci
npm run build
npm start
```

`npm run build` performs syntax validation across all API source files.
Express is plain JavaScript, so no compiled output is produced. A successful
startup logs `Tarawing API listening on :3301`. Verify database connectivity:

```bash
curl --fail https://api.example.com/api/health
```

### 3. Build and start the frontend

`NEXT_PUBLIC_API_BASE` is embedded into the browser bundle at build time. Set it
to the public API origin before `npm run build`; changing it later requires a
frontend rebuild.

```bash
cd client
npm ci
NEXT_PUBLIC_API_BASE=https://api.example.com npm run build
npm start
```

If the API is exposed at a different host, set the Express `ALLOWED_ORIGIN`
to the exact frontend origin (not `*`) and keep credentials enabled; both hosts must
be under the same domain, or the browser will not send the sign-in cookie. For a same-origin
deployment where Next serves `/api/*`, set `API_PROXY_TARGET` so Next can proxy
to the local Express service.

### 4. Reverse proxy layout

A typical public layout is:

```text
https://app.example.com  -> 127.0.0.1:3300
https://api.example.com  -> 127.0.0.1:3301
```

Example Nginx location blocks:

```nginx
location / {
    proxy_pass http://127.0.0.1:3300;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Use the equivalent block with `3301` on the API hostname. Keep the API proxy's
read timeout at 60 seconds (the Nginx default) or more: a busy server may take
30 seconds over a chart or PDF. Forward HTTPS headers
through the proxy and test both the frontend and authenticated API requests
after every deployment.

### 5. Production checks

```bash
# From the repository root
npm run lint
npm run build

# Server, with TEST_DATABASE_URL configured
cd server
npm test

cd ../client
npm test
npm run test:e2e
```

Every page is made when it is asked for and sent with `no-store`, because its scripts
carry a nonce for that one answer. Do not let a CDN cache HTML. Check it with:

```bash
curl -fsSI https://app.example.com/ | grep -i cache-control
```

Hashed files under `/_next/static/` can be cached for long periods.

An admin verifies each QR payment; the app does not detect bank transfers. Card
payments are confirmed by Stripe once it is set up. AI providers are configured in
**Admin → Settings → AI mechanism**, not through environment variables. Do not
advertise automatic payment confirmation or AI output until those settings are
configured and tested in the production environment.

## Docker Compose deployment (VPS)

Production runs this way since 2026-12-10. The next section describes that server; the
numbered steps after it are for a new VPS that has nothing in front of it yet.

```
visitor → (Cloudflare) → Nginx on the VPS ─┬─ /      → client container  127.0.0.1:3300
                                           └─ /api/  → server container  127.0.0.1:3301
                                                            │  Docker network shared-db
                                                    shared-postgres container (all sites)
```

| Path | What it is |
|---|---|
| `server/Dockerfile`, `client/Dockerfile` | One image each, Node 24 |
| `deploy/app/` | Compose project `tarawing`: `server` and `client` |
| `deploy/postgres/` | Compose project `shared-postgres`: one PostgreSQL 17 for every site, and `new-database.sh` |
| `deploy/backup/` | `backup.sh` (daily) and `restore-database.sh` |

### The tarawing.com VPS (Traefik already on the server)

On the production VPS, Traefik (another project's) holds ports 80 and 443 and gets the certificates,
and the shared PostgreSQL container `shared-postgres` is managed from that
project too. So steps 1, 2, 4 and 5 below do **not** apply there: do not start
`deploy/postgres/`, and do not install Nginx on the host.

`deploy/app/compose.traefik.yml` adds an Nginx container that Traefik sends
`tarawing.com` to. The checkout is `~/tarawing`; settings are in
`deploy/app/.env`, which includes:

```bash
COMPOSE_FILE=compose.yml:compose.traefik.yml
SITE_DOMAIN=tarawing.com
DATABASE_URL=postgresql://tarawing:<password>@shared-postgres:5432/tarawing
ALLOWED_ORIGIN=https://tarawing.com
TRUST_PROXY=1   # Nginx resolves the visitor's address and sends only that
```

**Releasing to production.** Pushing `main` updates UAT only. After checking the
change there, open the repository on GitHub → **Actions** → **上生产** →
**Run workflow**. Leave *commit* empty for the latest `main`, or give the commit
id checked on UAT.

The workflow checks that the commit is on `main`, passed CI and is newer than
what is released, then moves the `release` branch to it. Within about five
minutes the VPS sees that and runs `deploy/app/deploy.sh`, which builds it and
goes back to the previous images if the new ones are not healthy. A green
workflow run means the commit was released, not that it is running yet: see
`~/tarawing-deploy.log` on the VPS. A version that failed is not tried again
until a newer one is released, or run
`DEPLOY_FORCE=true bash ~/tarawing/deploy/app/deploy.sh`. `release` only moves
forward: to undo a release, revert on `main`, check UAT, and release that.

GitHub does not let a workflow push changes to workflow files. For a release
that changes `.github/workflows`, run `git push origin <commit>:release`.

The VPS runs both of these from cron:

```cron
2-59/5 * * * * $HOME/tarawing/deploy/app/deploy.sh >> $HOME/tarawing-deploy.log 2>&1 # tarawing-deploy
0 17 * * * $HOME/tarawing/deploy/backup/backup.sh >> $HOME/backups/tarawing-backup.log 2>&1 # tarawing-backup
```

**Daily backup** (17:00 UTC, shortly before the off-site copy is pulled): the `tarawing` database, `deploy/app/.env` and the
running images, kept 14 days (three versions of each image at most).
`deploy/backup/backup.env` on the VPS:

```bash
BACKUP_DIR="$HOME/backups/tarawing"
DATABASES="tarawing"
APP_PROJECTS="tarawing"
CONFIG_FILES="$HOME/tarawing/deploy/app/.env"
```

**Off-site copy.** The UAT server pulls those backups once a day, at 04:30
Sydney time, into `~/backups/tarawing-offsite` and keeps them 30 days: the database dump and
`.env`, not the images or `globals.sql.gz`. It runs a copy of
`deploy/backup/pull-offsite.sh`, which is not updated automatically:

```cron
30 4 * * * /home/wchen/bin/tarawing-offsite-backup.sh >> /home/wchen/.pm2/logs/tarawing-offsite-backup.log 2>&1 # tarawing-offsite-backup
```

Its key, `~/.ssh/tarawing_offsite`, has one line in the VPS's `authorized_keys`
that lets it read the backup folder and nothing else:

```
restrict,command="/usr/bin/rrsync -ro /home/wchen/backups/tarawing/daily" ssh-ed25519 <public key> tarawing-offsite
```

**Encryption.** Not switched on yet. With `BACKUP_PUBLIC_KEY` set, `backup.sh` keeps the database, the roles and
`.env` only as `.gpg` files, on the VPS and so in the off-site copy too. The private key opens them and must never be
on either server; **without it or its passphrase the backups cannot be opened by anyone.** To switch it on:

1. On your own computer (Git Bash has `gpg`), make the key and choose a passphrase. Keep `backup-private.asc` and the
   passphrase in a password manager, with a second copy offline, then delete the file:

   ```bash
   gpg --quick-generate-key tarawing-backup default default never
   gpg --armor --export tarawing-backup > backup-public.asc
   gpg --armor --export-secret-keys tarawing-backup > backup-private.asc
   ```
2. Copy the new `pull-offsite.sh` over the UAT server's copy **first**: the old one refuses encrypted backups.
3. Release, copy `backup-public.asc` to the VPS's home folder, and add
   `BACKUP_PUBLIC_KEY="$HOME/backup-public.asc"` to `backup.env`.
4. Run `backup.sh` once, and open that backup on your computer before trusting it.
5. The earlier, readable backups stay until they are 14 (VPS) and 30 (UAT) days old, unless you delete them.

A key file that is missing or wrong stops the backup, and the off-site copy fails if a readable backup follows an
encrypted one. To open a backup, in Git Bash on the computer with the key (PowerShell pipes damage the file):

```bash
gpg --output tarawing.dump --decrypt tarawing.dump.gpg
gpg --decrypt config.tar.gz.gpg | tar -xzO     # shows the .env
```

To restore from it, create the `tarawing` database user with the password in the
saved `.env`, then use `restore-database.sh`. The dump needs `pg_restore` from
PostgreSQL 17 or later: the UAT server has 16 and cannot read the copies it keeps.
A throwaway `postgres:17-alpine` container works; name it in `PG_CONTAINER`.

### 1. Prepare the VPS

1. Ubuntu 24.04 LTS is assumed. Install Docker Engine and the Compose plugin
   from [Docker's instructions](https://docs.docker.com/engine/install/ubuntu/)
   (or choose Hostinger's Docker template), plus `git` and `nginx`.
2. Create an ordinary user for deployment, add it to the `docker` group, and sign
   in with an SSH key. Membership of `docker` is equivalent to root.
3. In the VPS firewall allow only SSH, 80 and 443. Do not rely on `ufw` to
   protect published container ports: Docker bypasses it. The compose files
   publish on `127.0.0.1` only; keep it that way.
4. A `next build` needs a few GB of memory. On a small plan add swap first.
5. Clone the repository, for example to `/opt/sites/tarawing`.

### 2. Start the shared database (once per VPS)

```bash
docker network create shared-db
cd /opt/sites/tarawing/deploy/postgres
cp .env.example .env && chmod 600 .env
# set POSTGRES_PASSWORD (openssl rand -hex 32)
docker compose up -d --wait
```

Give each site its own role and database. Keep the password for the next step:

```bash
DB_PASSWORD="$(openssl rand -hex 24)"; echo "$DB_PASSWORD"
docker compose exec -e DB_PASSWORD="$DB_PASSWORD" postgres bash /scripts/new-database.sh tarawing
```

Other sites on the VPS run the same command with their own name, join the
`shared-db` network and connect to host `postgres`. Because every site depends on
this one container, restarting or upgrading it affects all of them.

### 3. Configure and start Tarawing

```bash
cd /opt/sites/tarawing/deploy/app
cp .env.example .env && chmod 600 .env
```

| Variable | Value |
|---|---|
| `DATABASE_URL` | `postgresql://tarawing:<DB_PASSWORD>@postgres:5432/tarawing` |
| `JWT_SECRET`, `SETTINGS_ENCRYPTION_KEY`, `ADMIN_TOKEN` | three different values from `openssl rand -hex 32` |
| `ADMIN_USERNAME` | the first super-admin's name |
| `ALLOWED_ORIGIN` | `https://your-domain` |
| `TRUST_PROXY` | `1` without Cloudflare, `2` with it (step 4) |
| `IMAGE_TAG` | the commit being deployed (`git rev-parse --short HEAD`) |
| `CLIENT_PORT`, `SERVER_PORT` | change only if another site uses 3300 or 3301 |

```bash
docker compose up -d --build --wait
curl -fsS http://127.0.0.1:3301/api/health
curl -fsSI http://127.0.0.1:3300/
```

The API creates and updates its tables when it starts.

### 4. Nginx and TLS

```nginx
server {
    server_name tarawing.example.com;

    location / {
        proxy_pass http://127.0.0.1:3300;
        proxy_set_header Host              $host;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    location /api/ {
        client_max_body_size 12m;
        proxy_pass http://127.0.0.1:3301;
        proxy_set_header Host              $host;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
    listen 80;
}
```

Then obtain a certificate, for example `sudo certbot --nginx -d tarawing.example.com`.

`TRUST_PROXY` must match the number of proxies that add to `X-Forwarded-For`:

- Nginx only: `1`.
- Cloudflare, then the Nginx block above: `2`. Also allow port 443 only from
  [Cloudflare's addresses](https://www.cloudflare.com/ips/), or someone who
  finds the server's address can forge theirs and avoid the per-address limits.

The UAT server differs: its `/api/` block does not add the header, so
`1` is right there even behind Cloudflare.

### 5. Daily backup

`backup.sh` writes to `~/backups` (change with `BACKUP_DIR`):

- `daily/<UTC time>/`: one `pg_dump` per database in the shared PostgreSQL (each
  checked to be readable), the roles, both `.env` files, the running commit and a
  list of images, with checksums.
- `images/`: a saved copy of each frontend and API image in use, stored once.

Anything older than `KEEP_DAYS` (14) is removed, only after a new backup succeeds.
Of each image, only the `KEEP_IMAGES` (3) versions most recently backed up stay,
so an older day may list one that is gone: build it again from its commit.
The containers keep no data of their own: all of it is in PostgreSQL, and the
code is in Git.

```bash
mkdir -p ~/backups
bash /opt/sites/tarawing/deploy/backup/backup.sh
crontab -e
```

```cron
15 3 * * * /bin/bash /opt/sites/tarawing/deploy/backup/backup.sh >> $HOME/backups/backup.log 2>&1
```

For other sites, create `deploy/backup/backup.env` with, for example:

```bash
APP_PROJECTS="tarawing othersite"
CONFIG_FILES="/opt/sites/tarawing/deploy/app/.env /opt/sites/tarawing/deploy/postgres/.env /opt/sites/othersite/.env"
```

**These backups are on the same disk as the site.** Losing the VPS loses both.
The backups contain customer data and every secret, so encrypt them
(`BACKUP_PUBLIC_KEY`, see "The tarawing.com VPS") before they leave the server.

Restore into a new database, check it, then point `DATABASE_URL` at it and run
`docker compose up -d`:

```bash
bash deploy/backup/restore-database.sh ~/backups/daily/<time>/tarawing.dump tarawing_restored tarawing
```

An encrypted dump (`.dump.gpg`) restores the same way where the private key is. Do
not put that key on the server: open the dump on your computer and copy it over.

On a new server, first create the shared database and the site's role (step 2).
A saved image is loaded with `gunzip -c <file>.tar.gz | docker load`. Practise a
restore before relying on the backups.

### 6. Updating and rolling back

On tarawing.com `deploy.sh` does this (see "Releasing to production"). By hand, run the tests (or check CI) first, then:

```bash
cd /opt/sites/tarawing && git pull --ff-only
bash deploy/backup/backup.sh
cd deploy/app
sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$(git rev-parse --short HEAD)/" .env
docker compose up -d --build --wait
```

To roll back, set `IMAGE_TAG` to the previous value and run
`docker compose up -d --no-build --wait`. This restores the code, not the
database. Remove old images now and then (`docker image ls`, `docker image rm`).

### 7. Moving the data from another server

1. Stop the old API and its auto-deploy cron job so nothing new is written.
2. On the old server: `pg_dump -Fc -d "<its DATABASE_URL>" -f tarawing.dump`,
   then copy the file to the VPS over SSH.
3. Create the role (step 2), then
   `bash deploy/backup/restore-database.sh tarawing.dump tarawing_live tarawing`.
4. Set the database name in `DATABASE_URL` to `tarawing_live` and start.
5. With new secrets, everyone signs in again, and the SMTP password and AI keys
   saved in Admin must be entered again.
6. Check the site on the VPS before changing DNS.

### Things to watch

- `API_PROXY_TARGET` is fixed when the client image is built.
- Never point a trial run at the live database: starting the API changes tables.
- Keep PostgreSQL on major version 17. Changing it needs a dump and restore.
- `docker compose down -v` in `deploy/postgres/` deletes every site's data.
- Use letters and digits in `.env` secrets; Compose reads `$` as a variable.
- The client build downloads fonts from Google Fonts.

### Outage alerts

The `monitor` service in `compose.yml` checks the API, which checks the
database, and the frontend every minute (other addresses: `WATCH_URLS`, separated by spaces). After three failures it mails the
notification address, and mails again once every check passes. Set it up in
Admin > Settings: SMTP on the Features tab, the address on the General tab, then
send a test. To try it, stop the frontend for five minutes
(`docker compose stop client`, then `docker compose start client`).

The API itself also mails that address when, within ten minutes, at least 5 requests
and 5% of all fail with a server error, or at least 10 and 20% take 2 seconds or longer;
at most once in six hours for each. Admin > Monitor shows the counts and the routes.

The `monitor` service runs on the same machine, so it cannot report the VPS, Traefik, Nginx or
Cloudflare being down.

## After going live

- [ ] `JWT_SECRET`, `ADMIN_TOKEN`, database passwords are new random values. The
      same goes for UAT.
- [ ] `ADMIN_TOKEN` only sets the password when the super-admin is first created.
      On a migrated database, open Admin → Admin accounts, add a new super-admin
      with a strong password, sign in as it and delete the old one.
- [ ] Once every admin password is strong, set up an authenticator and require
      [two-step sign-in](#two-step-sign-in).
- [ ] Admin → Users: disable the demo account (`demo@tarawing.app`) if present.
- [ ] Admin → Settings: prices, payment QR codes, support email, donation text.
- [ ] SMTP, public site URL and the admin notification email; send a test.
- [ ] AI provider key; generate one Deep Insights draft and review it. Not yet
      tried with a real provider.
- [ ] One full order: pay, verify in Admin, publish, open as the customer, PDF.
- [ ] Terms, privacy and FAQ read correctly.
- [ ] Sign-in limit works per visitor: failed attempts on one network do not
      block another (`TRUST_PROXY`).
- [ ] The backup cron produced a backup, and a restore of it was tried.
- [ ] A remote backup location is set up.
- [ ] Uptime monitoring of `/api/health`, and a look at disk space.
- [ ] Routine: OS and Docker updates, rebuild images for base-image fixes, check
      `backup.log`.

## Design

Warm pale-yellow header/page background, white cards, coral CTA buttons and
footer band, bold dark-ink borders and illustrated card assets — see
`app/globals.css`. Every component reads colors through CSS variables and
shared classes (`.btn-primary`, `.panel`, `.tag`, etc.) rather than literal
hex values. Tarot, Lenormand, and playing-card faces are supplied WebP images
loaded through `next/image` with skeleton and error states.

All public page containers, navigation, and footer content share the
`--content-width` variable (`1120px`) so their horizontal edges align at every
viewport width.

The homepage hero uses the supplied `three-engines.webp` artwork through
`next/image`; it retains its intrinsic aspect ratio and is treated as
decorative because the adjacent copy already explains the three engines.

## Fonts

Inter, Fraunces and Pirata One are loaded with `next/font` (`app/fonts.ts`) and
served from this site; **building needs access to Google Fonts**. Card names and
astro headings use `--font-tarot`, which is Pirata One. Basteleur is a real
free/open tarot-themed font you can add yourself; Tarotheque's license couldn't
be verified so it's never bundled.

PDF reports use the built-in Helvetica, and switch to Noto Sans SC (bundled in
`server/assets/fonts/`, SIL OFL 1.1) for text Helvetica cannot print. See
`docs/FONTS.md`.

## What a page downloads

- Each deck's card art manifest is a separate script, requested when a draw is
  sent or a saved card is shown. Pages without cards download none.
- Optimized images are sent as AVIF, or WebP to browsers without it. The server
  encodes each size once after a deployment, so its first visitor waits a
  little longer.
- Measured sizes for the change that introduced this are in `docs/PROGRESS.md`
  (Batches 62 and 63). They were taken on Next.js 15 and have not been measured
  again since the upgrade.

## Known limitations — please read before relying on this

- **Birth charts**: the Ascendant and houses are very sensitive to birth-time
  accuracy. Time zone boundaries are approximate, so a birthplace near a border
  may need the zone chosen by hand. Returns are cast for the birthplace, not
  where the person is now. Progressed angles are not calculated.
- **Tab memory**: reopening a closed tab or restoring a browser session can
  bring back the forms, including birth details. On a shared computer, a visitor
  who is not signed in should close the tab. A restored result is the copy made
  when it was drawn.
- **Payments**: QR methods are displayed for customers, but there is no live
  bank/payment-provider confirmation feed. An admin must verify every submitted
  payment in Orders before Deep Insights can be written.
- **Paid services**: the default prices of the year-ahead report, the personal
  reading and the relationship report are not market-researched. A personal
  reading is written by hand; three days are promised, and the admin is reminded a day before and once overdue.
  The answer to a follow-up is promised within three days of the question, with the same reminders.
  The customer is told in the app, once, when either is late; no new date is named.
- **Integration tests require configuration.** The PostgreSQL suites are skipped
  unless `TEST_DATABASE_URL` is set. The test database is protected by the
  `_test` name requirement and uses isolated temporary schemas.
- **Automatic deployment waits for CI.** The server's own run has no
  `TEST_DATABASE_URL` and no browser tests, so it releases a commit only after
  GitHub Actions has passed it. If GitHub cannot be asked, nothing is released.
- **A QR refund is a record only:** an admin returns the money by hand. A card payment is
  refunded through Stripe. Customers can ask for a refund; an admin decides. There are no
  partial refunds.
- **SMTP is not configured out of the box.** Mail delivery, password reset,
  email verification, and the Settings test button require a working SMTP
  account. Use the SMTP tab's test-email action after saving the server details.
- **Rate limits** are per address and account, and are no defence against a distributed flood.
- **Sign-ins:** customers see their signed-in devices under Account settings and can end one;
  admins have no such list. Changing or resetting
  a password signs out that account's other sessions, and so does setting up,
  resetting or requiring two-step sign-in for admins. "Sign out on every device" ends all of them at
  once. Admin tokens last 12 hours.
- **Two-step sign-in** is for admins only and shows a setup key rather than a QR
  code.
- **AI generation:** it has not been tried against a real provider since the
  limits or the prompt changed. Generating by hand can show a proxy error when
  more than one provider is tried, although the draft is saved. A restart during
  automatic generation leaves the order in the Deep Insights queue.
- **Wide admin tables on phones** (users, readings, content, visitors, monitor)
  scroll sideways inside the page. Orders and admin accounts show as cards.
- **Lint** covers `server/` and `client/`, not the tests or `scripts/`.
- **Dependency audit:** `npm audit` reported no known vulnerabilities for the
  lockfiles on 2026-12-01.
- **Card meanings**: all 78 tarot, 36 Lenormand and 52 playing cards have their
  own short meanings in the site's own words. The minor arcana were checked
  against Waite's *Pictorial Key to the Tarot*; cartomancy has no single canon.
  Readings stored earlier keep the meanings they were drawn with.
- **PDF export covers Latin, Chinese and Japanese** (with Greek and Cyrillic).
  Korean, Arabic, emoji and other scripts come out blank. Chinese text renders
  noticeably slower than Latin text, and there is no bold Chinese face.
- `npm install`, `next build`, local browser rendering, unit tests, Playwright,
  and PostgreSQL integration tests have been run in this environment.

## Report pipeline

Every reading goes through three tiers, free to paid to paid:

1. **Simple report (free, no account)** — shown as soon as a draw or chart is on
   screen. Written by a deterministic, non-AI algorithm
   (`server/services/reportService.js`): what the cards or points say together,
   then each one in its position, with a chart's caveats. Saved when signed in.
2. **Detailed report (free for a new account's first 7 days, then bought; a visitor sees a preview)** — deterministic guidance tailored to the
   question, with a direct response, central pattern, card-by-card or chart-point
   analysis, practical guidance, a seven-day plan, reflection questions and safety
   boundaries. It can be exported as a PDF. While it is free, when **Admin → Settings → General**
   has the donation prompt on, the message and the payment QR codes are offered
   beside it; a donation creates no order. A report that was paid for shows no donation prompt.
3. **Deep Insights report (paid once)** — an AI-written or hand-written
   interpretation. The customer pays by QR code, writes the order reference
   (`TW-XXXXXXXX`) on the payment and submits it; an admin verifies it in Orders.
   With auto-drafting on, a verified payment produces a **draft**. Nothing reaches
   the customer until an admin presses **Publish to customer** in Admin →
   Readings. The first publication notifies the customer.
   The published report takes **one follow-up question** (500 characters, included in
   the price). The answer is drafted the same way and also needs publishing
   (`server/services/followUpService.js`), within three days of the question.

Reports are stored as sections of paragraphs and lists (`readings.*_doc` JSONB columns,
`server/domain/reportDoc.js`) beside their plain text, so pages and PDFs lay them out
with headings and lists, and admins edit Deep Insights section by section. A PDF shows the
dealt cards (or the chart wheel for charts), headings and page numbers.

A question about self-harm or harming someone is answered with support contacts:
no cards are drawn, no chart is cast and nothing is stored
(`server/domain/safety/crisis.js`). Keyword matching is a safety net, not a
guarantee.

Prices are per category (tarot / astrology / spreads / transit / synastry /
forecast / personal / relationship), set in
**Admin → Settings → Report pricing**. An order that has not been submitted takes
the current price when the customer opens it again.

The AI prompt is built when generation runs (`deepInsightsPrompt.js`): rules in
the system prompt (language of the question, plain text, safety), and the reading
as one JSON data block. Refused, filtered, cut-off or very short replies are not
kept, Markdown marks are removed, and failures appear in Admin → Monitor. Admin
Readings shows the prompt for copying.

## User accounts

Signed-in users get a dashboard with two tabs: **Readings** (history, linking
into each reading's report pipeline) and **Account settings** (edit
name/email, change password — the server verifies the current password via
bcrypt before allowing a change). The nav shows a user-icon avatar + Logout
button once signed in, replacing the "Sign in" link.

Admins can protect their own sign-in with a one-time code; see
[Two-step sign-in](#two-step-sign-in). Customer accounts have no second step.

The login page links to password recovery. Password reset, email verification,
and resend-verification pages use the SMTP configuration and one-time token
flow. Registration asks for verification only when the General setting requires
it; otherwise the default remains non-blocking. Changing or resetting a password
ends that user's other sign-ins; the tab that changes it stays signed in.

Signed-in users can delete a reading from the dashboard or the reading page,
except while a payment for it is being verified or a paid Deep Insights report is
still unpublished. The dashboard shows unread payment and report messages.

## Visitor statistics

Each page opened on the public site sends `POST /api/track` (from
`client/features/analytics/PageViewBeacon.tsx`); admin pages are never counted.
What is stored per view (`page_views`): the time, the page, the host of the site
the visitor came from, phone/tablet/desktop, whether they were signed in, and a
16-character code made from the address and browser string with a key and the
day. The address and browser string are not kept, and the code differs from day
to day, so a person cannot be followed across days. "Visitors" in a range is the
sum of each day's distinct codes: someone who comes on three days counts three
times. Reading and share links are counted as `/readings/:id` and `/share/:key`,
never by their id. Bots, requests with Do Not Track or Global Privacy Control,
and more than 120 views in ten minutes from one address are left out.

Individual views are kept for 30 whole days. Every finished day is folded into
`visit_daily` and `visit_daily_pages` (kept for ever), at start and every six
hours, and when the admin opens the page. Admin > Visitors shows the daily totals
for 7 to 365 days, the most viewed pages, and for the last 7 days the pages,
referring sites, devices and the latest 200 views. Days are UTC.

The address is `req.ip`: Express trusts `TRUST_PROXY` proxies (default 1, the Nginx
block above), so it is the address Nginx saw and an `X-Forwarded-For` a client
sends itself is ignored. Set `TRUST_PROXY=0` if Express is reached directly and
`2` if requests pass through Nginx and then the Next.js proxy. The code is keyed with `JWT_SECRET`: if that value is
guessable, whoever can read the database can reverse the codes.

## Admin portal

`/admin/login` → `/admin` (Overview, Users, Messages, Orders, Readings, Deep Insights
Queue, Consultations, Content & FAQ, Settings, Products (Membership and Promotions), Visitors, AI usage, Monitor, and — super-admin only —
Admin accounts). Permissions are domain-scoped (`users`, `orders`,
`readings`, `consults`, `settings`, `content`) and enforced both in the API
(`requirePerm`) and hidden from the nav client-side for admins who lack them.
Products, Monitor, AI usage and Visitors, like the audit log behind Monitor, need `settings`; Messages and giving a customer a coupon need `users`, and writing to all customers a super admin.

Settings has six tabs: General, Report pricing, AI mechanism, Payment methods,
Features, and Templates. AI providers can be added, enabled, reordered, and
replaced without editing environment variables. Payment-method QR images are
uploaded from the admin screen and can also be enabled, disabled, and reordered.
Features manages SMTP (server, sender identity, reply-to address, public URL for
links, encrypted password, test delivery) and mandatory email verification;
Templates manages email and PDF templates and the texts of the notices customers find under the bell. A super admin writes to all customers
under Messages, an admin with the users permission to one under Users: shown under the same bell, without an email. General also holds the address that is
emailed when a payment is submitted or a draft is ready (needs SMTP). Overview
shows how many payments and reports are waiting. Orders opens on **Awaiting
verification**, can be searched by email, order reference or payment reference,
and shows the method name, submission time and reading link. Rejecting asks for an
optional reason that the customer sees. Refunding an old detailed-report order
and a Deep Insights order are independent. "Show removed orders" lists removed
orders, which can be restored.

A customer sees their orders under **Orders** in the dashboard and can ask for a refund of a
paid one there, with an optional reason, and withdraw the request until it is answered. Orders
outside the 7-day unused rule can be asked about too; the page says what the rule means for
them. A Deep Insights report, personal reading or consultation that was not delivered fits the
rule however old the order is. The admin finds requests on the overview and with the **Refund requested** filter, and
refunds the order or declines with a reason the customer sees. A declined order cannot be
asked about again on the site. While a request is open, the report or answer it is about
cannot be published.

### Two-step sign-in

Off until a super admin turns it on. Under **Sign-in and security**, set up an
authenticator app (any app that does time-based codes), save the eight recovery
codes, then turn on **Require it for every admin** with a current code. Turning
it on signs out admins who have not entered a code; each sets up an
authenticator at their next sign-in, so only do it once you trust every admin
password. A recovery code works once. A super admin can reset another admin's
authenticator under Admin accounts.

If the only super admin loses both the phone and the codes, turn the requirement
off in the database, sign in with the password, and set it up again:

```sql
UPDATE settings SET value = '{"requireTwoFactor": false}' WHERE key = 'admin_security';
```

The secrets are encrypted with `SETTINGS_ENCRYPTION_KEY` (or `JWT_SECRET` if it
is unset). Before changing that key, turn the requirement off.

See `docs/PROGRESS.md` for the full batch-by-batch build log.
