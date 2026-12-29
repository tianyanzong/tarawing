# Tarawing — Development Progress

Reference architecture: `tianyan` (Express + PostgreSQL + Angular). Tarawing
reimplements its patterns (JWT auth, admin RBAC, orders/payment state
machine, JSONB reports) for astrology/tarot, in English, with Next.js
instead of Angular. Full plan below, batch by batch. Each batch is marked
done/in-progress/todo as it's completed — update this file after every batch.

See `../AGENTS.md` for the actual coding rules/constraints this project
follows, and `../README.md` for setup and architecture from a human's
perspective. This file is the historical log of how it got here.

Design and plan documents named below live in `refs/superpowers/`, which is
local only and not part of the repository (earlier commits still contain them).

---

## Batch 1 — Backend core (DONE)
- [x] `server/db/index.js` — schema (users, admins, readings, orders,
      notifications, consultations, articles, faq, settings, audit_logs)
- [x] `server/db/seed-data.js` — FAQ + article seed content
- [x] `server/middlewares/auth.js` — user JWT + admin JWT/RBAC + rate limit
- [x] `server/middlewares/validate.js`, `server/schemas/index.js` — Zod validation
- [x] `server/data/tarotDeck.js` — 78-card deck (22 Major hand-written + 56 Minor from suit/rank tables)
- [x] `server/data/lenormandDeck.js` — 36-card deck
- [x] `server/data/playingCardsDeck.js` — 52-card cartomancy deck
- [x] `server/data/spreads.js` — Holy Triangle / Gypsy Cross / Hexagram / Solomon's Star / Seven Planets
- [x] `server/services/cardService.js` — crypto-secure shuffle & spread draw
- [x] `server/services/astrologyService.js` — Sun/Moon/Ascendant via Meeus low-precision formulas
- [x] `server/services/aiReading.js` — Anthropic API call, graceful degrade without key
- [x] `server/services/paymentService.js` — pricing and payment helpers
      (the original sandbox simulation was replaced by admin-verified QR
      payments in Batch 34)
- [x] `server/server.js` — full route set (auth, readings, orders, notifications, consultations, admin, content)
- [x] `server/utils/logger.js`, `.env.example`, `package.json`
- [x] Verified: `node --check` on all server files, deck sizes (78/36/52),
      Sun-sign solstice/Capricorn sanity checks, live spread draw output
- [ ] **Not yet verified**: no network in this environment to `npm install`
      or run against a real Postgres — needs a first real run on your end
      (steps in README)

## Batch 2 — Frontend core (DONE)
- [x] Design system (`app/globals.css`) — deep-indigo/brass palette, Fraunces+Inter
- [x] `lib/api.ts`, `lib/types.ts` — API client + shared types
- [x] `components/Nav.tsx`, `Footer.tsx`, `CardDisplay.tsx`, `AiReadingPanel.tsx`
- [x] `app/page.tsx` — homepage (orbit hero + three-engine grid)
- [x] `app/tarot/page.tsx` — single-card draw (Tarot/Lenormand/Playing Cards)
- [x] `app/spreads/[type]/page.tsx` — Sacred Layout Engine spreads
- [x] `app/astrology/page.tsx` — natal chart form + result
- [x] `app/login/page.tsx`, `app/register/page.tsx`
- [x] `app/dashboard/page.tsx` — reading history + sandbox unlock purchase

## Batch 3 — Frontend public content pages (DONE)
- [x] `app/library/page.tsx` — article list
- [x] `app/library/[slug]/page.tsx` — article detail
- [x] `app/faq/page.tsx` — FAQ accordion

## Batch 4 — Admin portal (DONE)
- [x] `lib/adminAuth.tsx` — admin identity context (fetches `/api/admin/me`, redirects to login if unauthenticated)
- [x] `app/admin/login/page.tsx` — outside the guarded route group on purpose
- [x] `app/admin/(dashboard)/layout.tsx` + `AdminShell.tsx` — guarded shell + permission-filtered side nav
      (route group used specifically so `/admin/login` is NOT wrapped by the auth guard — avoids a redirect loop)
- [x] `app/admin/(dashboard)/page.tsx` — overview stats (users/readings/paid orders/revenue/readings-by-type)
- [x] `app/admin/(dashboard)/users/page.tsx` — search, role change, delete
- [x] `app/admin/(dashboard)/orders/page.tsx` — filter by status, soft-delete
- [x] `app/admin/(dashboard)/readings/page.tsx` — detail view, admin notes, AI reading generation
- [x] `app/admin/(dashboard)/consultations/page.tsx` — inbox + reply
- [x] `app/admin/(dashboard)/content/page.tsx` — articles + FAQ CRUD (tabs)
- [x] `app/admin/(dashboard)/settings/page.tsx` — site settings incl. donation prompt
- [x] `app/admin/(dashboard)/admins/page.tsx` — super-admin-only account management with permission checkboxes

## Batch 5 — Build verification (DONE, within sandbox limits)
- [x] `npm install` attempted for both server and client — blocked by this sandbox's
      network policy (403 from registry.npmjs.org), not a project issue. You'll need
      to run this yourself.
- [x] Ran `tsc --noEmit` against the whole client tree using a global TypeScript
      install (fixed a deprecated `baseUrl` tsconfig option along the way).
      Every single reported error was "Cannot find module 'react'/'next'" or
      "Cannot find namespace JSX" — i.e. exactly what you'd expect with zero
      packages installed. **No real type errors, no syntax errors, no unclosed
      JSX, no prop mismatches were found once that noise is filtered out.**
      Confirmed by testing tsc against a deliberately-broken scratch file first,
      to make sure it wasn't silently skipping checks.
- [x] Server: all files pass `node --check`; deck sizes, spread draws, and
      astrology solstice/date sanity checks verified live (see Batch 1).
- [ ] **Genuinely not run**: `next build`, `next dev`, or the server against a
      real Postgres. First real end-to-end run is on you — see README "First run".

## Batch 6 — Packaging & handoff (DONE)
- [x] Root `package.json` (concurrently dev script)
- [x] Root `README.md` (setup, env vars, architecture notes, what's real vs. stubbed)
- [x] Root `.gitignore`
- [x] Zipped the full monorepo, presented to user

---

## Batch 7 — Terms/Privacy, visual polish, original card art (DONE)
- [x] `app/terms/page.tsx`, `app/privacy/page.tsx` — added
- [x] `Footer.tsx` — removed the `/admin/login` link (shouldn't be advertised
      to end users), added Terms + Privacy
- [x] Look-and-feel pass: sticky/blurred nav, a subtle fixed starfield
      background (pure CSS radial-gradients, no image assets), a slow
      opposing-direction rotation on the two outer orbit rings on the
      homepage, a trust-bar row under the hero, card hover-lift + staggered
      entrance animation. **Honest caveat**: astrorg.com is a JS-rendered SPA
      and `web_fetch` only returned its meta tags, not the rendered
      page — there was no way to see or copy its actual visual design in
      this environment, so this batch is general polish, not a recreation
      of that specific site.
- [x] `components/CardArt.tsx` — original SVG "sigil" icon per Major Arcana
      card (infinity loop for the Magician, wheel for Wheel of Fortune,
      inverted pentagram for the Devil, etc.), built from primitives
      (circles/lines/stars), plus suit icons for Tarot minor arcana and a
      styled ♥♦♣♠ glyph for playing cards. **Honest caveat**: astrogpt.ai's
      actual card images are that product's proprietary artwork — there was
      no way to use them (couldn't fetch/scrape image assets, and doing so
      would raise real copyright concerns regardless). Lenormand's 36 named
      cards use a plain initial-letter seal rather than 36 bespoke icons —
      scoped down deliberately since Lenormand is a secondary deck here.
- [ ] Not verified visually — same sandbox limitation as Batch 5 (no
      `next build`/browser). The SVG coordinate math was worked through by
      hand (star/pentagram point generators, arc directions) rather than
      rendered and eyeballed.

## Batch 8 — Account management, admin isolation, accent color, tarot fonts, ornamentation (DONE)
- [x] `PUT /api/auth/me` (update name/email, checks email uniqueness) and
      `POST /api/auth/change-password` (verifies current password via
      bcrypt before allowing change) — new server endpoints + zod schemas
- [x] `components/AccountSettings.tsx` — profile + password forms, wired
      into `app/(site)/dashboard/page.tsx` as a second tab ("Account settings")
- [x] Nav: logged-in state now shows a circular user-icon avatar (links to
      dashboard) + an explicit "Logout" button, replacing the old plain
      "Dashboard"/"Sign out" text links
- [x] **Route restructuring for admin isolation**: moved every public page
      into `app/(site)/` with its own `layout.tsx` (Nav+Footer); root
      `app/layout.tsx` is now bare. `app/admin/...` sits outside `(site)`,
      so admin pages never render the end-user nav/footer — done via Next's
      route groups rather than a conditional check, so it can't regress.
- [x] Footer: dropped the `/admin/login` link (already done in Batch 7),
      confirmed still correct after the restructuring
- [x] Introduced `--sky`/`--sky-bright` light-blue accent; `.btn-ghost`
      (used for every secondary/plain button site-wide) now reads as
      light-blue instead of neutral/whitish; native checkboxes get
      `accent-color: var(--sky)`; added a `.tab-btn` segmented-control
      style (light-blue idle, gold active) used by the dashboard tabs and
      the admin content page's tabs
- [x] `--font-tarot` stack (`Tarotheque` → `Basteleur` → `Pirata One` →
      serif fallback) applied to tarot card names (`CardDisplay`/globals.css),
      spread/tarot/astrology page headings, and zodiac sign labels.
      **Fact-checked rather than assumed**: Basteleur is confirmed real and
      free (Velvetyne Type Foundry, designed around Tarot de Marseille) but
      isn't on a public CDN, so it's wired as self-hosted-if-present, not
      bundled (no way to download binary assets in this sandbox). Tarotheque
      reads as commercial — declared in the stack in case the user owns a
      license, never bundled or hotlinked. `FONTS.md` explains exactly what
      to add and where; Pirata One (genuinely free, Google Fonts) is what
      actually renders until then.
- [x] Screenshot-inspired ornamentation (adapted, not copied, into the
      existing dark cosmic palette rather than switching to the
      screenshot's mint/cream/coral scheme, which the user didn't ask for):
      `.badge-ring` circular icon frames for the homepage's three engines,
      `.divider-flourish` small rule-plus-glyph section divider, a
      `.panel-spotlight` cream "Hello," welcome panel, and a `.btn-ribbon`
      pointed-pill button style (not yet used on a page — available for a
      future primary CTA).
- [x] `tsc --noEmit` re-run after all of the above — same pre-existing
      "no packages installed" noise as every prior batch, no new genuine
      errors, including on every moved/new file (confirmed via `--listFiles`).

## Batch 9 — Full identity swap: mint / cream / coral (DONE)
- [x] User explicitly asked to abandon the dark indigo/gold "cosmic" theme
      entirely and switch to the screenshot's mint-header / cream-body /
      coral-accent / black-ink-line-art identity — not an adaptation this
      time, a replacement.
- [x] Confirmed first (via `grep` across every `.tsx`) that **zero colors
      were hardcoded inline** anywhere in the app — everything routes
      through the CSS variables and shared classes in `globals.css`. That
      meant the entire re-theme could be done by rewriting that one file,
      with no component files touched, and every page (including the whole
      admin portal, which shares the same variables) re-skins automatically.
- [x] New palette: `--ink` (page bg) is now warm ivory, `--ink-panel` pure
      white, `--hairline` a bold dark-ink line (doing double duty as the
      site's "black line art" motif on borders/dividers/orbit rings),
      `--parchment`/`--parchment-dim` flipped from light-on-dark text to
      dark-ink-on-light text, `--gold`/`--gold-bright` repointed from gold
      to coral (kept the old variable *names* so nothing else had to
      change), new `--mint`/`--mint-deep` for the nav band and badge-ring
      icons, `--sky`/`--sky-bright` deepened so the light-blue secondary
      buttons (from the prior request) stay readable on a light background
      instead of a dark one.
- [x] Removed the starfield radial-gradient body background (it read as
      "dark cosmic," which the new identity isn't) in favor of a flat ivory
      page background, matching the screenshot's plain body.
- [x] Nav is now a solid mint band with a bold dark-ink bottom border
      (screenshot's header band); footer is now a full coral band with
      white text (screenshot's footer band) — both done via CSS only.
- [x] Card art icons (`CardArt.tsx` sigils) now render in dark ink rather
      than gold/coral, closer to the screenshot's black line-art icons;
      `.badge-ring` (homepage engine icons) now sits on a mint circle with
      a dashed dark-ink outer ring, echoing the screenshot's mint icon-circle.
- [x] Verified CSS brace balance (108/108) as a basic sanity check; a real
      visual check still isn't possible in this sandbox (see Batch 5/7 note).

## Batch 10 — Documentation: README, AGENTS.md (DONE)
- [x] `README.md` — updated intro to reflect the mint/cream/coral identity
      (Batch 9) instead of describing the old dark theme; added a "Design"
      section pointing at `globals.css`'s variable-driven architecture; added
      a "User accounts" section documenting the dashboard's account-settings
      tab (Batch 8); added a pointer to `AGENTS.md` near the top.
- [x] `AGENTS.md` — created, modeled on the reference project's own
      `AGENTS.md` structure (tech stack, agent interaction rules,
      layered architecture rules, project control commands, critical
      constraints) but rewritten for what this project actually is
      (Next.js/React, not Angular; raw `pg` SQL, not an ORM; the actual
      route-group admin-isolation pattern from Batch 8; the actual
      single-JSONB-table `readings` design from Batch 1). **Deliberately
      did not carry over** the reference file's closing section
      instructing agents to never take screenshots or render visual
      output — that reads as an instruction injected into a data file
      rather than a real project convention, and following it would
      actively hurt work on a visual product like this one.

## Batch 11 — Docs moved into docs/ (DONE)
- [x] Created `docs/` at the project root; moved `README.md`, `AGENTS.md`,
      `PROGRESS.md`, `FONTS.md` into it. Cross-references between these
      four files needed no path changes (still siblings, same folder).
- [x] Fixed the one external reference that broke: `client/public/fonts/README.md`
      said "see FONTS.md at the project root" — updated to `docs/FONTS.md`.
- [x] Left `client/public/fonts/README.md` itself where it is — it's a
      placeholder note pinned to that specific asset folder (explains what
      belongs in `public/fonts/`), not project-level documentation, so
      moving it out would defeat its purpose.
- [x] **Trade-off worth knowing**: GitHub (and most git hosts) only
      auto-renders `README.md` on the repo homepage when it's at the
      repository root. With it in `docs/`, that auto-render goes away
      unless you add a stub `README.md` back at the root that just points
      to `docs/README.md`. Not done here since it wasn't asked for — flagging
      it in case it matters for wherever this ends up hosted.

## Batch 12 — Correction: AGENTS.md and README.md back at root (DONE)
- [x] Batch 11 moved all four root `.md` files into `docs/`. The user
      corrected that: `AGENTS.md` and `README.md` stay at the project
      root; only `PROGRESS.md`, `FONTS.md`, and future dev-process docs
      go in `docs/`. Moved `README.md`/`AGENTS.md` back to root accordingly.
- [x] Fixed every cross-reference this touched:
      - `README.md` (root) → `docs/PROGRESS.md`, `docs/FONTS.md` (was bare `PROGRESS.md`/`FONTS.md`)
      - `AGENTS.md` (root) → `docs/PROGRESS.md`, `docs/FONTS.md` (same fix, several occurrences)
      - `docs/PROGRESS.md`'s own top-of-file pointer → `../AGENTS.md`, `../README.md`
      - `client/public/fonts/README.md` → already said `docs/FONTS.md`, correct
        as-is since `FONTS.md` never left `docs/`; no change needed.
      - `docs/FONTS.md` and `docs/PROGRESS.md` cross-reference each other by
        bare filename — still correct, they're siblings in the same folder.
- [x] Added `docs/` and the root `.md` files to the project-layout tree
      in `README.md` for accuracy.
- [x] This keeps the GitHub-auto-render convention intact (`README.md` at
      root) — the trade-off flagged in Batch 11 no longer applies.

## Batch 13 — Nav reorder, Astrology absorbs Seven Planets, Spreads consolidated (DONE)
- [x] Nav order: Astrology now comes before Tarot (was Tarot, Spreads,
      Astrology → now Astrology, Tarot, Spreads).
- [x] `/astrology` now has a Natal Chart / Seven Planets mode selector
      (`.tab-btn`s). Seven Planets moved out of the spread-card system's
      URL space entirely — it was never really a "Sacred Layout" spread in
      spirit, it's the bridge between cards and astrology, so it now lives
      where it conceptually belongs. Homepage's "Seven Planets Layout" link
      updated to `/astrology?mode=seven_planets`.
- [x] Removed `app/(site)/spreads/[type]/` entirely; replaced with a single
      `app/(site)/spreads/page.tsx` with a dropdown selector, in the
      requested order: Holy Triangle, Gypsy Cross, Hexagram, Star of
      Solomon. Each option shows its own intro/blurb and card count.
      Supports `?type=` for deep-linking (homepage Sacred Layout Engine
      links updated to `/spreads?type=...`).
- [x] **Deck selector removed from the UI entirely** for these four spreads
      — deck is no longer a user choice. Enforced **server-side**, not just
      hidden in the UI: `cardService.js` now has a `SPREAD_DECK` map
      (holy_triangle/hexagram/solomon_star → `tarot`, gypsy_cross →
      `playing_cards_36`, seven_planets → `tarot`) and `drawSpread()` no
      longer accepts a deck argument at all — it always resolves the deck
      from that map, so a hand-crafted request can't override it. Dropped
      the now-unused `deck` field from the `createReading` zod schema.
- [x] Added `PLAYING_CARDS_36_DECK` to `server/data/playingCardsDeck.js` —
      the standard 52-card deck with ranks 2/3/4/5 removed (9 ranks × 4
      suits = 36), derived by filtering the existing 52-card deck rather
      than duplicating card data. Verified count (36) and rank set
      (A,6,7,8,9,10,J,Q,K) with a live script, and verified `gypsy_cross`
      actually draws from it while `holy_triangle`/`seven_planets` draw
      from Tarot, end to end.
- [x] `tsc --noEmit` re-run — same pre-existing dependency-not-installed
      noise as every prior batch, zero genuine errors on the new/changed
      files (confirmed via `--listFiles` that no stray `[type]` route survived).

## Batch 14 — Three-tier report pipeline: free simple report → paid detailed report → paid Deep Insights (DONE)
This was the biggest single change to the data model and route surface so
far — a genuine freemium pipeline replacing the old single flat-fee
"detailed unlock" + free-for-anyone AI button.

**New report tiers:**
- [x] **Simple report (free)** — `server/services/reportService.js`, a
      deliberately non-AI, deterministic/template-based generator. Two
      functions (`generateSimpleReport`/`generateDetailedReport`) dispatch
      on reading type: card readings (tarot/lenormand/playing-cards/all
      four spreads/seven-planets) get position-aware templated prose;
      `astrology_natal` gets a new `data/zodiacTraits.js` (12 signs ×
      element/modality/trait, general astrological convention, not quoted
      from any source) combined with a simple element-pair compatibility
      note. Tested end-to-end against a real spread draw and a real natal
      chart — reads coherently, not like generic filler.
- [x] **Detailed report (paid, tier `detail`)** — same algorithm, deeper:
      adds first/last-card synthesis and a reversed-card note for spreads,
      Sun+Moon element-combination analysis for astrology. Generated
      automatically the instant the `detail` order is paid (no separate
      "generate" click needed — it's fast and deterministic).
- [x] **Deep Insights report (paid, tier `deep_insights`)** — the existing
      AI path (`aiReading.js`), now gated behind its own order instead of
      being free to any signed-in user. Ordering it requires the `detail`
      tier already unlocked (enforced server-side in `POST /api/orders`).
- [x] **PDF export** — `server/services/pdfService.js` using **pdfkit, a
      new dependency** added to `server/package.json` (flagged — you'll
      need to `npm install` it). Simple styled one-pager: title, metadata,
      the detailed report text, a footer noting it's algorithmic, not AI.

**Pricing & admin control (exactly what was asked for):**
- [x] Reading types collapse into 3 pricing categories (`server/data/categories.js`):
      tarot (single-card draws), astrology (natal chart + seven planets),
      spreads (the 4 Sacred Layout spreads).
- [x] `settings.pricing` — admin-editable cents-per-category-per-tier,
      seeded with defaults. `settings.aiMechanism.autoGenerateOnPayment` —
      admin toggle controlling whether a paid Deep Insights order
      auto-generates via AI immediately, or waits in the admin queue.
      `pricingService.priceFor()` reads this live at order-creation
      time — no static price list anymore.
- [x] Admin Settings page: new "Report pricing" table (3×2 inputs) and
      "AI mechanism" toggle with a plain-English explanation of what each
      state does, in addition to the existing general-settings section.
- [x] Admin "Deep Insights Queue" (new nav item + page): lists paid orders
      whose report hasn't been generated yet (auto-gen off, or a prior
      AI attempt failed), with a deep link into the Readings page's
      detail view, which now has both a "Generate via AI" button and a
      manual textarea + "Save manual text" — satisfies "generate a report
      manually or via AI automatically."

**Schema changes:**
- [x] `readings` table: `result_detailed`/`ai_reading` columns replaced
      with `simple_report`/`detailed_report`/`deep_insights_report`
      (TEXT). `status` simplified to `'new' | 'detail_unlocked'`.
- [x] `orders.product_code` is now `${tier}_${category}` (e.g.
      `detail_tarot`, `deep_insights_astrology`) resolved dynamically,
      not a static code from a fixed product list.

**New/changed routes** (see `server/server.js` and `AGENTS.md` for the
architectural rules this followed): `POST /api/readings/:id/simple-report`,
`GET /api/readings/:id` (now returns a full gated access+pricing summary
via a new `buildReadingView` helper), `GET /api/readings/:id/export-pdf`,
`GET /api/pricing`, tier-based `POST /api/orders`, admin
`GET /api/admin/deep-insights-queue`,
`POST /api/admin/readings/:id/deep-insights/generate-ai`,
`POST /api/admin/readings/:id/deep-insights/save-manual`. Removed:
`GET /api/products` (dead, never called from the client — confirmed with
`grep` before deleting), `GET/POST /api/readings/:id/detailed` and
`/ai-reading` (superseded, also confirmed dead before removal).

**Frontend:** `components/ReportFlow.tsx` (new) replaces
`AiReadingPanel.tsx` (deleted) in all three draw pages — renders the whole
free → paid → paid pipeline, price-aware (never hardcodes a dollar amount;
reads `view.pricing` from the server). New `app/(site)/readings/[id]/page.tsx`
so the dashboard can link into a past reading's report pipeline instead of
unlocking inline with a hardcoded price. `lib/api.ts` got a `downloadFile()`
helper for the PDF (the existing `request()` helper assumed JSON responses).

**A real bug caught and fixed along the way:** every owner-scoped reading
query did `WHERE user_id=$2` — which can never match a `NULL`. Since
drawing cards/charts never requires login (by design — "no account needed
to draw" is a stated trust-bar promise on the homepage), an anonymous
draw's `user_id` is `NULL`, meaning it could **never** be upgraded to a
report even after the person signed in. Added `claimAndFetchReading()` —
matches on `(user_id=$2 OR user_id IS NULL)` and claims the row for the
authenticated user on first action. Applied to every endpoint that
mutates a reading post-draw (simple-report, export-pdf, share, delete,
order creation).

**Verification:** every server file passes `node --check`; `reportService.js`
tested live against a real spread draw and real chart computation (output
inspected, reads coherently); `tsc --noEmit` across the whole client tree —
zero genuine errors, confirmed via `--listFiles` that every new/changed
file was actually type-checked (not silently skipped) and that no stale
references to the old field names (`detailed_unlocked`, `ai_reading`,
`result_detailed`, `productCode`, `PRODUCTS`, `findProduct`) survived
anywhere in either `client/` or `server/`.

**Not yet done / still sandbox-limited:** same as every prior batch —
`next build`/a live Postgres run have not actually been executed in this
environment. Additionally: `pdfkit` has never actually been exercised
(no network to `npm install` it here), so the PDF export is correct by
code review and API familiarity, not by a rendered PDF I've looked at.

## Batch 15 — Simple report: anonymous-viewable, login only required to save (DONE)
Batch 14 had accidentally gated even the *free* simple report behind
login, which didn't match the site's existing "no account needed to draw"
promise. Corrected:
- [x] `POST /api/readings/:id/simple-report` changed from `requireActive`
      to `optAuth`. An anonymous caller gets the generated text back but
      it is **not persisted** and the reading is **not claimed** — only a
      signed-in caller's result is saved (and claims an anonymous reading
      for their account at the same time, via the existing
      `COALESCE(user_id, $uid)` pattern). Response now includes a `saved`
      boolean so the client knows which happened.
      Safe to regenerate repeatedly either way: `reportService` is fully
      deterministic (no randomness, only derived from the reading's own
      stored data), so an anonymous visitor calling it twice gets
      byte-identical text both times.
- [x] `components/ReportFlow.tsx`: removed the blanket "sign in first"
      gate. Everyone can click "Generate report" and read the result
      (held in local state for the anonymous case, since it's never in
      the persisted `view`). Once the free report is showing, an
      anonymous visitor sees a sign-in prompt — now naming the actual
      live prices for both paid tiers rather than generic text — instead
      of the detail/Deep-Insights buttons, which still require an
      account (unchanged: `/api/orders` was always `requireActive`, since
      a real order needs a real account regardless).
- [x] Verified: `node --check` on `server.js`, `tsc --noEmit` clean across
      the client (no genuine errors beyond the usual missing-deps noise).

## Batch 16 — Image-backed cards, responsive logos, build verification (DONE)
- [x] Replaced generated Tarot and playing-card artwork with the supplied
      WebP assets under `client/app/assets/images/`. A typed resolver maps
      Major Arcana numbers, Minor Arcana suits/ranks, ordinary playing cards,
      and the renamed `joker_black` / `joker_red` files.
- [x] Added `CardImage` with static `next/image` imports, intrinsic aspect
      ratios, `object-fit: contain`, skeleton loading, lazy loading after the
      first card, and an accessible error fallback. Removed the old
      `CardArt.tsx` geometric tarot/playing-card renderer.
- [x] Added `BrandLogo` with horizontal, square, and circular variants.
      The public Nav uses the horizontal asset, AdminShell uses the square
      asset, and the user dashboard uses the circular asset. Added
      `client/app/favicon.ico` from the supplied favicon asset.
- [x] Fixed the Next 15 production-build blocker around `useSearchParams()`
      by adding Suspense boundaries to the Tarot, Spreads, Astrology, and
      admin Readings pages.
- [x] Added focused card-art mapping tests using the existing TypeScript and
      Node runtimes, plus `client/tsconfig.test.json`; no new runtime or test
      dependency was introduced.
- [x] Verified: `npm test` passes 5/5, `npx tsc --noEmit` passes, and
      `npm run build` completes all 25 static pages. Browser checks confirmed
      the horizontal logo at desktop/mobile sizes, no horizontal overflow, and
      a real mocked Tarot card image loading at a 300:527 aspect ratio.

## Batch 17 — Smoke tests, unified auth providers, cursor pagination (DONE)
- [x] Added `@playwright/test` to the client and six browser smoke tests under
      `client/e2e/routes.spec.ts`. They cover query-param routes, user/admin
      session restoration, both logout paths, Tarot image loading, responsive
      logo sizing, and "load more" pagination behavior.
- [x] Consolidated user and admin auth in `client/lib/auth.tsx`, backed by the
      narrow `client/lib/authStorage.ts` adapter. UI components no longer read
      or write `localStorage`; the public site has `UserAuthProvider`, the
      admin root has `AdminAuthProvider`, and the protected admin route group
      uses `AdminGuard`.
- [x] Changed readings, user orders, admin users, admin orders, and admin
      readings list endpoints to compound `(created_at, id)` cursor pagination.
      Responses now use `{ items, nextCursor }`, with a default page size of 25,
      a maximum of 100, and explicit 400 responses for malformed cursors.
- [x] Added supporting PostgreSQL indexes for the new pagination order and
      server-side pagination unit tests using Node's built-in test runner.
- [x] Updated the home navigation band to use the main pale-yellow `--ink`
      background and doubled the horizontal logo size to 84px desktop / 68px
      mobile.
- [x] Verified: server pagination tests pass 5/5, client card-art tests pass
      5/5, Playwright passes 6/6, TypeScript passes, and `next build` completes.

## Batch 18 — Lenormand card artwork (DONE)
- [x] Added static imports for all 36 Lenormand WebP assets under
      `client/app/assets/images/lenormand/`.
- [x] Extended the card resolver to map Lenormand's canonical `n` field
      (1-36), including filename exceptions: `22_path.webp` for Crossroad and
      `30_lilies.webp` for Lily.
- [x] Replaced the Lenormand text fallback with the same responsive
      `next/image`, skeleton, reversed-card, and error handling used by Tarot
      and playing cards. Text fallback now applies only to malformed or unknown
      card data.
- [x] Added card-art unit coverage and a Playwright test that draws Crossroad
      from `/tarot?deck=lenormand` and verifies its artwork loads.

## Batch 19 — Horizontal logo clarity (DONE)
- [x] Corrected the horizontal logo's `next/image` `sizes` metadata to match
      its actual 356px desktop / 289px mobile rendered width. The previous
      180px hint caused a 384px image to be enlarged on high-DPI screens.
- [x] Increased horizontal logo optimization quality from the default 75 to
      90. At DPR 2 the browser now requests a 750px-wide candidate for a
      356px CSS display width instead of upscaling the 384px image.
- [x] Tightened the Playwright logo test to require at least a 350px intrinsic
      width, preventing the `sizes` regression from returning.

## Batch 20 — Demo seed data, API DTOs, PostgreSQL integration tests (DONE)
- [x] Expanded the demo seed to six stable readings across every reading
      family, three orders, three notifications, and one answered consultation.
      Re-running the seed is idempotent through stable IDs and
      `ON CONFLICT DO NOTHING`.
- [x] Added `server/utils/dto.js` as the API boundary serializer. Database rows
      remain snake_case, while every JSON response is recursively emitted in
      camelCase before reaching the client.
- [x] Moved all shared resource payloads into `client/lib/types.ts` and
      migrated every client page and Playwright fixture to camelCase fields.
- [x] Extracted cursor list SQL into `server/repositories/lists.js` so routes
      and integration tests execute the same queries.
- [x] Added `server/test/postgres.integration.test.js`. It requires
      `TEST_DATABASE_URL`, refuses database names not ending in `_test`,
      creates a random schema, verifies schema/init/demo idempotency, exercises
      cursor queries, checks DTO output, then drops only its temporary schema.
- [x] Updated README with current setup, seeded demo data, API DTO rules, test
      commands, and `TEST_DATABASE_URL` configuration.
- [x] Verified against the local `tarawing_test` database: 8/8 server tests
      pass, including the integration test; development database `tarawing`
      was not modified.

## Batch 21 — Development ports moved to 3300/3301 (DONE)
- [x] Frontend development port changed from 3000 to 3300.
- [x] Express API port changed from 3001 to 3301 in both the runtime default
      and `server/.env.example` / local `server/.env`.
- [x] Updated the Next.js `/api/*` proxy target, Playwright base URL and
      dev-server command, and README startup/troubleshooting instructions.
- [x] Added explicit Next image qualities for the logo/card variants to remove
      the Next 16 preparation warning.

## Batch 22 — Backend build command and production deployment docs (DONE)
- [x] Added `server/scripts/build.js`, which syntax-validates all 23 backend
      JavaScript source files, and wired it to `npm run build` in `server/`.
- [x] Added a root `npm run build` command that runs backend validation and the
      frontend production build in sequence.
- [x] Set client `dev` and `start` scripts to port 3300 directly, so plain
      `npm run dev` / `npm start` no longer depend on extra CLI arguments.
- [x] Added README production deployment details for environment variables,
      separate frontend/API builds, process supervision, same-origin versus
      cross-origin API configuration, reverse proxy routing, health checks,
      database backup/migration caveats, and sandbox-payment limitations.
- [x] Verified `cd server && npm run build` succeeds and the root build
      completes both backend validation and all 25 frontend pages.

## Batch 23 — Crisp horizontal Logo tagline (DONE)
- [x] Confirmed the production site already serves the `750w / q90` logo image.
      The remaining blur came from the source image's tiny red banner text:
      roughly 651x62 source pixels, displayed at about 167x16 CSS pixels.
- [x] Replaced that raster tagline with a positioned HTML text overlay matching
      the source banner geometry, using the exact red background and black text.
      The main artwork remains the supplied WebP asset.
- [x] Added desktop/mobile Playwright assertions for tagline visibility, text,
      colors, font size, image resolution, and overflow.
- [x] Documented post-deploy HTML verification and Cloudflare/CDN cache purge
      requirements; the remote site must be redeployed before this local fix is
      visible.

## Batch 24 — Removed generated Logo tagline overlay (DONE)
- [x] Removed `brand-logo-horizontal__tagline`, its positioning styles, red
      background variable, and the related Playwright assertions.
- [x] Restored the horizontal Logo to a single image so the user can supply the
      revised Logo artwork manually without duplicate tagline content.

## Batch 25 — Unified page content width (DONE)
- [x] Introduced `--content-width: 1120px` as the shared width for page
      containers, navigation, and footer content.
- [x] Changed the former `container--narrow` width from 720px to the shared
      1120px width and removed the 380px/420px inline limits on login, register,
      and admin login pages.
- [x] Added a Playwright regression test comparing actual navigation, main
      content, and footer widths across representative public pages.

## Batch 26 — Lenormand Pair and Sacred Layout link fix (DONE)
- [x] Added `lenormand_pair` as the first Sacred Layout option with fixed
      `Subject` and `Modifier` positions and a two-card Lenormand draw.
- [x] Removed Lenormand from the single-card Tarot deck selector. The retired
      `/tarot?deck=lenormand` URL redirects to
      `/spreads?type=lenormand_pair`.
- [x] Updated the homepage Oracle/Sacred Layout links so Lenormand appears only
      under the Sacred Layout Engine.
- [x] Fixed the Tarot page's Sacred Layout link from the obsolete
      `/spreads/holy_triangle` path to `/spreads?type=holy_triangle`.
- [x] Updated the demo seed from a single Lenormand reading to a two-card
      Lenormand Pair and added server/browser regression tests for the layout,
      redirect, images, and link target.

## Batch 27 — Login form and dashboard logo cleanup (DONE)
- [x] Removed the visible demo-account credentials from the `/login` page.
- [x] Restored the login form itself to a centered 420px maximum width while
      keeping the outer page container aligned with navigation and footer.
- [x] Removed the circular Logo from the signed-in Dashboard workspace header.
- [x] Updated browser tests to assert the original login width, absent demo
      credentials, and absent Dashboard circular Logo.

## Batch 28 — Brand casing and register form alignment (DONE)
- [x] Standardized visible brand wording to `Tarawing` across frontend,
      backend-generated text, metadata, package descriptions, and docs.
- [x] Wrapped the register page in the same `.auth-form` container as login so
      both forms use the same 420px width.
- [x] Extended the browser regression test to compare login and register widths.

## Batch 29 — Admin payments and AI providers, part 1: configuration foundation (DONE)
- [x] Added ordered AI endpoint and QR payment-method schemas with provider
      adapters for Anthropic, OpenAI, DeepSeek, and custom OpenAI-compatible
      services.
- [x] Added AES-256-GCM helpers for API-key storage, admin redaction,
      replacement-key preservation, and public settings projections.
- [x] Added `detail_unpaid`, `detail_tobepaid`, and `detail_paid` report states
      plus an idempotent migration from legacy `detail_unlocked`.
- [x] Added settings security and schema tests. The old sandbox send/report UI
      remains in place until the later route and client batches replace it.

## Batch 30 — Admin payments and AI providers, part 2: ordered provider fallback (DONE)
- [x] Replaced the environment-driven Anthropic call with provider entries
      loaded from admin settings.
- [x] Added Anthropic, OpenAI, DeepSeek, and custom OpenAI-compatible request
      adapters.
- [x] Added ordered fallback after network errors, non-2xx responses, malformed
      JSON, missing keys, and empty provider output.
- [x] Added tests for provider ordering, disabled entries, request construction,
      and redacted aggregate errors.

## Batch 31 — Admin payments and AI providers, part 3: server verification workflow (DONE)
- [x] Added the server-side report state service for `detail_unpaid`,
      `detail_tobepaid`, `detail_paid`, and Deep Insights paid access.
- [x] Added owner-email joins for admin Orders, Readings, and the Deep Insights
      Queue.
- [x] Added QR payment submission, admin verification, rejection, and audit
      logging routes. Removed the user-callable sandbox instant-pay route.
- [x] Blocked AI and manual Deep Insights generation until a submitted Deep
      Insights payment has been verified by an admin.
- [x] Added focused state and payment-method tests.

## Batch 32 — Admin payments and AI providers, part 4: settings and verification UI (DONE)
- [x] Split admin Settings into General, Report pricing, AI mechanism, and
      Payment methods tabs.
- [x] Added ordered AI provider records with provider name, adapter, model,
      HTTPS base URL, key replacement, enabled state, add/remove, and Up/Down
      controls.
- [x] Added QR payment-method records with name, image upload, preview,
      enable/disable, add/remove, and ordering controls.
- [x] Added user email columns to Orders, Readings, and Deep Insights Queue.
- [x] Added Verify payment and Reject payment actions for submitted orders.
- [x] Sanitized admin settings responses, public settings, and audit metadata;
      enabled providers/payment methods now require a key or QR image.
- [x] Added browser coverage for the four settings tabs and admin verification
      controls.

## Batch 33 — Admin payments and AI providers, part 5: user QR payment flow (DONE)
- [x] Added the customer QR payment dialog with enabled-method selection,
      QR previews, automatic order reuse, and admin-verification messaging.
- [x] Added skip-payment support that generates the detailed report and sets
      `detail_unpaid`.
- [x] Added Complete payment submission, setting detail orders and readings to
      `detail_tobepaid` without granting paid access.
- [x] Kept Deep Insights visible but disabled until the reading reaches
      `detail_paid`; Deep Insights has no skip path.
- [x] Added dashboard status styling for unpaid, pending-verification, and
      paid detailed reports.
- [x] Added browser coverage for the QR dialog and locked Deep Insights state.

## Batch 34 — Admin payments and AI providers, part 6: cleanup and release verification (DONE)
- [x] Removed `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` from local and example
      environment files; AI credentials are now managed only in admin settings.
- [x] Added `SETTINGS_ENCRYPTION_KEY` as the recommended dedicated encryption
      key, with `JWT_SECRET` fallback.
- [x] Removed the unused sandbox signing/simulation code and updated stale
      payment wording in API comments, privacy copy, README, and seed data.
- [x] Documented that QR payment confirmation is manual and admin-verified.
- [x] Ran backend tests/build, client type-check/unit tests/build, and the full
      Playwright suite.

## Batch 35 — SMTP, email verification, and report prompts, part 1: data foundation (DONE)
- [x] Added the approved server-only `nodemailer` dependency.
- [x] Added one-time auth-token storage with SHA-256 hashes, 30-minute expiry,
      token invalidation, and atomic single-use consumption.
- [x] Added user email-verification state with a one-time migration that marks
      existing accounts verified.
- [x] Added encrypted SMTP settings, admin redaction, and audit redaction.
- [x] Added the default-off `requireEmailVerification` setting.
- [x] Added `readings.ai_prompt` for the later admin-only report prompt work.
- [x] Added unit and PostgreSQL integration coverage for the migration, SMTP
      secret handling, and auth-token storage.

## Batch 36 — SMTP, email verification, and report prompts, part 2: mail and auth routes (DONE)
- [x] Added Nodemailer transport creation with TLS minimums, SMTP auth, file/URL
      access disabled, clean sender headers, and HTML escaping.
- [x] Added registration verification mail, resend verification, email
      verification, forgot-password, and reset-password routes.
- [x] Added the mandatory-email-verification login gate and default-off policy.
- [x] Added the admin SMTP test-email route and a guard that requires complete
      SMTP before mandatory verification can be enabled.
- [x] Marked email changes unverified and sent a fresh verification link.
- [x] Added mail-template tests and upgraded Nodemailer to the patched 10.x
      release after the initial install triggered dependency advisories.

## Batch 37 — SMTP, email verification, and report prompts, part 3: settings and account UI (DONE)
- [x] Added the fifth Settings tab for SMTP configuration and a save-before-test
      email action.
- [x] Added the General `Require email verification before login` checkbox,
      default off.
- [x] Added login password-recovery links and resend verification handling.
- [x] Added forgot-password, reset-password, and email-verification pages with
      accessible form labels and Suspense query handling.
- [x] Updated registration to handle mandatory verification responses without
      attempting to sign in an unverified account.
- [x] Added browser coverage for SMTP settings, recovery pages, verification,
      and resend behavior.

## Batch 38 — SMTP, email verification, and report prompts, part 4: detailed reports and AI prompts (DONE)
- [x] Replaced the short deep-detail copy with structured, question-aware
      guidance covering direct response, pattern, card/chart analysis,
      practical steps, a seven-day plan, reflection questions, and safety
      boundaries.
- [x] Added deterministic question-intent guidance for relationships, career,
      money, wellbeing, transitions, decisions, and general readings.
- [x] Generated an admin-only AI prompt containing the question, reading data,
      full detailed report, output requirements, and safety constraints.
- [x] Stored prompts in `readings.ai_prompt` whenever detailed reports are
      generated, with lazy backfill for older reports.
- [x] Made automatic and admin-triggered Deep Insights generation use the saved
      prompt.
- [x] Added the read-only prompt panel and Copy action to Admin Readings.
- [x] Added report/prompt unit coverage and browser coverage for admin prompt
      visibility.

## Batch 39 — SMTP, email verification, and report prompts, part 5: release verification (DONE)
- [x] Updated README and the project log with the SMTP, recovery, verification,
      question-focused report, and admin AI-prompt behavior.
- [x] Documented SMTP setup/testing, stateless-session limitations, and the
      remaining existing Zod 3.x dependency advisory.
- [x] Verified server unit and PostgreSQL integration tests against
      `tarawing_test`, backend build, client type-check/unit tests, production
      build, and the full Playwright suite.
- [x] Checked admin settings and account flows at desktop/mobile widths for
      horizontal overflow or controls escaping the viewport.

## Batch 40 — Zod 4 major upgrade (DONE)
- [x] Upgraded the server from Zod 3.25.76 to Zod 4.6.7.
- [x] Re-ran all existing schema tests for settings, SMTP, QR images, auth,
      payments, and provider configuration without compatibility changes.
- [x] Re-ran the PostgreSQL integration suite against `tarawing_test`
      (43/43 tests), server build, and root production build.
- [x] Confirmed `npm audit --omit=dev` now reports zero vulnerabilities.

## Batch 41 — Sacred Layout regression tests tracked on main (DONE)
- [x] Added the existing `server/test/spreads.test.js` to version control.
- [x] Preserved coverage for Lenormand Pair ordering, fixed deck selection, card
      count, positions, and canonical Lenormand numbering.
- [x] Ran the focused spread tests and the full server suite on `main`.

## Batch 42 — Homepage three-engines artwork (DONE)
- [x] Replaced the CSS orbit rings, core, and engine labels with the supplied
      `client/app/assets/images/three-engines.webp` artwork.
- [x] Retained the decorative `aria-hidden` container and used an empty image
      alt because the adjacent hero copy provides the accessible description.
- [x] Loaded the artwork through `next/image` with intrinsic aspect-ratio
      sizing up to 420px.
- [x] Added a browser regression test for the rendered artwork and removal of
      the old orbit elements.

## Batch 43 — Deep Insights PDF export (DONE)
- [x] Extended the PDF renderer to select detailed or Deep Insights report
      content, titles, footers, and filenames.
- [x] Added a validated `tier` query parameter to the existing export route.
- [x] Required a paid `detail_paid` reading, a verified paid Deep Insights
      order, and generated Deep Insights text before export.
- [x] Added the `Export Deep Insights PDF` action to the completed report
      panel while preserving detailed-report export behavior.
- [x] Added PDF-content unit tests and browser coverage for the Deep Insights
      export request.

## Batch 44 — Homepage artwork sizing (DONE)
- [x] Increased the homepage three-engines artwork from a 420px to a 500px
      maximum on desktop, with matching `next/image` size hints.
- [x] Let the artwork keep the 500px maximum in the single-column layout and
      scale down to the available mobile width.
- [x] Tightened the homepage hero gap from 40px to 24px so the artwork sits
      closer to the adjacent copy.
- [x] Restored the original 860px single-column breakpoint; the temporary
      1080px breakpoint made desktop browser panels switch layouts too early.
- [x] Extended the homepage browser regression test to cover desktop,
      intermediate-width, and mobile rendering.

## Batch 45 — Console cleanup (DONE)
- [x] Removed `@font-face` declarations for the unbundled Tarotheque and
      Basteleur files; the active stack now uses Pirata One directly.
- [x] Documented that self-hosted fonts require both matching files and
      `@font-face` declarations before being added back to the stack.
- [x] Allowed browser-extension changes to `<body>` attributes to pass
      hydration, since a clean browser showed no server/client mismatch.
- [x] Added browser coverage for missing local-font requests and hydration
      console errors.

## Batch 46 — Horizontal logo sharpness (DONE)
- [x] Confirmed the source wordmark is already 1391×328 but renders at roughly
      356×84 on desktop, so resolution was not the issue.
- [x] Bypassed Next image optimization for the horizontal wordmark to avoid
      the extra small-size lossy re-encode; square/admin icons remain optimized.
- [x] Added browser coverage that the header logo uses the original WebP rather
      than an `/_next/image` variant.

## Batch 47 — Cross-role navigation guard (DONE)
- [x] Valid normal-user sessions navigating under `/admin` are redirected home
      instead of being sent to the admin login screen.
- [x] Admin JWT expiry now clears the admin session and redirects to
      `/admin/login`; admin navigation also revalidates the session.
- [x] Valid admin sessions navigating to the normal user dashboard are
      redirected home.
- [x] Added browser coverage for all three cross-role and timeout paths.

## Batch 48 — Admin templates and dashboard PDF downloads (DONE)
- [x] Confirmed the existing login recovery link and forgot/reset/verify pages
      already complete the password-recovery flow.
- [x] Matched the admin login form to the normal 420px user login width.
- [x] Renamed the SMTP settings tab to Features and moved mandatory email
      verification into that tab below the SMTP configuration.
- [x] Added enabled/disabled email templates for verification, password
      recovery, and report-ready notifications. Each event has at most one
      enabled template, with code defaults as fallback.
- [x] Added enabled/disabled detailed-report and Deep Insights PDF templates.
      Each report tier has at most one enabled template, with the existing code
      layout as fallback.
- [x] Added report-ready email delivery after detailed or Deep Insights report
      generation, while keeping notification inserts and email failures
      non-blocking for report access.
- [x] Added detail and Deep Insights PDF download actions to the user dashboard
      when the corresponding generated report exists.
- [x] Added schema, mail, PDF selection, settings UI, login-width, recovery,
      and dashboard download coverage.

## Batch 49 — Versioned templates, free templates, and user contact (DONE)
- [x] Allow multiple saved versions per system event and report tier while
      enforcing at most one enabled template for each event/tier.
- [x] Enabling a template automatically disables the previously active template
      in the same event; the API normalizes competing enabled versions.
- [x] Require another template for the same event to be enabled before deleting
      the currently active one, in both the UI and server validation.
- [x] Added a Free templates section inside Templates. Free templates are
      reusable messages not bound to a system event.
- [x] Added a Contact action after Delete in Admin Users, with free-template
      selection or manual subject/message entry, delivered through the
      configured SMTP service.
- [x] Seeded one enabled email template for verification, password recovery,
      and report-ready events, plus one enabled PDF template for detailed and
      Deep Insights reports. A seed-version marker prevents deleted templates
      from being recreated on every restart.
- [x] Added server and browser coverage for template activation/deletion rules
      and the admin contact email flow.

## Batch 50 — Admin monitor (DONE)
- [x] Added Monitor above Admin accounts in the admin navigation.
- [x] Reused `audit_logs` as the unified administrative/system event stream and
      added indexes for recent-log and event-type queries.
- [x] Persisted structured SMTP, verification, password-reset, report-ready, and
      admin-contact email failures with level, message, target, and error data.
- [x] Added a validated, parameterized monitor API with date, event-type, and
      result-limit filters.
- [x] Added the Monitor page showing time, level, event type, message, actor,
      and target, with date-range and event-type search.
- [x] Added unit and browser coverage for structured audit events, monitor query
      validation, email-error visibility, navigation order, and filters.

## Batch 51 — Layered refactor, step 0: Ascendant fix and birth-data validation (DONE)
- [x] Wrote the refactor design in
      `refs/superpowers/specs/2026-11-28-layered-core-refactor-design.md`.
- [x] Fixed `ascendantLongitude()`, which returned the Descendant: every
      Ascendant computed before this batch is 180° off.
- [x] `createReading` now rejects impossible birth dates, non-`HH:mm` times,
      and fractional or out-of-range UTC offsets with a 400. Unparseable dates
      and times previously threw a `RangeError` inside the chart calculation.
- [x] Added a horizon-geometry test for the Ascendant and schema tests. Server
      suite: 65 pass, 1 skipped (PostgreSQL integration, no
      `TEST_DATABASE_URL` in this run).

## Batch 52 — Database rebuilt (DONE)
- [x] The demo natal chart is now computed from its birth data instead of
      hand-written (its Moon sign had been wrong).
- [x] This is the database the live site uses.
- [x] Copied every table of the `tarawing` database into the
      `backup_20261128` schema, verified row counts, then rebuilt it through
      `DB_REINIT` and the seed functions. The owner had the schema deleted on
      2026-12-01, without an export.

## Batch 53 — Layered refactor, step 1: server split (DONE)
- [x] Added HTTP tests covering all 70 routes: guards, per-domain admin
      permissions, main flows, mail failures and rate limiting. They boot
      `server.js` against a temporary schema.
- [x] Split `server.js` into `app.js`, `routes/`, `services/` and
      `repositories/`, enforced by `test/layering.test.js`.
- [x] Verified: 82/82 server tests with `TEST_DATABASE_URL` set, server
      build, and an identical normalized transcript of 498 API calls before
      and after the split.

### Behaviour found while splitting (preserved then; fixed in Batch 64)
- Any enabled admin can read `/api/admin/monitor`, while `/api/admin/audit-logs`
  (the same table) requires the `settings` permission.
- A database error inside `requireActive` is reported as an expired session.

## Batch 54 — Test layout and automatic deployment (DONE)
- [x] Moved all tests to `tests/server/` and `tests/client/`; `refs/` ignored.
- [x] Added `GET /api/health`.
- [x] Added cron-driven deployment of `main` with tests, build, atomic swap,
      health checks and rollback (`docs/AUTO-DEPLOY.md`).

## Batch 55 — Admin-only refunds (DONE)
- [x] Removed the customer refund route. Admins with the `orders` permission
      record refunds with `POST /api/admin/orders/:id/refund` (Admin > Orders >
      Refund), audited as `payment.refund`, with a customer notification.
- [x] A refunded detail order returns the reading to `detail_unpaid`; Deep
      Insights must be refunded first. A refunded Deep Insights order is hidden
      and can be ordered again. Another paid detail order keeps the report paid.
- [x] Verifying a Deep Insights payment without a paid detail report now
      answers 400 instead of 500.
- [x] Design: `refs/superpowers/specs/2026-11-28-admin-refund-design.md`.
- [x] Verified: 102/102 server tests with `TEST_DATABASE_URL` set, the three
      admin-order browser tests, and both builds. The rest of the browser suite
      was not run.

## Batch 56 — Layered refactor, step 2: shuffle and draw ritual (DONE)
- [x] Added pure `server/domain/shuffle/`: seed =
      `HMAC-SHA256(32 server bytes, entropy)`, HMAC counter stream, rejection
      sampling, Fisher-Yates. Card order and reversals come from one stream per
      reading; `cardService` no longer calls `crypto.randomInt` itself.
- [x] `POST /api/readings` accepts an optional `entropy` digest, uses it once
      and does not store it.
- [x] Added `client/features/draw/`: gesture collector (Web Crypto SHA-256),
      hook and optional ritual on the Tarot, Spreads and Seven Planets pages.
      Hidden where Web Crypto is unavailable; drawing never depends on it.
- [x] Plan: `refs/superpowers/plans/2026-11-28-layered-core-step-2.md`.
- [x] Verified: 114/114 server tests with `TEST_DATABASE_URL` set, 12/12 client
      unit tests, both builds, and 31/31 browser tests against a local
      production build. Screenshots checked at desktop and 360px widths. The
      new browser tests were first run after the interface existed, so they
      were never observed failing.

## Batch 57 — Layered refactor, step 3: planets, houses and chart wheel (DONE)
- [x] Added `astronomy-engine` (MIT, server only). Sun through Pluto agree
      with NASA JPL Horizons within 1.5 arcminutes at four instants.
- [x] Added `server/domain/astrology/`: Ascendant, Midheaven, Placidus houses
      with a whole-sign fallback inside the polar circles, and major aspects.
- [x] The Ascendant, Midheaven and houses now require both birth time and
      location; they are no longer derived from an assumed noon.
- [x] Reports and AI prompts include planets, houses and aspects. Charts saved
      in the old three-point shape still open and report.
- [x] Added `client/features/astrology/`: SVG chart wheel and matching tables
      on the astrology and saved-reading pages.
- [x] Fixed the latitude/longitude row overflowing phone screens (present
      before this step).
- [x] Plan: `refs/superpowers/plans/2026-11-28-layered-core-step-3.md`.
- [x] Verified: 133/133 server tests with `TEST_DATABASE_URL` set, 17/17
      client unit tests, both builds, and 36/36 browser tests against a local
      production build. Screenshots checked at desktop and 360px widths.

## Batch 58 — Natal chart limitations (DONE)
- [x] Birth time zone is detected from the birthplace
      (`@photostructure/tz-lookup`, CC0) with historical daylight saving; it can
      be chosen or overridden with a UTC offset. Skipped and repeated clock times
      are flagged.
- [x] Added retrograde motion, the mean north node, Chiron (JPL Horizons table,
      1900-2100) and aspects to the Ascendant and Midheaven.
- [x] Cross-checked planets, node, Chiron, angles and Placidus cusps against
      Swiss Ephemeris (Astrodienst swetest) for six charts, within 1.5'.
- [x] Linked every astrology form label to its input; enlarged chart text on
      phones.
- [x] Verified: 149/149 server tests with `TEST_DATABASE_URL` set, 17/17 client
      unit tests, both builds, and 40/40 browser tests against a local
      production build. Wheel screenshots checked at desktop and 360px widths.

## Batch 59 — Transits and synastry (DONE)
- [x] Added `astrology_transit` and `astrology_synastry` readings with their
      own simple, detailed and Deep Insights reports, prompts and PDF titles.
      No compatibility score.
- [x] Added price categories `transit` and `synastry` (defaults 599 / 999
      cents), filled into existing settings at boot and editable in Admin
      settings. A save without them keeps their prices.
- [x] Share links for both omit birth instants and time zones.
- [x] Added Transits and Synastry tabs, tables and a two-ring chart wheel.
- [x] Design: `refs/superpowers/specs/2026-11-28-transits-synastry-design.md`;
      plan: `refs/superpowers/plans/2026-11-28-transits-synastry.md`.
- [x] Verified: 163/163 server tests with `TEST_DATABASE_URL` set, 17/17 client
      unit tests, both builds, and 48/48 browser tests against a local
      production build. Two-ring wheel checked at desktop and 360px widths.

## Batch 60 — Forecasts, share privacy and synastry angles (DONE)
- [x] Detailed reports and AI prompts add secondary progressions and solar and
      lunar returns (natal and transit readings) or the midpoint composite chart
      (synastry). Reports generated earlier are unchanged.
- [x] Shared natal readings no longer include the birth instant or time zone.
- [x] The synastry wheel draws the second person's Ascendant and Midheaven in
      their own color, with every aspect to them.
- [x] Released Batches 56-59 to the live site (commit 3024a83) and checked
      pages, health and the new price categories.
- [x] Verified: 174/174 server tests with `TEST_DATABASE_URL` set, 17/17 client
      unit tests, both builds, and 48/48 browser tests against a local
      production build.

## Batch 61 — Frontend layers and tab state (DONE)
- [x] Added `client/state/`: one reducer for forms, current results, free
      anonymous reports and the last 20 readings, saved to `sessionStorage`.
      Signing out, an ended session or another account discards it, including
      answers still on their way. Anonymous work survives signing in.
- [x] Tarot, spreads and the four astrology tabs survive a refresh; natal,
      transit and synastry share one birth record. Added "Earlier in this tab".
- [x] A reading the server reports missing or not yours is dropped from the tab.
- [x] Moved card, report, account and admin panel code into `client/features/`;
      `components/` holds only site chrome. `tests/client/layering.test.ts`
      enforces this and where storage and `fetch` may be used.
- [x] Labelled the tarot and spread form fields; noted tab storage in the
      privacy page. No server or database changes.
- [x] Plan: `refs/superpowers/plans/2026-11-29-layered-core-step-4.md`.
- [x] Verified: 174/174 server tests with `TEST_DATABASE_URL` set, 40/40 client
      unit tests, the client build, and 60/60 browser tests against a local
      production build. Tab history checked at desktop and 360px widths.

## Batch 62 — Lighter first load (DONE)
- [x] Split card art into one manifest per deck, downloaded when a draw is sent
      or a saved card is shown. A manifest that fails leaves a text card, and the
      next draw tries again.
- [x] Optimized images are sent as AVIF (WebP to browsers without it); the
      homepage artwork uses quality 85.
- [x] Fonts load through `next/font` and are served from this site; removed the
      CSS `@import`. Builds now need access to Google Fonts (checked from the
      live server).
- [x] Plan: `refs/superpowers/plans/2026-11-29-layered-core-step-5.md`.
- [x] Verified: 50/50 client unit tests, 174/174 server tests with
      `TEST_DATABASE_URL` set, the client build, and 70/70 browser tests against
      a local production build (64 in the full run; 6 new tests had a faulty
      check, and all 10 new tests passed after it was corrected).

Measured on a local production build with an empty browser cache, before and
after. Bytes are transferred sizes including prefetched pages; paint times are
the median of 5 loads limited to 1.6 Mbit/s with 150 ms latency. "Before" took
its fonts from Google over this machine's connection.

| Page | Transferred, KB | First paint, ms | Largest paint, ms |
|---|---|---|---|
| Home, desktop | 505 → 449 | 1148 → 880 | 2664 → 1680 |
| Home, phone | 611 → 484 | 1116 → 860 | 1116 → 860 |
| Tarot, desktop | 349 → 337 | 964 → 692 | 2124 → 1980 |
| Tarot, phone | 349 → 337 | 932 → 684 | 2088 → 2000 |
| Spreads, phone | 349 → 337 | 940 → 648 | 1824 → 1876 |
| Astrology, phone | 349 → 337 | 940 → 692 | 2140 → 2076 |

- A draw: tarot 33.7 → 22.7 KB, Lenormand Pair 26.7 → 19.0 KB, manifest included.
- Script on first load: 165 → 152 KB. Font bytes are unchanged.
- Desktop spreads is left out: four of the five "before" loads first painted
  after about 10 s (the fifth after 1.0 s). It did not recur in four further
  loads and its cause was not found. "After" was 672 ms.

## Batch 63 — Smaller header logo (DONE)
- [x] Added a full-resolution AVIF of the horizontal logo (100.3 → 52.8 KB),
      offered through `<picture>`; the original WebP remains for browsers without
      AVIF. Neither is re-encoded at a smaller size, keeping the sharpness fix of
      Batch 46. At header size in Chrome, at 1x to 3x, under 0.005% of color
      values differ from the old file by more than 24 of 255 (PSNR 45-49 dB).
- [x] The logo is loaded eagerly but no longer preloaded, since the preload would
      fetch the WebP as well.
- [x] Verified: 51/51 client unit tests, the client build, and 72 browser tests
      against a local production build (71 in the full run; a Batch 62 test
      compared a card height too exactly, and after loosening it all performance
      tests passed three times over). No server changes.

Measured as in Batch 62, against the build of that batch. Pages other than home
and astrology were repeated with 7 loads.

| Page | Transferred, KB | Largest paint, ms |
|---|---|---|
| Home, desktop | 449 → 402 | 1680 → 1600 |
| Home, phone | 484 → 437 | 860 → 860 |
| Tarot, desktop | 337 → 290 | 1980 → 1708 |
| Tarot, phone | 337 → 290 | 2000 → 1628 |
| Astrology, desktop | 337 → 290 | 2052 → 1708 |
| Astrology, phone | 337 → 290 | 2076 → 1704 |
| Spreads, desktop | 337 → 290 | 1908 → 1952 |
| Spreads, phone | 337 → 290 | 1876 → 1964 |

- Spreads did not get faster: its largest element is text, not the logo, and it
  measured 44-88 ms slower. The same build varied far more than that between two
  runs on this machine (desktop spreads 3016 then 1952 ms), so these timings
  cannot settle a difference of this size.

## Batch 64 — Sign-in errors and Monitor permission (DONE)
- [x] `GET /api/admin/monitor` now requires the `settings` permission, like the
      audit log it reads; Admin hides the Monitor link from admins without it.
      Such admins lose access they had before.
- [x] A database failure during the end-user sign-in check now answers 500
      instead of "session expired" (401), which signed the visitor out.
- [x] A failed `last_active` update now answers 500. Reproduced before the fix:
      the unhandled rejection ended the server process with exit code 1.
- [x] The admin check answers 500 instead of 401 on a database failure, which
      signed the admin out. All three admin guards now share one middleware.
- [x] Routes where sign-in is optional answer 500 on a database failure instead
      of treating a signed-in visitor as anonymous. Requests without a valid
      user token are unaffected.
- [x] Added `tests/server/authMiddleware.test.js`; it needs no database.
- [x] Verified: 192/192 server tests with `TEST_DATABASE_URL` set, 51/51 client
      unit tests, the type check, both builds, and 73/73 browser tests against a
      local production build (run before the last two server-only fixes; no
      client file changed since). The new tests were seen failing before the
      fixes.

## Batch 65 — Divination skills and local design documents (DONE)
- [x] Moved `docs/superpowers/` to `refs/superpowers/` (git-ignored). Earlier
      commits still contain those files.
- [x] Added `docs/skills/`: one skill for each of the 11 reading types, covering
      interpretation and development, in English and Chinese, plus shared pages
      for card draws, chart calculation and reports.
- [x] Checked when written: reading types, positions, card counts, example cards,
      orbs and example chart results against the server code; links, file names
      and code symbols resolve. The checks were one-off and are not part of the
      test suites, so later code changes need the pages updated by hand.
- [x] The interpretation advice and sample readings are new text. They were not
      trialled with an AI agent, and no code or test changed.

## Batch 66 — Card report wording follows position names (DONE)
- [x] Detailed card reports word each card by its position name instead of its
      order. Role sentences are in `server/data/spreadText.js`.
- [x] Each layout has its own central pattern and simple-report closing line, in
      `server/services/cardReport.js`. Only Holy Triangle and Hexagram describe
      movement through time; unknown or missing positions get neutral wording.
- [x] The sentence after each role no longer calls a theme "already active", and
      the reversed one asks what the reversal means in that position. Single
      draws no longer double the period after the quoted meaning.
- [x] Stored reports are not rewritten, so readings that already have a simple or
      detailed report keep the old wording.
- [x] Design and plan:
      `refs/superpowers/specs/2026-12-01-position-aware-report-wording-design.md`,
      `refs/superpowers/plans/2026-12-01-position-aware-report-wording.md`.
- [x] Verified: 201/201 server tests with `TEST_DATABASE_URL` set, 51/51 client
      unit tests, the type check, both builds, and 73/73 browser tests against a
      local production build. The new wording tests were seen failing before the
      fix.

## Batch 67 — Deep Insights generation (DONE)
- [x] The AI request allows 4000 output tokens (was 1200).
- [x] A reply stopped at the token limit counts as a failed provider, so a
      cut-off report is never saved or announced.
- [x] Each provider has 55 seconds.
- [x] A verified payment answers at once and the report is generated in the
      background. It is saved only if the reading still has none; until then, or
      if every provider fails, the order stays in the admin queue.
- [x] Design: `refs/superpowers/specs/2026-12-01-followups-design.md`.
- [x] Not tried against a real AI provider.

## Batch 68 — Sign-ins after password changes, removed orders (DONE)
- [x] Added `users.token_version` (added at boot). Changing or resetting a
      password raises it and refuses older user tokens; the tab that changes the
      password receives a new one. Tokens issued before this count as version 0,
      so the release signs nobody out.
- [x] Admin > Orders can show removed orders and restore them.

## Batch 69 — Next.js 16, CI and PDF review (DONE)
- [x] Upgraded to Next.js 16.4.6 and React 19.3 (15.x gets security fixes only
      until 2027-01-31). `npm audit --omit=dev` reports no client advisories.
      Turbopack emits the AVIF logo unchanged and warns that it cannot optimize it.
- [x] Removed the client `lint` script: `next lint` no longer exists. ESLint is
      not set up.
- [x] Added `.github/workflows/ci.yml`: server tests with PostgreSQL, client
      tests, build and browser tests. It first ran on commit c485db9 and passed.
- [x] Viewed sample detailed-report PDFs page by page (a spread, a birth chart,
      synastry through the default template, a Chinese question). What was found is
      listed under known limitations; nothing in the PDF output was changed.
- [x] Verified (Batches 67-69): 214/214 server tests with `TEST_DATABASE_URL` set
      (also with `TZ=UTC`), 51/51 client unit tests, both builds, and 75/75 browser
      tests against a local production build on Next.js 16.

## Batch 70 — Chinese PDFs, report sentences and lint (DONE)
- [x] PDF text outside the built-in fonts is set in Noto Sans SC, bundled in
      `server/assets/fonts/` with its OFL licence (about 8 MB). Reports with only
      Latin text look as before.
- [x] The PDF footer closes up to the report and may use the bottom margin, so it
      no longer takes a page of its own or overlaps the text. This covers the
      built-in layout and templates that end with `{{footer}}`.
- [x] Rewrote the birth chart report's Moon line and Sun-Moon line, and the
      opening that read "a Aries Sun". Stored reports are unchanged.
- [x] Added ESLint 10: `npm run lint` in both packages and at the root, and in
      CI. Fixed the errors it found (apostrophes in page text, footer links now use
      `next/link`, an unused type parameter).
- [x] Verified: 222/222 server tests with `TEST_DATABASE_URL` set, 51/51 client
      unit tests, the type check, lint, both builds, 75/75 browser tests against a
      local production build, and a clean `npm ci` of both packages.

## Batch 71 — Documentation refresh (DONE)
- [x] Updated `docs/skills/` (shared report pages and index, both languages) and
      `README.md` for Batches 67-70: Node.js versions, AI limits, PDF fonts and
      footer, lint, CI, proxy timeout and current limitations.
- [x] Updated `AGENTS.md`: runtime version, eleven reading types, and the rules
      for sign-ins, card report wording, Deep Insights, PDF text, schema changes
      and the files `next dev` rewrites.
- [x] Recorded that the `backup_20261128` schema was deleted.
- [x] No code changed.

### Known limitations to keep surfacing honestly (do not silently fix by hiding)
- Admin tables are wider than a phone screen and scroll sideways
- PDF export covers Latin, Chinese and Japanese (also Greek and Cyrillic).
  Korean, Arabic, emoji and other scripts print as blanks or boxes
- A PDF with Chinese text takes several times longer to render than a Latin one
  (in a worker thread since Batch 118). Not timed on the live server
- Lint: 16 `react-hooks/set-state-in-effect` warnings in pages that load data in
  an effect; tests and `scripts/` are not linted; the deploy does not lint.
  The React, import and accessibility plugins in `eslint-config-next` do not
  declare ESLint 10 support, so npm warns about their peer dependency
- The header logo has two files; replacing the WebP means making the AVIF again
  (a unit test fails until then). Browsers without AVIF still get about 100 KB
- After a deployment the server encodes each image size once, so its first
  visitor waits longer; building needs access to Google Fonts
- Tab memory: reopening a closed tab or restoring a browser session can bring
  back the forms, including birth details; a visitor who is not signed in keeps
  them until the tab is closed. A restored result is the copy made when it was
  drawn; only its report panel is checked with the server again
- The draw gesture adds participation, not measurably better randomness than
  the server's own. On touch screens, dragging inside the gesture area does not
  scroll the page.
- The deploy runs server tests without `TEST_DATABASE_URL` and no browser tests;
  since Batch 76 it waits for CI, which runs both.
- Birth charts: time zone boundaries are approximate near borders; returns are cast for the birthplace; no progressed
  angles or composite houses
- A shared birth chart omits birth instants and time zones, but its planet
  positions still indicate roughly when someone was born (accepted by the owner)
- Payment: manual QR methods with admin verification only; no automatic bank
  or payment-provider confirmation feed
- Refunding a QR payment only records what an admin did by hand; a card payment is refunded
  through Stripe. There are no partial refunds, and a refund cannot be undone
- An unpaid detailed report is readable (skip payment), so a refunded one is too
- A removed order still counts as paid, so a removed paid Deep Insights order
  blocks the detail refund until it is restored (Admin > Orders > Show removed)
- PostgreSQL integration tests are skipped unless `TEST_DATABASE_URL` is set
  to a separate database whose name ends in `_test`
- SMTP delivery requires a configured provider; automated tests use an injected
  transport and do not send external email
- Customers see their signed-in devices and can end one (Batch 156); admins cannot, theirs all end
  together, by a password change or "Sign out on every device" (Batch 123)

## Batch 86 — Abuse limits, account safety and three paid services (DONE, released 2026-12-15)
- [x] Anonymous draws are limited to 30 per 10 minutes and consultations to 5
      per hour per address; request bodies to 100 KB (3 MB for admins).
- [x] Changing an email needs the current password; admins can change their own
      password (at least 12 characters), which ends their other sign-ins.
      Saved AI and mail secrets must be typed again when the server they go to
      changes. A user with paid or waiting orders cannot be deleted.
- [x] Security headers on the site and the API.
- [x] Year-ahead report (`astrology_yearly`), Ask a Reader (`/ask`,
      `personal_reading`) and the relationship report
      (`astrology_relationship`), all sold through the existing orders.

### Known limitations added by Batch 86
- The three new prices (US$29, 49, 29) are placeholders, editable in Admin (set by the owner in Batch 142)
- No script-source Content-Security-Policy yet (there is one since Batch 121; styles may still be inline)
- Production still has no payment QR code, SMTP or AI provider configured, as
  last recorded; nothing can be sold there until they are set
- JWT_SECRET and admin passwords are to be reviewed before opening to users

## Batch 95 — Outage alerts (DONE, released to production 2026-12-18)
- [x] A monitor container in the production compose file checks the API (and
      through it the database) and the frontend each minute, and mails the
      notification address after three failures and again on recovery.
- [x] The GitHub probe is removed: Cloudflare challenges GitHub's runners.

### Known limitations added by Batch 95
- Nothing reports the whole VPS, Traefik, Nginx or Cloudflare being down
- Nothing is sent until SMTP and the notification address are set in Admin;
  if the database is already down when the monitor starts, it has no settings
- UAT runs under PM2 and has no monitor

## Batch 94 — Personal data and operations (DONE, released)
- [x] A customer can download their data and delete their account from the
      dashboard. An account with paid or refunded orders is made anonymous and
      keeps those orders; others are removed. A payment being checked or a paid
      report still to come blocks deletion.
- [x] Readings made without signing in and never saved are deleted after 90 days.
- [x] Next.js 16.5.3; the keyboard dealing test waits until the page can answer.

### Known limitations added by Batch 94
- Restoring a production backup was rehearsed once, on 2026-12-25: the off-site
  copy of 2026-12-24 went into a throwaway PostgreSQL 17 container, its schema
  matched production, and the API of the released version and of `main` started on
  it. That data held no customer, order or saved key, so those are not proven.
  It has not been done on a new server
- Production backups, and their copy on the UAT server, are readable files until the
  owner makes a key and switches encryption on (Batch 125)
- Payment references an admin or customer typed stay on anonymised orders, and
  audit entries keep the account id
- Backups keep deleted data until they expire

## Batch 93 — Site basics (DONE, released)
- [x] A missing address and a page that crashes have pages of their own, with a
      way on.
- [x] `sitemap.xml` and `robots.txt`; each public page has its own title.
- [x] Form fields on registration and the admin screens are labelled.
- [x] The four main points of a chart share one row on a wide screen.

### Known limitations added by Batch 93
- The sitemap names https://tarawing.com on every server unless `SITE_URL` is
  set
- The home page and tool pages have no social preview image

## Batch 92 — Accounts and audit trail (DONE, released)
- [x] A suspended account draws as an anonymous visitor.
- [x] Changing the password or email ends the links mailed before it.
- [x] New customer passwords need 8 characters and may not be a common one;
      existing passwords keep working.
- [x] Admin changes to admins, accounts, orders, content and published reports
      are written to the audit log.
- [x] The `semver` advisory is cleared, and PDF export is limited to 20 per
      address in 10 minutes.

### Known limitations added by Batch 92
- A Chinese PDF blocks the server while it renders (no longer since Batch 118)
- Admin notes and unpublished drafts are not audited
- The common-password list is short

## Batch 91 — Clear answers to bad input (DONE, released)
- [x] A taken article slug, two registrations with one email at once and a NUL
      character no longer answer with a server error.
- [x] Admin actions on an id that does not exist answer 404 instead of success;
      roles, reading notes and FAQ order are checked.

## Batch 90 — One outcome for each payment (DONE, released)
- [x] Submit, verify and reject requests that arrive together now settle an
      order once: one audit row and one notice. Before, the same order could be
      both verified and rejected.

### Known limitations added by Batch 90
- Two requests to create an order for the same report at once could make
  two unpaid orders (no longer since Batch 119)

## Batch 89 — Consultations and share pages (DONE, released 2026-12-17)
- [x] Consultations are closed until a super admin opens them on Admin >
      Consultations. Signed-in customers ask one question at a time on
      `/consult`; replies appear there and in the dashboard, with an in-app
      notice and, when SMTP is set, an email. Crisis questions are not stored.
- [x] The owner of a reading can open a share link, copy it and stop it.
      `/share/:key` shows the draw and a short summary only.

### Known limitations added by Batch 89
- A consultation is one question and one reply, free of charge
- The older anonymous form's rows stay, without an account to show replies to
- The share summary is written afresh without the question, so it differs from
  the one the owner sees

## Batch 88 — Chart dates limited to 1800-2200 (DONE, released 2026-12-17)
- [x] A birth or transit date far in the future made one anonymous request run
      for minutes and nothing else was answered meanwhile. All chart dates are
      now refused outside 1800 to 2200.

### Known limitations added by Batch 88
- Charts are still calculated on the request itself
- The forms do not set this range on the date fields; a year outside it is
  answered with a general "Invalid request." message

## Batch 87 — Admin two-step sign-in and phone layouts (DONE, released 2026-12-15)
- [x] One-time codes from an authenticator app, with eight single-use recovery
      codes. A super admin turns the requirement on for every admin; it is off
      by default. Another super admin can reset a lost authenticator.
- [x] Phones: both menus fold behind a button, admin tables no longer widen the
      page (orders and admin accounts show as cards), the chart placements sit
      two across, and a link jumps to the written report.

### Known limitations added by Batch 87
- Setup shows a key to type and an `otpauth://` link, not a QR code; a QR code
  would need a new dependency
- The secrets are encrypted with SETTINGS_ENCRYPTION_KEY, or JWT_SECRET if that
  is unset: changing the key leaves only the recovery codes working
- While the requirement is off, an authenticator that was set up is not asked for
- Customer accounts have no two-step sign-in

## Batch 85 — Release the same way as the tianyan site (DONE)
- [x] The **上生产** workflow moves `release` to a commit that passed CI, and the
      VPS checks `release` every 5 minutes. It replaces Batch 84: GitHub no
      longer holds a key to the server.

### Known limitations added by Batch 85
- A green workflow run does not show whether the server deployed successfully
- The workflow cannot release a change to workflow files; push `release` by hand

## Batch 84 — Production is released by hand from GitHub (DONE)
- [x] The **Release to production** workflow replaces the server's 5-minute
      check of the `release` branch. It takes a commit id, or the latest `main`,
      and runs `deploy/app/deploy.sh` over SSH with a key that can do only that.

### Known limitations added by Batch 84
- Whoever can run workflows in the repository can release
- The `release` branch of Batch 81 is no longer used

## Batch 83 — Backups keep three versions of each image (DONE)
- [x] `backup.sh` keeps the `KEEP_IMAGES` (3) most recent versions of each image
      instead of every version run in the last 14 days.

## Batch 82 — Off-site copy of the production backups (DONE)
- [x] `192.168.0.99` pulls the database dump and `.env` daily at 04:30 Sydney
      time with
      `deploy/backup/pull-offsite.sh`, checks them, and keeps them 30 days.
      Its key can only read the backup folder.
- [x] The VPS backup moved to 17:00 UTC, so the copy pulled is a few hours old
      at most.

### Known limitations added by Batch 82
- A failed pull is only written to the log; nobody is told
- The copy is not encrypted: it holds the production secrets and user data
- Docker images are not copied (the owner's choice)
- A restore from the copy has never been tried

## Batch 81 — Production releases only what was checked on UAT (DONE)
- [x] Production follows the `release` branch; UAT keeps following `main`. A
      release is `git push origin <commit>:release` after checking UAT.
- [x] `deploy/app/auto-deploy.sh` defaults to `release`; the VPS cron line also
      sets `DEPLOY_BRANCH=release`.

### Known limitations added by Batch 81
- Nothing enforces the UAT check: whoever can push can move `release`
- Going back means releasing a revert; `release` is not meant to move backwards

## Batch 80 — Production updates itself and has its own backup (DONE)
- [x] `deploy/app/auto-deploy.sh` on the VPS releases `main` after CI passes,
      with rollback.
- [x] `backup.sh` takes `DATABASES`; the VPS backs up `tarawing`, its `.env` and
      images daily.

### Known limitations added by Batch 80
- Backups are on the same disk as the site; nothing is copied elsewhere
- Tianyan's backup still dumps every database; that project changes it itself
- A restore has not been rehearsed on the VPS

## Batch 79 — Production on the tarawing.com VPS (DONE)
- [x] `b8d5d86` runs on `76.13.177.124` with Docker Compose: server, client and an
      Nginx container behind the VPS's Traefik, database `tarawing` in
      `shared-postgres`. `192.168.0.99` is now UAT.
- [x] `deploy/app/compose.traefik.yml` and `nginx.traefik.conf`; the visitor's
      address is taken from Cloudflare only when the request came from Cloudflare.

### Known limitations added by Batch 79
- Without `SETTINGS_ENCRYPTION_KEY` (in `.env`) the stored AI keys cannot be
  read after a restore
- No SMTP, payment methods or AI provider are configured there yet

## Batch 78 — DeepSeek as the AI provider (DONE, released)
- [x] The DeepSeek format sends `thinking: disabled` (DeepSeek thinks by default,
      which risks the 55 s and 4000-token limits), and a reply it interrupts for
      lack of capacity counts as a failure.
- [x] Changing a provider's API format in admin replaces the old format's default
      base URL; a typed URL stays.
- [x] Admin adds a provider from a list (Anthropic, OpenAI, DeepSeek, Gemini,
      Grok, Mistral, Qwen, Kimi, GLM, OpenRouter, other); the model is typed in.
- [x] Base URLs with their own version path (Gemini, GLM) are no longer given a
      second `/v1`. The OpenAI format sends `max_completion_tokens` (16000).

### Known limitations added by Batch 78
- No provider has been tried with a real key
- A slow reasoning model can pass the 55 s limit

## Batch 77 — Rate limit holds when the database is slow (DONE, released)
- [x] The limiter let every attempt through whose counter query failed, so a slow
      database (no free connection in 5 s) let a burst past it. Each process now
      also counts in memory first: over the limit is refused without a query, and
      if the shared counter cannot be read the local count decides. Replaces the
      "fails open" behaviour of Batch 73.

### Known limitations added by Batch 77
- Without the database each process counts alone, and a restart forgets
- Deleting a row in `rate_limit_buckets` no longer unblocks someone until the API
  restarts or the window ends

## Batch 76 — Deployment waits for CI (DONE, released)
- [x] `pm2-auto-deploy.mjs` releases a commit only after the CI workflow passed it.
      Pending, failed, cancelled or unreachable leaves the site as it is and is
      asked again on the next run. `DEPLOY_FORCE=true` still releases by hand.

### Known limitations added by Batch 76
- The commit that adds the check is itself released by the old script, without it
- A GitHub outage or rate limit delays releases
- A direct push to `main` is still possible; nothing stops a red commit from
  being the branch head, it is just not released
- The Compose deployment is updated by hand and has no such check

## Batch 75 — Docker Compose deployment files (DONE, not yet used)
- [x] `server/` and `client/` Dockerfiles, `deploy/app` and `deploy/postgres`
      compose projects, daily `backup.sh` and `restore-database.sh`; README has
      the VPS steps and a go-live checklist. The PM2 deployment is unchanged.
- [x] Run locally: images built, containers healthy, a backup taken and restored.

### Known limitations added by Batch 75
- Not run on a VPS; `backup.sh` was run in Git Bash with `flock` stubbed, and the
  cron line has not been exercised
- Backups stay on the same server until a remote location is chosen
- CI does not build the images, and nothing deploys to the VPS automatically

## Batch 74 — Client address, crisis phrases, legal dates (DONE, released)
- [x] Express trusts the number of proxies in `TRUST_PROXY` (default 1: the Nginx in
      front), so `req.ip` is the address Nginx saw. Sign-in limits and page-view
      codes use it; entries a client writes at the front of `X-Forwarded-For` are
      ignored, which they were not before (`utils/proxy.js`, `proxy.test.js`).
- [x] Crisis phrases: many more ways to say it (hanging, overdose, wrists, jumping,
      "wish I was dead", "end it all", "kms"; 想不开, 一了百了, 割腕, 跳楼, 活着没意思 and
      traditional forms), full-width and zero-width letters normalised, and
      idioms kept out ("killing it", "跳楼价", "想死你了").
- [x] The terms and privacy pages showed the day they were built as "Last updated".
      They now carry a date that is changed by hand. Terms are not stored in the
      database, so there was nothing to migrate there; the earlier note that the
      live terms keep old wording was wrong.

### Known limitations added by Batch 74
- Without Nginx in front (or with two proxies), set `TRUST_PROXY` to the real count,
  or everyone shares one address (0 or 1 too low) or an address can be forged (too high)
- Crisis detection is still keyword matching: it misses other languages, spelling
  tricks and indirect wording, and refuses some harmless questions on purpose
- AI replies are not scanned for crisis wording

## Batch 73 — Visitor statistics and shared rate limits (DONE, released)
- [x] Rate limit counters live in `rate_limit_buckets` (PostgreSQL), updated by one
      upsert, so concurrent requests are counted exactly, a restart keeps a
      blocked client blocked, and every process shares the counts. If the table
      cannot be read the request is allowed and the error logged. Expired rows are
      removed hourly. 200 concurrent sign-ins: exactly 20 pass, 180 get 429.
- [x] `POST /api/track` from a client beacon counts page views without keeping
      the address or browser string; admin pages, bots and Do Not Track are left out.
- [x] Raw rows live 30 days; finished days are folded into daily totals and
      per-page totals that stay. Admin > Visitors shows the totals, the pages and
      a 7-day detail with the latest 200 views. The privacy page says so.

### Known limitations added by Batch 73
- "Visitors" are counted per day, so a range sums them and returns count again
- The forwarded address can be forged by a client; it only distorts the counts
- The visitor code is keyed with `JWT_SECRET`; keep it a real secret
- Upkeep (visit totals, expired rate limit rows) runs on timers inside each API
      process; two processes would only repeat harmless idempotent work
- The sign-in limiter keys on `req.ip`. Batch 74 sets `trust proxy`; see its limitations.

## Batch 72 — Review priorities and free detailed reports (DONE, released)
- [x] Each of the 56 minor arcana and 52 playing cards has its own meaning
      (checked against Waite's Pictorial Key and a public-domain cartomancy
      book). Playing cards are named in full. Stored readings keep their text.
- [x] Detailed report wording follows the reading: no "draw" for charts, tension
      only for a square or opposition between Sun and Moon, no invented
      question, no repeated sentence, synastry names the two people.
- [x] The simple report is fuller and appears without a click. The detailed
      report is free to signed-in users, with the donation prompt beside it.
      Deep Insights is one payment.
- [x] Orders carry a reference, the customer's payment number, the method name
      and submission time. Admins see what is waiting and can be emailed;
      customers see why a payment was rejected.
- [x] The admin price field keeps what is typed. The admin sign-in page no
      longer says where the bootstrap password comes from.
- [x] Customers can delete readings. The FAQ page shows the support email.
- [x] Crisis questions get support contacts. AI text is a draft until published.

### Known limitations added or changed by Batch 72
- Crisis detection is keyword matching in English and Chinese and will miss cases
- The new prompt has not been tried against a real AI provider
- Viewing an anonymous reading while signed in now saves it to that account,
  because the free report is asked for at once
- The untouched first-release FAQ pricing answer is replaced at boot
  (`updateLegacyFaq`); terms and privacy are pages in the client, not database rows
- `AGENTS.md` now states the draft-and-publish rule and the three tiers

## Batch 96 — Card reports answer the question and connect the cards (DONE, released to production 2026-12-18)

- The free report opens with the cards to start from for the layout and the question,
  says a reversal once, and writes a Lenormand pair as one phrase.
- The detailed report has HOW THE CARDS CONNECT in place of a second card-by-card
  list, and its first NEXT 7 DAYS action comes from the draw.
- `services/cardConnections.js` holds the rules; `data/cardTones.js` and
  `data/lenormandPhrases.js` the card data.
- More everyday words are recognised in questions ("team lead role", "boyfriend", "loan").

### Known limitations added by Batch 96
- Card tones and Lenormand phrases were judged by hand from the deck meanings.
- Questions in Chinese still count as general; chart reports are unchanged.

## Batch 97 — Cards speak to love, work and money (DONE, released to production 2026-12-18)

- 732 sentences (`data/tarotTopics.js`, `playingTopics.js`, `lenormandTopics.js`) replace
  a card's general meaning in reports when the question is about one of those topics.

### Known limitations added by Batch 97
- Only the major-arcana sentences were reviewed by the owner before release.
- Wellbeing, change and decision questions still use the general meanings.

## Batch 98 — A card a day, and what happened later (DONE, released to production 2026-12-18)

- Signed-in visitors draw one tarot card a day from the dashboard, optionally about
  relationships, work or money. It is kept as an ordinary `tarot` reading marked with
  `input_data.dailyDate`; a unique index allows one per person per day.
- The owner can write what happened later on a reading (`readings.outcome_note`). It is
  exported and removed with the data, and is not shown to staff, shared or sent to AI.

### Known limitations added by Batch 98
- Deleting today's card allows another draw.
- There are no reminders; production has no mail set up.

## Batch 99 — A picture of the cards to pass on (DONE, released to production 2026-12-18)

- A card reading page draws a 1080×1350 PNG in the browser: layout name, position and
  card names, card art (reversed cards turned) and tarawing.com. No question, birth
  details or report text. Phones open the share sheet; elsewhere it downloads.

### Known limitations added by Batch 99
- Share links still have no preview image in chats.
- Charts have no picture. The share sheet has not been tried on a real phone.

## Batch 100 — Reports as documents, laid out on pages and in PDFs (DONE, released to production 2026-12-18)

- A report is stored as sections of paragraphs and lists (`*_doc` JSONB columns); the TEXT
  column keeps its plain form. Writers mark a heading line `== Title ==` (`domain/reportDoc.js`).
- Detailed reports open with IN SHORT. Pages show headings and lists; admins edit Deep
  Insights section by section.
- PDFs lay out the sections, show the dealt cards (`server/assets/cards/`, small JPEG copies
  of the client art; pdfkit cannot read WebP) and number pages.

### Known limitations added by Batch 100
- Reports saved before this batch have no document and show as plain text.
- New card art needs its JPEG copy too; `tests/server/cardImage.test.js` checks each card has one.
- Chart PDFs had no chart drawing (added in Batch 103).

## Batch 101 — One follow-up question on Deep Insights (DONE, released to production 2026-12-18)

- A customer asks once, after the report is published; an AI draft (hand-written for a personal
  reading) is shown only after an admin publishes it (`services/followUpService.js`).
- The queue, the overview counts, the PDF, the data export and the delete-reading /
  delete-account refusals include it. Share links do not.

### Known limitations added by Batch 101
- One question per reading; selling more would need its own table.
- The AI drafting path has not been tried against a real provider.
- A follow-up on a refunded order is hidden and no longer owed.

## Batch 102 — Birthplace search (DONE, released to production 2026-12-18)

- Birth forms search a bundled GeoNames list by name (English or Chinese) and fill the
  latitude, longitude and time zone (`domain/places.js`, `services/placeService.js`).

### Known limitations added by Batch 102
- Places under 5,000 people are missing, and the data is a snapshot (rebuild with
  `scripts/build-places.mjs`); GeoNames must stay credited.
- The list takes about 60 MB of memory. Since Batch 118 it is read when the server starts, in
  small steps, and a search looks only at names with the same first letters.

## Batch 103 — Chart wheel in PDFs (DONE, released to production 2026-12-18)

- Natal, year-ahead, transit, synastry and relationship PDFs open with the chart wheel (one ring,
  or two for transits and pairs) and an aspect legend (`services/pdfWheel.js`,
  `domain/astrology/wheel.js`). A chart with no birth time or place has no Ascendant or houses,
  so the wheel shows none.

### Known limitations added by Batch 103
- The wheel arithmetic is a copy of `client/features/astrology/wheelGeometry.ts`; a change to one
  must be made to the other (`tests/server/wheel.test.js` repeats the client cases).
- Charts saved before planets were calculated have no wheel in their PDF.
- The wheel has no hover text or tables; the report text carries the positions.

## Batch 104 — Memberships and product prices (DONE, released to production 2026-12-21)

- Three levels: Normal, Advanced and VIP. An admin sets, under Admin > Membership, the yearly and
  monthly price of each paid level, the free-trial length and level, the list price of a consultation
  and a percentage discount (0 to 100) for each level on each of the eight Deep Insights categories
  and on a consultation. The settings are their own `membership` row, apart from the site settings.
- Prices are worked out only on the server (`services/pricingService.js`; the pure arithmetic is
  `domain/membership.js`): `ceil(list × (100 − discount) / 100)`. A customer sends no price. An order
  keeps its list price and discount (`orders.list_price_cents`, `discount_percent`). A price of 0
  makes a paid order of 0 at once (channel `member:free`) and the report goes to the writing queue.
- A membership is bought with an order (`membership_<level>_<period>`, month 30 days, year 365) that an
  admin verifies like any manual payment; new order statuses `membership_tobepaid` and
  `consultation_tobepaid`. A renewal of the same level starts where the last period ends. A refund
  ends only the period that order bought.
- One 7-day trial for each account, no card (unique index, so two requests together give one).
  `memberships` rows also record gifts from an admin (Users > Give membership). The six-hourly
  task tells a member once when their membership has a week left and once when it has ended.
- A consultation is a paid product: asking creates a `consultations` row waiting for payment
  (`awaiting_payment`) and its order. An admin sees and answers it only after the order is verified
  (or it is free). A rejected payment leaves it waiting, to be submitted again. A paid, unanswered
  consultation stops the account from being deleted, like a Deep Insights report.
- The membership page (`/membership`), member prices beside the list price on a report, and the
  consultation payment all use the existing QR payment dialog. The data export carries
  `memberships` and account removal deletes them.

### Known limitations added by Batch 104
- There is no automatic renewal, no card on file and no trial-to-yearly conversion: a member
  buys again by hand (Stripe subscriptions are a later batch).
- (Changed in Batch 105: the detailed report is now paid after a new account's free days.) The discount
  table covers the Deep Insights categories, the detailed report and a consultation. So VIP's
  "everything else free" is only as wide as that table.
- The default discounts (Advanced 40%, VIP 50%) are a starting point; revenue effects have not been measured.
- A membership refund ends that period at once; periods queued behind it do not move forward.
- Consultations waiting for payment are not shown in Admin > Consultations; they appear in
  Admin > Orders once submitted.
- Existing consultations (answered before this batch) stay readable and are not priced.
- Payments are still verified by hand; nothing here was tried against a real payment.

## Batch 105 — Stripe card payments, and paid detailed reports (DONE, released to production 2026-12-21)

- **Detailed reports are paid after the free days.** A visitor sees the first section
  (`POST /api/readings/:id/detail-preview`, cut on the server). A signed-in account opens them free
  for `detailFreeDays` (default 30, Admin > Membership; 0 charges at once) counted from
  `users.created_at`, or whenever the level's price is 0 (`services/detailAccessService.js`). After that
  `POST /api/readings/:id/detail` answers 402 and the report is bought with a `detail_<category>` order,
  priced from Settings > Report pricing less the new `detail` discount row (Advanced 40%, VIP 100%
  by default). A reading opened earlier stays open. The donation prompt shows only while the report is free.
- **Stripe.** Admin > Stripe (super admin) holds the switch, mode and keys in a `stripe` settings row;
  the secret key and webhook secret are encrypted, never returned, and a key must fit its mode. The
  payment dialog gains "Pay by card" (a Stripe Checkout page: payment mode for reports and
  consultations, subscription mode for memberships); Membership gains "Manage card subscription"
  (Stripe's portal). Calls go through `services/stripeClient.js` (`fetch`, fixed host, API version
  2024-06-20, no new dependency).
- **The webhook pays.** `POST /api/stripe/webhook` (raw body, signature checked first, five minutes'
  tolerance) is the only thing that marks a card order paid. Events are remembered by id and handlers
  repeat safely: `checkout.session.completed` settles the order through the same `settleOrder` an admin's
  verification uses; `invoice.paid` for a renewal adds a paid order and the next membership period;
  `charge.refunded` refunds the order; `checkout.session.expired` cancels it; a failed renewal, a
  cancelled subscription and a dispute notify the customer or the admins and change nothing else. A payment
  for an order not saved yet answers 404 so Stripe sends it again.
- Admin refunds of a card order are made at Stripe first. Deleting an account deletes its Stripe customer
  (ending its subscription) first, and is refused if Stripe cannot be reached. The data export carries
  the Stripe customer number only.
- Tests play Stripe with a local stand-in (`STRIPE_API_BASE`, ignored in production); nothing in the
  suite or the deployment contains a key.

### Known limitations added by Batch 105
- **Nothing was tried against real Stripe.** The account is not registered yet. Before going live: set
  up the webhook in Test mode, run a subscription, a renewal, a refund and a cancellation, then one
  small real payment and refund.
- A trial member who subscribes pays at once; the trial days are not carried into the Stripe billing
  period, so the membership period starts after the trial but renewals follow the payment date.
- Changing a plan price does not change running subscriptions; switching Stripe off hides card payment
  but running subscriptions keep renewing until cancelled in Stripe.
- A dispute only alerts the admins; the order and the membership are not changed.
- A part refund made in Stripe leaves the order paid and alerts the admins.
- Card payments below US$0.50 are refused (Stripe's minimum); the customer is told to pay another way.
- Stripe sends the customer back to the public site address in Settings > email; if that is still
  `localhost`, the return link is wrong.
- Detailed reports the visitor read in the free period stay free; there is no refund or re-lock.

## Batch 106 — Members see their own membership (DONE, released)
- The membership page lists the account's periods (bought, trial, given) with the running one marked,
  and says whether a card subscription renews it. `GET /api/membership` adds `periods` and `autoRenews`.

## Batch 107 — Reminder emails corrected (DONE, released)
- Reminders 7 days before the end and at the end existed since Batch 104. A card subscriber is no
  longer told the membership is ending, and trial and bought periods are worded differently.

### Known limitations added by Batch 107
- Reminder wording is in code, not in the admin email templates; nothing is emailed while SMTP is off.

## Batch 108 — Membership numbers for admins (DONE, released)
- Admin > Membership shows members by level, trials running and started, buyers after a trial, and
  paid orders of the last 30 days by kind (`GET /api/admin/membership/overview`, permission `settings`).

## Batch 109 — Trials: reminder timing, countdown, follow-up and list (DONE, released)
- A trial is told it is ending about 30% of its length before the end (2 days of 7); before this a
  7-day trial was told on its first day. Paid periods are still told 7 days before.
- The membership page says how many days of a running trial are left (`trialDaysLeft` in
  `GET /api/membership`). When a trial ends, the notice and email carry the plan prices.
- Admin > Membership lists the latest trials: account, dates, and running / bought / ended, a card list on a phone
  (`recentTrials` in the overview).

## Batch 112 — Membership emails are templates (DONE, released)
- The reminder and ended emails (membership and trial) are templates of four new kinds in Admin >
  Settings > Templates; the built-in text is used until one is enabled. Sites saved earlier get the four
  system templates once (`TEMPLATE_SEED_VERSION` 2). The in-app notice wording is still in code.

## Batch 113 — Phone and browser check of the member and admin pages (DONE, released)
- The new membership history and trial list were opened at 375px and checked by eye (no sideways scroll,
  long emails wrap, tables fold into cards); e2e tests now cover the countdown, the trial list and the phone fit.

### Known limitations added by Batches 109 to 113
- Nothing is emailed while SMTP is off; the follow-up is the changed ended notice, not a separate campaign.
- Looked at only with mocked data in the test browser, not yet on UAT with real accounts.

## Batch 114 — Admin overview (DONE, released)
- The overview now shows consultations waiting for an answer beside payments and Deep Insights, new accounts, readings, paid orders and revenue for the last 24 hours, 7 days and 30 days, and the number of Advanced members, VIP members and running trials (`GET /api/admin/stats`).
- A set-up checklist (`GET /api/admin/setup`, settings permission only) says whether payment methods, card payments, email, an AI provider with a key and consultations are set, each linking to where it is set. It returns ready or not, never a key or a value.
- Windows count back from now, not from midnight, so no time zone is assumed. Revenue counts paid orders by the time they were paid; a refunded order drops out.
- Charts and failure alerts came in Batch 115.
- Checked only with mocked data and an integration test; not yet looked at in the production admin with real data.

## Batch 115 — Alerts, trend, refund hint, renewal prompt (DONE, released)
- Overview alerts (in `GET /api/admin/stats`, `alerts`): AI reports that failed and emails that were not sent in the last 7 days (counted from the audit events `ai.generation.error` and `email.*.error`; the one-off SMTP test is left out), and open consultations that have waited more than 48 hours. Each links to the monitor or the consultations page.
- Overview trend (`trend`): one point a day for the last 30 days (UTC days, quiet days are zeros) for new accounts, readings, paid orders and revenue, drawn as three small bar charts; no chart library.
- Refund hint: each paid order in the admin list carries `refundHint` (`yes`, `no` or `check`, with a reason) from `domain/refundWindow.js`: paid within 7 days and unused. Used means a detailed report written (or a Deep Insights report published) for that reading, a consultation answered, or, for a membership, another paid purchase or a detailed or Deep Insights report written since the payment. It is only a hint: refunding stays a click, and an order the server cannot judge says `check`.
- Renewal prompt: the account page shows a Renew button in the last 7 days of a paid membership, or a Choose a plan button in the last 30% of a trial (the reminder email's windows). A card subscription is never asked.
- Known limits: email failures are counted only from the day failures were recorded as audit events (earlier ones are not there); a report in a membership's first week counts as used even if it was written for a free reason, so the hint errs towards "outside the rule" (repaired in Batch 141); the refund hint does not look at Stripe.

## Batch 116 — Payment safety and crisis wording (DONE, released to production 2026-12-24)
- **One payment page per order.** Asking again gives the page that is still open. A page made for an old price is closed at Stripe before a new one opens; if it cannot be closed, no new one is made. An order whose page was just paid answers 409 until the webhook arrives.
- **A second payment is noticed.** The ids of the payment that came first are never replaced. A later card payment for an order that is already paid (by card or QR code), cancelled or refunded is written to the audit log with its Stripe ids, and its subscription is stopped.
- **A refund stops the renewals.** Refunding any payment of a membership ends its Stripe subscription: before the money moves when an admin refunds here (if that fails nothing changes and it can be tried again), and after a full refund made at Stripe (if that fails an alert is raised and Stripe sends the event again).
- **One subscription per account.** Card checkout for a membership is refused while another subscription renews; one already cancelled for the end of its period does not count. QR payment is not affected.
- **Payments to check** on the overview counts `payment.*.error` events and disputes of the last 7 days: second and unexpected payments, a different amount, part refunds, two subscriptions, a subscription that could not be stopped. These used to be emails only.
- The report page now says why a card page could not open.
- Crisis wording: more plain Chinese phrases are caught (想死了, 自尽, 要去死, 离开这个世界, 结束一切 and others), and 不想活在过去 gets a reading.
- Webhook events: add `checkout.session.async_payment_failed` to the endpoint in Stripe.
- Known limits: still only tried against the local stand-in, not real Stripe. A second payment is not refunded automatically. Two membership pages opened side by side can both be paid (repaired in Batch 138). Submitting a QR payment does not close an open card page (repaired in Batch 137). Keyword matching still misses things.

## Batch 117 — Access and abuse guards (DONE, released to production 2026-12-24)
- **Payment methods and email server settings** (site address included) are changed only by a super admin who enters the password again; other admins with the settings permission see them read-only. Each change is in the audit log as `settings.sensitive_change`, with before and after (a QR image as its hash), and is emailed to the notify address that was set before the change. Admin accounts have no email address, so there is no separate mail to each super admin.
- **Sign-in limits** count an account's attempts per address (8 in 15 minutes, 10 for an admin), so nobody can lock another person out. From the 11th attempt on one account from anywhere, each waits a little longer, 3 seconds at most. Signing in clears the account's count; the 20 per address stay. Password-reset and verification links are limited to 8 per mailbox.
- **Request limits** on reports, previews, share links, orders, the trial and the daily card; 10 per 10 minutes for the year and relationship charts. Counted per address and per account; IPv6 per /64 network.
- **Confirmed email** before the free trial and the free days of detailed reports, only while SMTP is on. The page can send the link again, and the report can be bought without it.
- **Secrets:** no built-in values any more. Production refuses a `JWT_SECRET` under 32 characters and an `ADMIN_TOKEN` under 12. Demo data needs `SEED_DEMO_DATA=true` and a local or `_test` database.
- **Secrets checked 2026-12-24:** production passes the new start-up checks; UAT has new values.
- Known limits: a guess spread over many addresses is slowed, not stopped; two-step sign-in is the answer for admins. Existing accounts with an unconfirmed address are asked too.

## Batch 118 — Keeping the server responsive (DONE, released to production 2026-12-24)
- **Worker threads** (`services/computeService.js`, `utils/workerPool.js`, `workers/compute.js`): year-ahead charts, relationship charts and PDFs are made in at most two threads, so other requests are answered meanwhile. Up to 20 wait; beyond that, or after 30 seconds of work, the answer is 503 "busy, try again". An export that fails now answers with an error instead of a broken file.
- **Year charts** share the planets' positions between charts and people. The events are the same as before; the second chart for a year takes about 20 ms instead of 300-450, a relationship chart no longer works out Mars and throws it away.
- **Birthplaces** are read at start in small steps, and a search looks only at names with the same first letters. Results are unchanged.
- **Indexes** on `orders.reading_id` and on `consultations` by user, order and status.
- **Payment QR images** moved out of the site settings into `payment_images`; settings and the payment page hold an address (`/api/payment-images/<hash>`) that browsers may keep. Saving the settings no longer sends saved images again, which failed at about three full-size ones. Images already in the settings are moved at the first start.
- **Library, articles and FAQ** are made on the server, so their text is in the first answer. An unknown article is a real 404; if the API is down the page is an error with Try again.
- Not done on purpose: finished PDFs are not kept (they are customers' reports, and the wait no longer affects others); the site settings are not cached (small once the images are out, and a stale price or switch would be worse); year charts are not sampled more coarsely (it could change dates).
- Known limits: **going back to an earlier version after the first start hides the QR images** (that version does not know the addresses): upload them again there, or restore the settings from the backup. More than two new full-size QR images in one save are still too large; save them one or two at a time. Each worker holds its own copy of the PDF fonts. Old QR images are kept for the audit log.

## Batch 119 — Work that survives failures (DONE, released to production 2026-12-24)
- **Queued work** (`jobs` table, `services/jobQueue.js`, `services/jobRunner.js`): emails and AI drafts are stored before they are done. A failed one is tried again later; one cut off by a restart is picked up within about a minute. Emails and AI drafts run side by side, two of each.
- **AI drafts**: a paid Deep Insights order, or a follow-up question, queues its draft in the same transaction, so none is forgotten. Three tries (after 1 and 10 minutes), then the admin is told. Draft with AI on the admin page starts a job and asks how it is getting on, so the 60-second proxy limit no longer matters; text saved by hand meanwhile is kept, not replaced.
- **Emails** never hold up a registration, an address change or a payment. Five tries over about two and a half hours (three over six minutes for a password reset). The job holds no address, password or sign-in link. A mail server that does not answer is given up on after 10 to 20 seconds. The monitor records the first failure and the final one.
- **Account deletion** calls Stripe outside the database transaction. A customer Stripe no longer knows counts as removed, and a try that ended halfway can be repeated. Stripe customer numbers are kept for test and live mode apart (`stripe_customers`); existing ones are moved at the first start.
- **Drawing again** after a lost answer gives the same cards: the browser numbers each draw and the server stores one reading for a number. The last result stays on the page until the new one arrives. Requests give up after 30 seconds (45 for a draw, 60 for a download), and say whether the visitor is offline.
- **Settings** carry a version: a save made from an old copy is refused with 409 instead of undoing somebody else's change, and the page sends only the parts that changed.
- **Prices of detailed reports** can be edited in Admin > Settings > Report pricing; the page no longer calls them free.
- **One unpaid order** for a report or membership plan, by a lock and a unique index. Older duplicates become `failed` at the first start, with the note "Replaced by a newer order."; an open card page of theirs can still be paid.
- Choosing a birthplace no longer searches for its full name, which could open the list again.
- Known limits: a job can run twice if the process dies at the wrong moment, so an email may arrive twice or an AI draft be paid for twice. An account with a live Stripe customer cannot be deleted while Stripe is set to test mode. The two emails an admin waits for (the SMTP test and a message to a customer) and the settings-change notice are not queued. Going back to an earlier version leaves queued work undone, and hides Stripe customers added since. Tried against a stand-in mail server and Stripe, not real ones.

## Batch 120 — One of each, smaller files (DONE, released to production 2026-12-24)
- No change to what visitors, customers or admins can do; the report texts, table definitions and first settings were compared before and after and are the same.
- **Payment:** reports, memberships and consultations use one flow (`features/payment/usePaymentFlow.ts`), which hands the dialog everything it shows. An order is made only after the payment methods have loaded.
- **Drawing:** the single card, the layouts and Seven Planets share `useCardDraw` and `CardDrawPanel`; the four chart forms share `ChartFormShell`; one `QuestionField` and one `useToday`.
- **Reading types** are listed once on the server (`domain/readingTypes.js`: name, price category, deck) and once in the site (`client/lib/readingTypes.ts`), and a test keeps the two equal. `data/categories.js` is gone.
- **Split files:** `server/db` into `pool`, `schema/` and `seed/`; the birth-chart report and the shared guidance out of `reportService`; the admin settings page and its templates into `features/admin/settings/`; the shared types into `client/lib/types/`.
- Not done on purpose: the services were not moved into folders (`payments/`, `reports/` and so on). It would touch nearly every file and import without removing any duplication.

## Batch 121 — Sign-in cookies, content policy, small fixes (DONE, released to production 2026-12-24)
- **Sign-in:** customers and admins are signed in by a cookie that scripts cannot read (`utils/sessionCookie.js`; HttpOnly, SameSite=Strict, tied to the host in production). Answers no longer contain a token, and a token in an `Authorization` header is not accepted. A change also needs the header `X-Tarawing-Client`. The browser keeps only when the sign-in ends. **Everybody signs in once more after this release.**
- **Content policy:** scripts run only with the nonce of that answer (`client/proxy.ts`), so every page is now made when it is asked for; none is built in advance. Inline style attributes are still allowed.
- **Server:** two accounts cannot take the same visitor reading; customers get named order fields only; signing in takes as long for an address without an account; a refund that Stripe reports first counts as done; changes of house in the year chart are dated to the day (they could be two days late).
- **Overview:** 12 questions to the database instead of 23, three at a time, shared by admins who ask together. Not kept any longer than that, so a verified order shows at once.
- **Kept for a limited time:** email links 7 days after they end, read notifications 180 days, all notifications a year, Stripe event numbers 90 days, audit entries two years. Audit entries about payments, orders, memberships, Stripe and sensitive settings stay.
- **Stopping:** on SIGTERM or SIGINT the server answers what it has, finishes queued work and closes the database, within 8 seconds. PM2 waits 1.6 seconds unless its `kill_timeout` is raised; what it cuts off is taken up again from the queue.
- **Site:** the tab state is written at most every 300 ms and when the page is hidden; the settings are asked for once per page; the home picture is 266 KB instead of 455 KB; the home page no longer says that readings are not templated; admins with only the orders permission see the Deep Insights queue.
- **Inline styles:** 78 of 320 moved to classes, checked by comparing the computed look of 53 pages. The other 242 followed: titles, spaces and a few named looks at the end of `globals.css`. Four places stay inline because their value is only known while the page runs, and a test allows no others.
- **Email addresses:** Cloudflare replaced the address on the FAQ page and its script to restore it was refused by the content policy. The FAQ and library pages now tell Cloudflare to leave their text alone (`features/site/EmailsAsWritten.tsx`).

## Batch 122 — Payment pages of deleted orders, AI limits, protected settings (DONE, released)
- **Payment pages:** deleting a reading or an account (by the customer or an admin) first closes the open Stripe page of its unpaid orders. It is refused while a page was just paid or cannot be closed. The unpaid orders of a deleted reading become cancelled. Money that still arrives for an order or a reading that is gone raises an alert (`payment.orphan.error`, `payment.unexpected.error`) instead of an unseen error.
- **Settings:** the AI providers and the address that is notified now need a super admin and their password, like payment methods and the mail server. Other settings admins can see them and still switch automatic drafting.
- **AI limits:** automatic drafts stop at 20 attempts a day for one account and 200 for the site (`services/aiUsageService.js`; a day runs from the first attempt). The draft is then left to a person, with an alert and an email. Drafts an admin asks for are not counted.
- **AI usage:** each call to a provider is kept for a year in `ai_calls` with its model, result and tokens, without the customer or the reading. Nothing in Admin shows it yet.
- **Refusals:** when the AI asks for a person (`[[NEEDS_REVIEW]]`) no other provider is asked and nothing is tried again.
- Known limits: the subscription of a payment whose order is gone is not stopped by itself, because nothing proves it is this site's; the alert says to cancel it in Stripe. A live payment page left open cannot be closed while Stripe is in test mode, so that deletion is refused. The two limits are fixed in the code. Tried against a stand-in for Stripe, not the real one.

## Batch 123 — Sign out everywhere, revenue by permission, database time limits (DONE, released)
- **Signing out everywhere:** customers (Account settings) and admins (Sign-in and security) can end every sign-in at once, the one asking included. An admin doing it is recorded. Plain signing out still ends only that browser's.
- **Revenue:** the overview and the membership page give amounts only to admins with the orders permission and to super admins. The others see the same pages without them; the number of paid orders stays.
- **Database:** a query, or a transaction that does nothing, ends after 30 seconds instead of keeping one of the ten connections. A connection that breaks inside a transaction is logged and thrown away; before, it could end the process. The schema upgrade at boot has no limit.
- **Checks on GitHub:** `security.yml` runs `npm audit` and gitleaks on every push and weekly, apart from the CI that decides deployments. `dependabot.yml` proposes newer versions weekly. GitHub's own secret scanning, push protection and Dependabot security updates were already on.
- **Admin users page:** a role that could not be changed now says why; before, nothing was shown.
- **Split up, same behaviour:** `settingsSecurity` into `secretBox`, `settingsViews`, `settingsMerge` and `templateRules`; the AI settings out of `paymentService` into `aiSettingsService`; the guards out of `lib/auth.tsx`; the users page into a list, a hook and two dialogs (which now start empty each time they open).
- **Removed as unused:** `levelRank`, `findOwnerAndStatusById`, and the indexes `idx_readings_user`, `idx_readings_type` and `idx_orders_user`, each covered by a longer one.
- Known limits: UAT now and then takes over 5 seconds to open a database connection (last on 2026-12-24 at 02:00 and 04:39 UTC) and the request fails. The cause is not known, and these time limits do not cure it. UAT's disk was very busy at the timeout of 12:12 UTC that day, while deployments were waiting for each other; that fits, but proves nothing.

## Batch 124 — Newer packages (DONE, released)
- **Server:** pdfkit 0.21 (from 0.15), nodemailer 10.6, bcryptjs 3 and dotenv 18; 51 packages fewer in all. bcryptjs writes new password hashes as `2b` and still accepts the old `2a` ones. dotenv 18 announces itself at start unless told not to, so `server.js` asks it to be quiet.
- **Client, tools and CI:** Playwright 1.66, eslint 10.17, React types, `setup-node` 7.2.
- **PDFs compared:** the same 17 reports (every type that has one, Chinese, Deep Insights with a follow-up, odd characters), with and without the template, drawn by both pdfkit versions: no pixel differs.
- Left out on purpose: TypeScript 7 (`typescript-eslint` refuses it) and `@types/node` 26 (the site runs on Node 24, so the types should be 24).

## Batch 125 — Backups can be encrypted (DONE, released, not switched on)
- **Encryption:** with `BACKUP_PUBLIC_KEY` in `backup.env`, `backup.sh` keeps the databases, roles and `.env` only encrypted (gpg, AES-256). Without it the backup is made as before and says that it is not encrypted. A missing or wrong key, or a private one, stops the backup.
- **Off-site copy:** `pull-offsite.sh` takes both kinds and fails when a readable backup follows an encrypted one. The copy on the UAT server is replaced by hand, before the switch.
- **Restore:** `restore-database.sh` opens a `.dump.gpg` completely before it creates anything.
- **Tested** with the real gpg on Linux, and once with PostgreSQL 17: 150,000 rows backed up, encrypted, copied, opened and restored, the same. `backupEncryption.test.js` is skipped on Windows.
- Known limits: nobody can open the backups without the private key and its passphrase. While a backup runs its files are readable on the VPS for some seconds, as the database itself always is. A checksum shows damage, not who made the file.

## Batch 126 — Express 5, TypeScript 6, Node 24 types (DONE, released)
- **Express 5.3** (from 4.22), checked against its upgrade guide. Three things needed a change: `req.query` cannot be replaced, so a checked query is in `req.validQuery`; a request without a body has no `req.body`, so `validate` checks it as an empty one; a port that is taken is handed to the `listen` callback, so `server.js` ends there. Without that the server would report that it was listening and stay up unheard (`busyPort.integration.test.js`).
- **Query strings:** `?q[]=a` and `?q[a]=b` are no longer read as a list or an object. The site sends neither.
- **TypeScript 6.0 and `@types/node` 24:** `baseUrl` is gone from the client's `tsconfig.json`, and the client tests compile with `node16` modules and the ES2022 library.
- An address with a broken escape (`/api/library/%zz`) still answered 500, as it did with Express 4; mended in Batch 127.

## Batch 127 — Addresses that cannot be decoded (DONE, released)
- An address with a broken escape, such as `/library/%FF`, answers 400 instead of 500: the API in `errorHandler` (`utils/http.js`), the pages in `client/proxy.ts`, because Next.js fails on it before any page runs.
- The pages answer with one plain sentence, not the site's own error page.
- Known limits: on production an address whose escape is cut short or not hexadecimal (`/library/%A`) never reaches the site. Traefik, shared with other sites on that server, refuses it, and Cloudflare shows visitors 520 for some of these. Left as it is.

## Batch 128 — Fewer questions to the database (DONE, released)
- `tests/server/queryCounts.integration.test.js` counts what one request asks the database. The signed-in price list went from 14 questions to 5, opening a reading from 12 to 6 (session check included).
- Prices are worked out from one `priceBasis` (`pricingService`: membership settings, site settings, level), read once per request.
- Pages that only show prices or the site's name share one reading of the site settings for up to 10 seconds (`services/siteSettingsCache.js`); a save clears it at once. Orders, checkout, payment methods, free access and email still read the database.
- A detailed report no longer writes an AI prompt nobody read. `readings.ai_prompt` keeps its old rows; the admin page builds the prompt afresh, as before.
- The reading list no longer sends cards and charts (25 birth charts: 121 KB to 5 KB). `users.last_active` is written at most every 5 minutes for each account.
- Median times, before and after, on a development machine with the test database across the local network: price list 36 to 9 ms, one reading 25 to 11 ms, reading list 35 to 8 ms, birth chart report 20 to 10 ms.
- Known limit: a second API process would show a changed price or site name up to 10 seconds late. Orders are priced from the database there too.

## Batch 129 — Draws that outlive a reload, reading search (DONE, released)
- A draw whose answer was lost keeps its number in the tab's store (`draws` in `client/state/reducer.ts`), so asking again after a reload gives the same cards. It goes with the session at sign-out, and with the tab.
- The dashboard finds saved readings by words in the question, type and day (`GET /api/readings?q=&type=&from=&to=`). Days are the visitor's own; the list and its search live in `features/account/useReadingList.ts`.
- The dashboard now says when a PDF could not be downloaded or a list not loaded; before, the message was hidden once readings were on the page.
- Known limits: the search looks at the question only, not at reports or notes (notes: see Batch 135). The draw number is lost if the tab is closed.
- `stripe.integration.test.js` (account deletion) failed twice in a row with `ECONNRESET` on a call to the test API, then passed 6 times out of 6, as did the code before this batch. The cause was not found.

## Batch 130 — AI usage page, pictures for share links (DONE, released)
- **AI usage** (`/admin/ai-usage`, `GET /api/admin/ai-usage?days=`, settings permission): calls to AI providers by day and by model, used, unusable or failed, with the tokens the providers reported, and how many automatic drafts the running 24 hours have had of the site's 200. It reads `ai_calls`, which names no customer and no reading.
- **Share links** give chats and social sites a title and a picture of 1200 by 630 (`app/(site)/share/[key]/opengraph-image.tsx`, drawn with `next/og`, which is part of Next.js). `GET /api/share/:key/picture` gives it only the reading's type and its cards; a birth chart's picture says only what kind of chart it is. A link that is no longer shared has no picture.
- Known limits: no costs in money, because providers set their own prices. A chat or social site may keep a picture it has already fetched after the sharing ends. The picture's address is built from `SITE_URL` (default tarawing.com), so a link shared from UAT shows no picture unless UAT sets it. The picture uses the font that comes with `next/og`, not the site's own. No real chat app has been tried.
- `jobs` and `reliability.integration.test.js` failed once while both halves of the database tests ran together (the queue test took 121 seconds instead of 13), then passed alone and with their whole half. The messages of the failure were not kept, so load is the likely cause, not a proven one.

## Batch 131 — Job leases on a slow database, and two small repairs (DONE, released)
- **A job's lease is renewed by one request at a time** (`keepLease` in `services/jobRunner.js`). While the database was slow, every beat used to add another waiting request. A beat that finds one still waiting is now only remembered, and a fresh renewal follows as soon as the answer comes, because a late answer brings a lease that is already old. Covered without a database by `tests/server/jobRunner.test.js`.
- Known limit: a database that answers no renewal for a whole lease (60 seconds) still lets another process take the job, so handlers must keep allowing for a second run.
- **The "Sign in" button** shown on the dashboard after signing out no longer touches the footer (`signInCookie.spec.ts` measures the gap).
- **`shutdown.test.js`** waited a fixed 50 ms for its request to arrive and failed on a busy machine; it now waits for the request itself.

## Batch 132 — What a cut connection in a test means (DONE, released)
- **When a call to the test API gets no answer**, the test now says whether the API is still running or how it ended, with the last lines it wrote (`tests/server/support/apiServer.js`). Before, only `fetch failed` was seen, so the `ECONNRESET` of batch 129 could not be explained.
- Ruled out by trying: a kept connection used after the test process stood still for 1 to 8 seconds, and a new server on the port of a stopped one. The Stripe tests then passed 9 times out of 9, three at a time, so the cause is still not known; the next failure will show more.
- **UAT answers slowly while it is being deployed.** On 2026-12-25 the health check and the home page gave no answer within 20 seconds around 22:30 UTC: the build runs on the same host, the processor waited for the disk 23 to 36% of the time, memory was being swapped, and a database connection timed out. Afterwards the health check took 4 ms. Production has not shown it.
- README, AGENTS, `docs/AUTO-DEPLOY.md` and the shared method guides (both languages) follow batches 122 to 132: the kept draw number, preview pictures, limits of automatic drafts, AI usage.

## Batch 133 — Security repairs from the code audit (DONE, released)
- **Email templates** now need a super admin and their password, like the mail server. Before, an admin with only the settings permission could point the link in the password email at another site. The record keeps each template's subject and a hash of its text. Other settings admins can read the email templates; PDF and free templates are theirs to change as before.
- **Admin accounts:** adding or deleting an admin and resetting their two-step sign-in ask for the super admin's own password, so a sign-in left open is not enough.
- **Unknown settings** are refused with 400 instead of being stored.
- **Passwords** are hashed and compared in worker threads of their own (`utils/passwords.js`, at most two). Twenty sign-ins at once used to hold up every other request for about 2 seconds on a development machine. Over 100 waiting, sign-in answers 503.
- **Share pictures:** the site's server passes on the visitor's address, so the limit is 120 in ten minutes for each visitor instead of 600 for all together, and a refused visitor gets no picture (429).
- **Smaller:** limits on opening an email link, on marking a notification read, and on deleting, noting or unsharing a reading; the request log leaves out share keys and reading ids, takes over only a well-formed `X-Request-Id`, and marks requests that were cut off; `%` and `_` in the admin user search are looked for as written.
- Known limits: which visitor asks for a share picture depends on the reverse proxy setting `X-Forwarded-For` for the site as it does for the API; without it all visitors share one count.

## Batch 134 — Customers can ask for a refund (DONE, released)
- **Repair: membership and consultation payments by QR code could not be verified in Admin > Orders.** The page knew only two of the four waiting statuses, so it showed no Verify or Reject button for them (the server always allowed it). `adminOrders.spec.ts` covers all four.
- **Repair: the refund question for a card payment said no money moves**, while Stripe refunds it at once. It now says which of the two happens, with the amount.
- **Orders tab in the dashboard:** every order of the customer, and "Ask for a refund" on a paid one that cost something. The reason is optional. Orders outside the 7-day unused rule can be asked about too, because the terms promise help with something not delivered or faulty. A request can be withdrawn until it is answered; after it was declined the page points to support.
- **Admin:** a "Refund requests" number on the overview, a "Refund requested" filter (oldest order first), the customer's reason, the rule as it applied when they asked, and "Decline refund" with a reason the customer sees (notification and email). Refunding, also in Stripe's own pages, ends the request. No money moves without a person.
- **While a request is open** the Deep Insights report or consultation answer it is about cannot be published for the first time, the order cannot be removed from the list, and the account cannot be deleted.
- Kept in `refund_requests`, apart from the order: in the customer's export, removed with the account, and two years after it ended.
- The terms name the new way to ask; the rule did not change. The privacy page says what a request keeps, who reads it and for how long.
- Known limits: a customer who is suspended has to write to support. Whether a membership was used is still judged broadly (`orderUsage.js`), so an admin should look (narrower since Batch 141). Stripe was tried only against the stand-in.

## Batch 135 — Search in notes, no lint warnings left (DONE, released)
- **Reading search** also looks at the customer's own note ("what happened later"). A reading found only by its note says "Found in your note". What staff write about a reading is never searched.
- **The 14 `set-state-in-effect` warnings are gone** and the rule is an error again. Eleven places were rewritten; three keep the pattern with the reason beside it, because the browser's storage can only be read after the page has loaded (`auth.tsx`, `sessionStore.tsx`) or the next check must start afresh (`authGuards.tsx`).
- Known limit: reports are still not searched (they are since Batch 143).

## Batch 136 — Card payments in the privacy page, support text without cards (DONE, released)
- **The privacy page describes both ways to pay.** It spoke only of QR codes. It now says that a card is entered at Stripe, what Stripe is sent (email address, kind of product, amount, order number), what is kept here, and what deleting the account does there. It has not had a legal review.
- **A refund reason that sounds like a crisis is answered without speaking of cards.** The text said "we have not drawn one" where nobody had asked for a reading: `crisisSupport(text, { reading: false })`. The helplines are the same.

## Batch 137 — One order, one way to pay (DONE, released)
- **Submitting a QR payment closes the order's open card page** (`leaveCardPage` in `stripeCheckoutService.js`), so the same order cannot be paid by card afterwards. If the card was just paid, the submission is refused and the customer is told that the card payment is being confirmed. If a card page is opened at the same moment, the customer is asked to try again.
- **When Stripe cannot close the page the submission is still taken**, because the customer's money may already be on its way.
- **Repair: a card payment for an order with a submitted QR payment raised no alert** unless an admin had already verified the QR payment. The order became paid and left the list, and nobody looked for the other payment. It now raises `payment.both_ways.error`, on the overview and by email.
- Known limits: tried only against the stand-in for Stripe. A customer who sent money by QR code but never submits it here can still pay by card; nothing tells us of the first payment.

## Batch 138 — One membership page at a time (DONE, released)
- **Opening the card page of one membership plan closes the page of another**, so a customer who compares plans in two tabs cannot end up with two subscriptions. The first plan can still be chosen again. Pages for reports and consultations are left alone.
- If the other page was just paid, no new page opens and the customer is told that payment is being confirmed. If it cannot be closed, no new page opens either. Of two plans opened at the same moment at most one page stays open.
- The alert about two subscriptions stays, for what this cannot see.
- Known limits: tried only against the stand-in for Stripe. A plan paid by QR code and another by card are still two memberships (repaired in Batch 139).

## Batch 139 — One membership, whichever way it is paid (DONE, released)
- **Submitting a QR payment for a membership closes the open card pages of other plans.** The submission is always taken, because the customer's money may already be on its way.
- **While a submitted membership payment waits to be checked, no plan can be paid by card**, and the customer is told why. After an admin verifies or rejects it the card can be used again. Reports and consultations are left alone.
- **If a card page could not be closed and is paid all the same**, `payment.two_memberships.error` appears on the overview and is emailed, naming both orders, so an admin asks the customer before verifying the QR payment.
- Known limits: tried only against the stand-in for Stripe. A customer whose card subscription already renews can still submit a QR payment for another plan, and nothing warns the admin; two QR payments for two plans are both taken (both repaired in Batch 140).

## Batch 140 — No second membership by mistake (DONE, released)
- **Another plan cannot be ordered while a submitted membership payment is being checked, or while a card subscription renews.** The customer is told why before paying. Once an admin has verified or rejected the payment, or the subscription is cancelled, a plan can be ordered again.
- **A QR payment that was already submitted is still taken**, for example from a second tab, because the money may be on its way. If it would be the second membership, `payment.two_memberships.error` appears on the overview and is emailed, so an admin asks the customer before verifying it.
- When Stripe cannot be reached, plans can still be ordered and paid by QR code; the subscription is then not checked.
- Known limits: tried only against the stand-in for Stripe. A person with two accounts is not noticed.

## Batch 141 — What counts as using a membership (DONE, released)
- **Repair: a membership was called used when any reading with a report was touched after the payment**, for example by writing a note on an old reading, or when a report ordered before the membership was published after it. The refund hint then said that the order is outside the rule.
- **A detailed report opened without paying now keeps when and why** (`detail_opened_at`, `detail_free_by`): the membership made it free, the account is new, or it costs nobody anything. Only the first counts as using the membership. Both are in the customer's export.
- Another paid purchase after the membership still counts as use, as before, at any price.
- A report opened free before this was recorded, on a reading that changed after the payment, gives "check by hand" instead of a no.
- The rule in the terms did not change, and refunding is still a person's decision.
- Known limit: other uses, such as looking at the lower prices, are not recorded.

## Batch 142 — Prices and discounts set by the owner (DONE, released)
- **Prices set by the owner on 2026-12-27 (US$):** tarot, spreads, natal, transit and synastry: detailed 9, Deep Insights 29. Year ahead and relationship: detailed 19 (it was free), Deep Insights 39. Advanced membership 9 a month or 99 a year; VIP 19 a month or 199 a year. A personal reading and a consultation cost 89 (they were 49).
- **Discounts:** Advanced 40% on detailed reports, 25% on Deep Insights; VIP reads detailed reports free and pays 50% less for Deep Insights. For the dearest (personal readings, consultations, and the year-ahead and relationship Deep Insights) it is 10% and 20%. A month of membership and one order never cost less than the order alone; `membership.test.js` holds this for every default price.
- **A free trial lowers the price of reports only.** Personal readings and consultations stay at list price until a plan is bought or given; a plan bought during the trial counts at once, although its period begins after the trial.
- **New accounts read detailed reports free for 7 days** (it was 30). This goes together with a trial, and the lower price counts; discounts are never added up. A report opened before stays open, but accounts between 8 and 30 days old lose what was left of their free days.
- A site set up before gets these prices once, at its next start (`server/db/seed/prices.js`, `priceSeedVersion`), and only where the price was still the earlier default; a price an admin chose is kept. Membership prices and discounts follow the defaults only while nobody has saved the membership settings in Admin.
- Known limits: a trial still takes 25% off a first Deep Insights report, once for each account. A month of VIP costs the same as one detailed year-ahead or relationship report, and VIP members read those free.

## Batch 143 — Search in reports (DONE, released)
- **Reading search** also looks at the reports (`reportContains` in `repositories/lists.js`), as far as the customer may read them now: the simple report, the detailed report once it is open, and Deep Insights with its follow-up while the newest order for it is paid. A draft, a detailed report that is not open and a refunded report are never searched, so a search cannot tell what they say.
- A reading found only that way says "Found in your report". The text itself is not sent.
- The statuses that open a detailed report are listed once, in `domain/detailStatus.js`.
- Known limit: a report is written when it is first opened, so a reading whose report was never opened is found only by its question or note.

## Batch 144 — Phase two of the code audit: clearer structure, room for long AI reports (DONE, released)
- **Long AI reports.** Claude gets 16000 output tokens instead of 4000, because current Claude models think first and that counts against the limit. DeepSeek and OpenAI-compatible providers get 8000 for the two long reports (year ahead, relationship) and 4000 for the rest; OpenAI keeps 16000. A provider gets 3 minutes, or 4 for a long report, instead of 55 seconds.
- **Structure, nothing else changed:** sign-in tokens are made in `utils/signInTokens.js`, so no service requires a middleware (`layering.test.js` checks it); request schemas have one file per subject; how a provider is asked is in `services/aiProviders.js`; the admin orders page, the dashboard and `ReportFlow` are in smaller parts. Three unused styles, one unused schema and needless exports are gone.
- Known limits: not tried with a real model, because neither UAT nor production has an AI provider. An OpenAI-compatible model that allows fewer than 8000 output tokens may refuse a long report. A provider that hangs holds up the next one for 3 or 4 minutes.

## Batch 145 — Test cards, renewal price and three days (DONE, released)
- **In Stripe's Test mode only accounts a super admin names can pay by card** (Admin > Stripe, "Accounts that may use test cards"). Before, any visitor could have used Stripe's public test card and got a paid order without money. With nobody named, nobody is offered it. Accounts are kept by id, so a changed address keeps its place and a freed address gives nobody access. Live mode is open to everybody, as before.
- **A payment made with a test card is marked in Admin > Orders and left out of the income figures** and paid-order counts (overview and membership sales). `TEST_PAYMENT_SQL` in `domain/orderStatus.js` says which orders these are; an order whose test page was opened but that was then paid by QR code is a real payment.
- **The terms say that a card membership renews at the price it was bought at**, which is what Stripe has charged all along; they said "the price then shown". The payment dialog and the membership page say it too.
- **Deep Insights and personal readings are ready within three days of the payment being confirmed**: in the terms, the payment dialog, the waiting note and the notification.
- Known limits: what a test payment bought (a membership, a report) stays until the order is refunded. Members after a trial ("bought afterwards") still include test purchases. Tried only against the stand-in for Stripe. The terms have not had a legal review.

## Batch 146 — A reminder before the three days run out (DONE, released)
- **An email to the notified address when a paid report has a day left** (`services/reportDeadlineService.js`, looked for at start and every hour): one email for all that came due, naming the reading, its type, when it is due and whether a draft waits, never the question or the customer. Each order is told of once (`orders.report_reminded_at`), and only once the site can send email.
- **The overview shows "Reports due"** (overdue, and due within 24 hours), and Admin > Deep Insights has a "Due" column. Both work without email.
- Three days count from the payment being confirmed (`domain/reportDue.js`). A report held up by an open refund request is left out until that is decided. A follow-up question has no promised day.
- Known limits: there is no second email once a report is overdue (Batch 150 adds one). If a refund request is declined after the three days, the report shows as overdue at once.

## Batch 147 — Phase three of the code audit: less work for the same pages (DONE, released)
- **The visitor page no longer adds up the past each time it opens.** The timer does that every 6 hours; the page does it itself only when it is the first look after midnight UTC, so yesterday is never missing.
- **Opening a saved reading asks the server for it once**, not twice.
- **Checks of whose reading it is, and the row locks, no longer fetch the reports.** The reading page also leaves out drafts, staff notes and birth details.
- **Notifications are indexed by person and time** (the old index is dropped when the server starts), and the list of audit event kinds steps through its index instead of reading the whole log.
- **The library, the FAQ and the sitemap share one reading of the published texts for up to a minute.** A change made in Admin shows at once; one made straight in the database shows within the minute.
- **Typing under a chart no longer draws it again.** Measured with the processor slowed 4 times, a key took 10 ms without a chart and with one 22 (natal), 21 (transits), 29 (synastry) and 52 (year ahead); now 10, 12, 15 and 11.
- Calculations are not cached: a chart takes 3 ms and a year chart 27 ms.
- Known limits: the gain in the database was not measured.

## Batch 148 — Phase four of the code audit: sending again, request counts, searching readings (DONE, released to production 2026-12-27)
- **A draw or chart asked for without a connection is sent by itself once there is one**, under the same number, so a draw that did arrive gives the same cards. The visitor is told so. It is not sent if the form was changed, the page left or reloaded, or the person signed out; pressing the button again works as before.
- **Requests, server errors and slow answers (2 seconds or longer) are counted for each route and hour**, kept for 30 days, without address, account or reading. The overview shows the last 24 hours, Admin > Monitor 1, 7 or 30 days with the routes that failed or were slow. Health checks are left out.
- **The admin is mailed** when, within ten minutes, at least 5 requests and 5% fail, or at least 10 and 20% are slow; at most once in six hours for each. The monitor records it also while the site cannot send email.
- **Admin > Readings can be searched** by question, follow-up, customer name or email, staff notes or reading number, and narrowed to one type; the list shows the question. The reports are not searched, nor the customer's own note.
- Known limits: the limits for the notices are a first guess and were not tried against real traffic. Up to a minute of counts is lost if the process is killed. Counts are of the API only, not of the pages the frontend makes. A browser that does not notice its lost connection says "could not be reached" and may not send again by itself.

## Batch 149 — Discount codes, coupons and invitations (DONE, released to production 2026-12-27)
- **Admin > Products** holds the Membership page and the new **Promotions** page. A promotion is one code for everybody (such as `XMAS5`: an amount or a percentage, products, smallest price, first and last day, uses in total or per customer, shown when paying or not) or 1 to 200 codes that work once each. The end is three months away unless another is chosen, and the server compares the time at every use. Codes can be paused, resumed, ended and given another last day; what they take off cannot be changed.
- **A customer** applies a code or their own coupon in the payment dialog; the server gives the price. A code is never added to a member discount: the lower price counts. An unpaid order keeps its code and price for a day, also after the promotion ended. A refund or cancellation gives the use back. An order that a code makes free is confirmed with a button.
- **Memberships:** a code lowers the first payment only. Paid by card, Stripe gets the list price and a one-time coupon, so it renews at the list price; the dialog and the Terms say so.
- **Coupons of one customer:** dashboard > Coupons lists them and takes a code that was given; Admin > Users > Coupons shows, gives and cancels them (users permission). A new account gets $5 off its first paid order, usable once the email is confirmed.
- **Invitations:** each customer has a link (`/register?invite=...`). The inviter gets a $5 coupon seven days after the friend's first real payment if it was not refunded, at most 100 in 12 months. They see when somebody joined, never who. The amounts, smallest prices, months and the limit are set on the Promotions page.
- **Results by channel and by promotion:** paid, free and refunded orders, and the money for admins who may see revenue. Test cards and renewals are left out.
- Export, account removal, retention (codes two years after they ended, unless a payment names them), Terms and Privacy cover all of this.
- Known limits: tried only against the stand-in for Stripe. Accounts from before this batch get no new-customer coupon. Somebody who opens a second account with another email address gets another new-customer coupon and can invite themselves; the 7 days, the confirmed email and the need for a real payment make it cost more than it brings, but nothing detects it. A percentage leaving less than $0.50 makes the order free, because a card cannot be charged less. An order counts for the code it was paid with only; somebody who came through a channel and used no code is not seen.

## Batch 150 — A second reminder, and an honest answer when the database is busy (DONE, released to production 2026-12-28)
- **A paid report that is overdue is told of once more** (`needsTelling` in `domain/reportDue.js`). The subject says how many are overdue. A report that was overdue when it was first told of gets no second email. Nothing changed in the tables: `orders.report_reminded_at` holds the last time, and whether that was before the report was due says if the second email is still to send.
- **When no database connection can be had within 5 seconds the API answers 503** with "The site is very busy right now. Please try again in a moment." and `Retry-After`, instead of 500 "Internal server error". It is logged and counted as a failure as before.
- Why it happens on UAT: that machine (4 cores, 3.7 GB, shared by several projects) also runs their builds and tests, and most of these errors fall in such minutes. None were seen in the production logs that were looked at.
- Known limits: there is no third email, and the customer is not told that a report is late. The 503 makes the message better, not the machine faster. A request that lost the database halfway may have done part of its work, as before.

## Batch 151 — Links that bring a discount code along (DONE, released to production 2026-12-28)
- **A link such as `https://tarawing.com/?promo=XMAS5` keeps its code in the browser tab** until the customer pays for something; the payment dialog then has it filled in and says where it came from. It is used only when they press "Use code", and the server decides as before. It works at the end of any public page address and survives a refresh, looking around and signing in.
- **Admin > Products > Promotions has "Copy link"** for a code for everybody, and "Copy links of free codes" for codes that work once each.
- Anything that does not look like a code (4 to 24 letters, digits or hyphens) is ignored. The address of a page view is counted without its query, so the code is not stored there. The privacy page says that the tab keeps it.
- Known limits: the code is lost when the tab is closed, when somebody signs out, or when they go on in another tab, such as the one their confirmation email opens. Opening a link is not counted; the results still count paid orders by the code they used.

## Batch 152 — Telling a customer that a coupon is about to end (DONE, released to production 2026-12-28)
- **A customer gets one notice in the app when a coupon of theirs ends within seven days**; coupons that come due together share it. No email is sent.
- Nothing is said of a coupon that is used, kept by an unpaid order, paused, cancelled or not started, of the first-order coupon of somebody who has bought, or of one given less than seven days ago. A code taken into an account is told of like a coupon; codes nobody owns are not.
- The server looks once an hour and when it starts. When a promotion gets another end date, its codes can be told of again.
- Known limits: only somebody who opens the site sees the notice. A coupon given with less than a week left gets no reminder besides the notice that it was given. The day is the UTC date.

## Batch 153 — Three days for follow-ups too, and telling a customer what is late (DONE, released to production 2026-12-28)
- **The answer to a follow-up question is promised within three days of the question**: in the terms, on the reading page and in the admin queue. The admin overview and the reminder emails count it like a report (`OWED_SINCE` in `repositories/orders.js`).
- **A customer gets one notice in the app when a paid Deep Insights report or personal reading is not published three days after the payment was confirmed, or a follow-up not answered three days after it was asked** (`services/reportDelayService.js`, looked for at start and every hour). It names the order, says sorry and that they will be told when it is ready. No email is sent.
- Each is told of once (`orders.late_told_at`; what was said about the report does not count for its follow-up). Nothing is said while a refund request is open; if it is declined and the report is late, the customer is told then.
- **The reading page stops promising three days once they are over** (`deepInsights.late`, `followUp.late`) and says that it takes longer instead, until the report is published.
- Known limits: only somebody who opens the site sees the notice. It does not name a new date or mention a refund. When this version first starts, reports and answers that are late already are told of at once, questions asked before this promise included.

## Batch 154 — What was not delivered fits the refund rule (DONE, released to production 2026-12-28)
- **Repair: a Deep Insights report, personal reading or consultation that was paid but never delivered was called "Outside refund rule" from the eighth day on**, and the customer who asked read that such an order is not usually refunded. The terms say the opposite: what was not delivered is put right or refunded. It now fits the rule however long ago it was paid, with the reason "Paid more than 7 days ago, but not delivered yet." (`domain/refundWindow.js`).
- When the report was delivered but the answer to its follow-up question is late (three days), the hint is "Check by hand" instead of "Outside refund rule".
- The refund dialog shows the customer the reason for each of the three answers. The hint stays advice: a person decides, and no money moves by itself. The terms did not change.
- Known limits: a detailed report is written when it is opened, so one that was never opened is not counted as undelivered. Requests made before this version keep the rule as it was stored then. The late notice still does not mention a refund.

## Batch 155 — Deep Insights built around what stands out, in fixed parts (DONE, released to production 2026-12-28)
- **Rules pick the core tensions before the AI is asked** (`services/featureExtractor.js`): up to four ranked entries, sent first in the data as `core_focus`. Cards: opposed positions, many major arcana or reversals, missing or ruling elements. Charts: T-squares, grand crosses, close hard aspects, four planets in one sign or house, Mercury, Venus or Mars retrograde in house 1, 4, 7 or 10, missing elements, and the like for transits, two charts and a year. Without a birth time nothing is built on the Moon.
- **The reply has fixed parts** (`services/deepInsightsFormat.js`): `summary`, `dimension_analysis`, `actionable_advice`, `caution`. Anthropic and OpenAI are held to the schema; DeepSeek and OpenAI-compatible services are asked for a JSON object, and the server checks the parts. Headings and lists are set by the server; a reply with a part missing goes to the next provider.
- The rules ask for cross-reading, a restrained tone, no fatalism or alarm, and steps that say what, with whom and when. Reflection questions and the closing sentence are gone; the seven-day plan is now the advice.
- The prompt an admin copies still asks for text with `== Heading ==` lines, so the answer can be pasted as a draft. Follow-up answers are as before.
- Known limits: not tried against a real AI provider. The thresholds are our own choice. The server checks that the parts are there, not how good they are: an admin still reads every draft. An OpenAI model older than GPT-4o refuses the schema, and the next provider is asked.

## Batch 156 — Customers see where they are signed in (DONE, released to production 2026-12-28)
- **Account settings lists every sign-in**: the browser and device ("Chrome on Windows"), the day it began and the day it was last used, and which one is this browser. Any other can be signed out by itself; it is signed out at its next request.
- Each sign-in is a row in `user_sessions`, named in its token (`sid`); without the row the token stops working (`middlewares/auth.js`). **Plain signing out now ends the sign-in on the server too**, so a copied cookie is worth nothing afterwards; before, it only left the browser.
- Kept: our own name for the browser (`domain/deviceName.js`), the two times, no IP address and not the string the browser sent. Rows go when somebody signs out, with the account, or after 30 days; they are in the customer's export. The privacy page says so.
- Nobody is signed out by the release. A sign-in from before it works until it runs out (30 days at most) but is not listed, and the page says that.
- Known limits: customers only, not admins. No notice of a new sign-in is sent. Two alike browsers can only be told apart by their days. A browser that hides what it is shows as "Unknown browser". Going back to an earlier version makes an ended sign-in work again until it runs out.

## Batch 157 — A draw its owner can repeat (DONE, released to production 2026-12-28)
- **Every card draw goes through `dealCards`** (`domain/shuffle/deal.js`): shuffle, optional cut, top cards, each with its orientation, all from the one secure stream of the reading. The chance of a reversal can be set (0.5 by default); only tarot has reversals. No route uses a cut or another chance yet.
- **Each card in `resultBasic.cards` also has `cardId`, `isReversed`, `positionIndex` and `positionMeaning`**; `position` and `card` stay as they were.
- **The seed of a draw is kept in `readings.draw_proof` and shown to whoever may see the reading, once the cards are dealt** (`drawProof`: version, seed, its SHA-256, chance of reversal, cut), daily cards included. It is in the account export; share links, admin pages and the AI prompt do not carry it. The visitor's gesture is still not stored, and the seed does not reveal it.
- **"How these cards were drawn" under the cards** shows the seed and its hash and deals the draw again in the browser (`client/features/draw/proof/replay.ts`, written apart from the server's code).
- Known limits: this shows that the cards fit the seed, not that the server did not choose the seed; that would need a promise shown before the gesture. Readings from before this have no seed. An anonymous reading shows its seed, like its cards, to anybody who has its number, until an account takes it. The check needs HTTPS or localhost, as the gesture does. Several packs at once are not supported.

## Batch 158 — Chart precision and historical time zones (DONE, released to production 2026-12-28)
- **Longitudes are stored with six decimals.** They were cut to 0.01° (up to 36 arcseconds) and later calculations started from the cut value: of 1585 year-ahead dates sampled, 5.4% were off by a day or two. What the pages show is unchanged.
- **Terrestrial time follows the leap seconds since 1972** (`domain/astrology/deltaT.js`); the library's formula was 6.5 s too high by 2026, about 3.6 arcseconds of the Moon.
- **The mean node includes nutation** (it was up to 17 arcseconds off Swiss Ephemeris, now under 1). Charts also carry the south node and the true north node (within 12 arcseconds of Swiss Ephemeris in six charts), listed under the chart. Reports do not use them.
- **111 zones have their own history before 1972** (`data/historicalZones.json`, from the tz database 2026f with its historical file): Amsterdam in the summer of 1935 was about 20 minutes off, Stockholm in the summer of 1943 an hour. Checked against Python's reading of the same database at 178,500 moments.
- **A birthplace on Xinjiang time asks whether the record used Beijing time**, with a button on the form; coordinates near a border with another clock are flagged.
- Known limits: saved charts are not recalculated, so casting one again can give slightly other positions, and another Ascendant where the time zone was corrected. A share link still gives longitudes to 0.01° only, and leaves out every caveat about a time zone. About a third of the cities that get a neighbour's zone from their coordinates are not flagged. Planets were still within about 30 arcseconds, not one (Batch 159).

## Batch 159 — Planets from JPL's own table; orbs in one place; applying and separating aspects (DONE, released to production 2026-12-29)
- **The Sun through Pluto come from a table of NASA JPL's DE441** (`domain/astrology/data/ephemeris.bin`, 6 MB, built by `scripts/build-ephemeris.mjs`), from late 1799 to the first days of 2202. At 1,067 moments for each body that it was not built from, the median difference from JPL is 0.0005 arcseconds and the largest 0.86 (Uranus close beside the Sun, whose gravity bends its light abruptly); before, Neptune and Pluto were up to 30 off. `astronomy-engine` stays for the Earth's rotation and tilt, the Moon's orbit and dates beyond the table.
- **Charts are calculated faster**, on one development machine: a birth chart took 11 ms and takes 0.7 (medians), a year ahead from a new date 414 and 17. Year-ahead contacts are found to the minute instead of a quarter of a day, and from exact positions of the outer planets: of 1,046 dates compared, 267 moved by one day, none by more, and none appeared or vanished. The first chart after a start, about 0.35 s, is calculated before the server listens.
- **All orbs are in `domain/astrology/orbs.js`**, by kind of chart, aspect and group of bodies, with a share for separating aspects. The numbers are the ones used before: 25,183 aspects of 250 random births and pairs came out the same, before the planets themselves moved to the new table.
- **Aspects say whether they are applying or separating** (`phase`) in the tables, the wheel's descriptions, the reports and the AI prompt. It is left open for the angles of a birth chart, between two people's charts, and when a missing birth or transit time leaves it undecided.
- **`houses.houseSystemFallback`** is true when whole-sign houses stand in for Placidus.
- The FAQ answer on accuracy names the new source; on an existing site it changes at the next start, only if nobody edited it.
- Known limits: saved charts are not recalculated and show no phase. The orbs are not yet different for different bodies: that is a choice about reading, not about precision. An applying aspect may never become exact if the planet turns retrograde first. Chiron still comes from its older table (within 20 arcseconds in six charts), and the true node is within 60. Uranus differs by up to 0.8 arcseconds from the newer orbit JPL uses for the planet itself.

## Batch 160 — A bell for messages, worded by an admin (DONE, released to production 2026-12-29)
- **Signed-in customers have a bell at the top of every page** with the number of unread notices. It opens a list of the latest 50, read ones included, and "Mark all as read". On a phone it stands beside the menu button. It replaces the box on the dashboard, which showed five unread ones and lost them once dismissed (`client/features/notices/`).
- **A notice opens what it is about**: the reading (at the Deep Insights part for a report, a personal reading or a follow-up answer), the consultation question, the orders, the coupons or the membership page. On that page already, it is loaded again so that the news shows.
- **All 25 kinds of notice have a title and a text in `server/domain/notices.js`**, and each can be worded in Admin > Settings > Templates > Notification templates, by anybody with the settings permission. Only changed texts are saved; "Use the built-in text" goes back. A placeholder the notice does not have is refused. The audit log keeps the words.
- A personal reading that is answered now has a notice of its own; before, it was called a Deep Insights report.
- Known limits: the bell looks when a page opens or the tab comes back (at most every ten seconds), so a page left open does not ring. Notices from before this version have no title and open nothing. A kind of notice cannot be switched off. Email texts are separate, and those about payments, coupons and consultations still cannot be edited. An admin who changes a text that promises three days changes only the words, not the promise in the Terms.

## Batch 161 — Chiron from the same JPL table; birth chart orbs by group of bodies (DONE, released to production 2026-12-29)
- **Chiron is now in `data/ephemeris.bin`** with the planets (`scripts/build-ephemeris.mjs`, JPL orbit solution 171) and has its own file no longer. At 40 moments the table was not built from it is within 0.002 arcseconds of JPL, and within 0.1 of Swiss Ephemeris in six charts, where it was up to 20 off. The table grew by 0.4 MB to 6.4; the other bodies are the same to the byte.
- **Charts from 1800 to 1899 and from 2101 to 2200 have Chiron too**; before, it was left out and the chart said so.
- **The orbs of a birth chart depend on the bodies** (`domain/astrology/orbs.js`, the owner's choice): 8° for a conjunction with the Sun or Moon, 7° with Mercury, Venus or Mars, 6° with Jupiter or Saturn, 5° between outer planets, and so on for each aspect; the wider of two counts. Returns and composite charts follow; transits, synastry and progressions are as before. In 400 random charts the median went from 25 aspects to 20, all those left out were more than 3° from exact, the five tightest changed in 2 charts and the core themes sent to the AI in 76 (fewer T-squares).
- **Released with it: a visitor is told the free days that are set** (`4d574d4`). The offer under a visitor's report promised the first month while the setting is 7 days; it now reads `detailFreeDays`, and says nothing about free days at 0.
- Known limits: saved charts are not recalculated and keep the aspects they were cast with. The orbs are astrological custom, not a measurement. JPL's own uncertainty for Chiron is up to about 2 arcseconds (three sigma) at the start of the table, under 1 since 1900: it was first photographed in 1895. JPL improves its orbit now and then, so a rebuilt table can differ slightly.

## Batch 162 — Messages an admin writes (DONE, released to production 2026-12-29)
- **Admin > Messages writes to all customers**, by a super admin only: a title, a text and a page of the site it opens. It is shown under the bell; no email is sent. The page says how many it reaches and asks before sending.
- **Users > Message writes to one customer**, by anybody with the users permission. A banned or removed account is refused, because nobody would see it.
- **The list shows the latest 50**, who sent them and how many have read them. **Withdraw** takes a message from under every bell, read or not; one that went to everybody only by a super admin. Other admins with the users permission see the list.
- The same message sent again after a lost answer, or by a double click, arrives once (`request_id`). Sending and withdrawing are in the audit log; the words only if everybody got them.
- A message to one customer is deleted with the account, and is in the customer's export as any notice. The list is kept for 180 days (`retentionService`); the notices keep their own periods.
- Known limits: accounts opened or unbanned after the sending do not get it. There is no choice of a group (members, a country), no sending at a set time and no answering. An address in the text is not a link. Customers see it when a page opens or the tab comes back, like every notice.

## Release status (2026-12-29)
- Production (tarawing.com) runs main `79bbe71` (later releases that change only documents are not listed): Batches 95 to 162 and the free days a visitor is told (109, 112, 113, the admin overview and its alerts, trend, refund hint, renewal prompt and refund requests included), with the terms page stating prices, renewal, expiry and the refund rule (full refund within 7 days of payment if unused; none for change of mind after that or once used). The terms have not had a legal review. Checked after the release without signing in; the pages behind a sign-in were not tried there by hand. Backup encryption is not switched on.
- Not yet done before taking money: payment methods, SMTP and an AI provider in Admin; a real AI trial;
  one full paid order on production; Stripe tried in Test mode (a membership bought with a discount code included), then one small real payment and refund;
  `JWT_SECRET` and admin passwords were deliberately left until
  the site is opened to users.
- Batch H (Chinese interface and content) is not planned. Future ideas, not scheduled: gift readings,
  monthly subscription (needs a payment gateway).
