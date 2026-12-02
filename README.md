# Scraypr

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
