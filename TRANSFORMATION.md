# Scraypr — what shipped, in order

Living log for anyone (human or agent) picking this repo up. Newest first.

## Explore: videos + pictures (2026-12-04, `2e735b1`)

Explore is the browse-everything surface: **News / Videos / Pictures / Clubs / Countries**.

- `/api/news` — public RSS (BBC, Sky, ESPN, Guardian, BBC Africa), headline + image + link out.
- `/api/media` — public upload Atom feeds for nine football channels (Sky Sports Football,
  Sky Sports PL, talkSPORT, ESPN FC, Premier League, SuperSport, CAF, GOAL, The Overlap).
  Nothing is rehosted; every card links to the channel.
- `/api/media/oembed` — tells Explore whether a clip can be previewed in place.
- Videos pane: one clip previews muted as you scroll (IntersectionObserver picks the card
  that is most in view, so a 40-clip list costs one stream).
- Pictures pane: the news feeds, image-first, de-duplicated, lightbox → "Read on <publisher>".
- News pane: a "search the whole web" hand-off, so the feeds are a starting point, not a fence.

## Slip chain: analyse → verdicts → code → copy → SportyBet → Recheck (2026-12-04, `941ddb5`)

- **Analyze & predict my slip** runs the real server analysis (live SportyBet prices,
  margin removed) and returns the slip leg by leg.
- Each leg gets a verdict — **Strong / Fair / Risky / Drop** — from its de-vigged
  probability, one plain-English reason (price vs fair and which side of fair it sits on),
  the model's own insights, and **Drop this leg**.
- A **"What I'd do"** line reads the whole slip: which legs to cut, or that the multiple is
  sound but only an X% shot.
- **Get the booking code** goes straight from the prediction to the Code step.
- **Recheck** re-prices every leg, re-runs the model, mints a fresh code and shows what
  moved (odds and hit chance before → after, plus "the code you hold is out of date").
- Copy code and **Use code on SportyBet ↗** sit together; Scraypr never stakes anything.
- Everything is stated as a priced estimate, never a guarantee. 18+.

## Shell (option A) (2026-12-04, `6fe40a1`, `700c23b`)

Sidebar (Play / Talk / You) + quiet top bar with ⌘K search on desktop, 5-tab bottom bar on
mobile, full-width content (the phone mockup and the old screen-switcher header are gone).
Search only appears once signed in.

## Stage 1: disclosed analytics + admin board (`3bcae1c`)

`/api/track`, presence heartbeat, `/admin` board (who is on now, countries, cities, devices,
busiest screens, latest activity, IP, retention control), `/privacy` disclosure, and
`/api/admin/overview` for RielOS with `Authorization: Bearer $ADMIN_API_TOKEN`.

## Next

1. Chat commands — "predict 3 sure matches" in chat, same engine, short reply + Recheck.
2. Code settlement — entered / cut at min X / won / lost at FT, from the results feed.
3. Communities — create, join by competition, add by profile code, private chat by user
   code, co-watch toggle in the room.
4. Admin per-user timeline.

### Rules this repo keeps

- Analytics are **disclosed**. IP/region are visible to the operator, never hidden from users.
- No credentials in the repo. Admin access = `ADMIN_EMAILS` + session.
- No star/sparkle glyphs; the Scraypr logo is untouched.
- Predictions are estimates with the margin removed, never promises.
