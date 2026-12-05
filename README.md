# Sportykit

AI football analysis, slip codes and a points economy. Next.js 16 app + a thin
Android shell that serves the same app from `/download`.

**Live:** https://scraypr.vercel.app

---

## What is in here

```
src/app/            routes and API handlers
  api/premium/        plans, checkout, verify
  api/webhooks/       korapay + crypto settlement callbacks
  api/scraypr/        bootstrap payload (user, points, AI quota)
  download/           the single install link → 302 to the current APK
  premium/            plans screen + payment return page
src/components/     every screen (Explore, Fixtures, Slip, Chat, Account, Premium…)
src/lib/            domain logic: points, premium, social, session, booking slip
android/            the WebView shell — see android/README.md
scripts/            one-shot data builders
```

## Live fixtures

Every match in the app comes from a live feed — there is no hand-written fixture
data. One loop (`src/lib/use-fixtures.tsx`) keeps all screens current.

| Source | Gives us | Notes |
|---|---|---|
| ESPN public soccer JSON (`site.api.espn.com`) | schedule, kick-off times, live score + minute, goals/cards, results, form, stats, line-ups, head-to-head, league tables, crests | **Unofficial** — ESPN publishes no developer API. It rejects any `User-Agent` that calls itself a bot (hence the browser string in `src/lib/football/espn.ts`). Fine to start; for a commercial launch swap that one file for a licensed provider (football-data.org, API-Football…). Everything downstream speaks the neutral `Fixture` type. |
| SportyBet web API | real prices, the ids a booking code needs, in-play scores for matches ESPN lacks | Unofficial and **rate-limited** (it answers `bizCode 19411`). User traffic never reaches it: shared data cache + CDN cache + a 2-minute cool-down + last-good fallback (`src/lib/sportybet.ts`). |

```
GET /api/fixtures          full board, yesterday → +6 days            CDN 15 s
GET /api/fixtures/live     in play / just finished / kicking off      CDN  6 s  (~3 KB)
GET /api/fixtures/<id>     one match in depth (e<espnId> | sr:match:…)
GET /api/standings/<id>    league table (premier-league, npfl, …)
```

How it behaves: polls every 15 s while something is live (or about to be), every
3 min otherwise; pauses when the tab is hidden; backs off when the server is
unreachable and says so; opens instantly from the last board cached on the device;
detects goals / kick-offs / half-time / full-time and alerts for matches the user
follows (saved, on the slip, or predicted).

Joining the two feeds is done by team name **and** kick-off time
(`src/lib/football/match.ts`) — never by name alone. Matches only SportyBet lists
still appear. Simulated/virtual "matches" (SRL, e-football) are filtered out.

Adding a competition: it already appears if ESPN covers it. To feature it (priority
order, stable id) add it to `FEATURED` in `src/lib/football/leagues.ts`; to give it a
table add it to `src/lib/football/table-leagues.ts`.

Tests: `npm run test:football` (notice detection, live overlay, timezone day
buckets, tab selection, cross-feed team matching — no network or database needed).

## Telegram

The updates channel and (later) the community group are configured in
`src/lib/community.ts`. The channel is live. The group does not exist yet, so the app
shows "Community group · Soon" instead of a dead button. When you create it, set
`NEXT_PUBLIC_TELEGRAM_GROUP_URL` to its invite link and redeploy.

## Running it

```bash
cp .env.example .env.local     # fill in DATABASE_URL etc.
npm install
npm run dev                    # http://localhost:3000
```

Build and run the production server:

```bash
npm run build
npx next start -p 3100 -H 0.0.0.0
```

## Money

Three rails, one state machine, no single vendor:

| Rail | Provider | Env |
|---|---|---|
| Card · transfer · USSD · pay-with-bank | Korapay | `KORAPAY_SECRET_KEY` |
| Crypto (USDT-TRC20 default) | NOWPayments | `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET` |
| Points | internal ledger | none |

A plan only activates from a **signature-verified webhook** or a server-to-server
verify — never from a client claim. See `../scraypr/PAYMENTS.md` and
`../scraypr/MONEY-FLOW.md` for the full architecture and where the money lands.

## The Android app

`/download` is the only link users are given. It 302s to the current signed APK in
the R2 bucket, with the version read from `APK_VERSION`, so shipping a new build is
an env change and not a redeploy.

Build instructions, the signing fingerprint and the release checklist live in
[`android/README.md`](android/README.md).

## Conventions

- **Never trust the client** about money or identity. Session cookie is signed; a
  subscription is `active` only after a verified payment.
- **Never fake a charge.** If a rail has no keys the UI says so.
- **Points are loyalty, not money.** No cash value, no staking.
- Every screen must survive a 390×844 viewport with no horizontal scroll.
