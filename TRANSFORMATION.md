# Sportykit — what shipped, in order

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
- Copy code and **Use code on SportyBet ↗** sit together; Sportykit never stakes anything.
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
- No star/sparkle glyphs; the Sportykit logo is untouched.
- Predictions are estimates with the margin removed, never promises.

### Batch 3 — plain words, Board, standard chat, Kwov, real routes (2026-12-04)

- **"Leg" is gone from the product.** Everything a person reads says **pick** ("2 picks", "pick by pick", "weakest pick"). A pick = one game on the slip, one choice per game. Parsers still understand "legs" if someone types it.
- **Slip → Board.** The bottom tab and the sidebar call it **Board**. Inside, the picks, the Analyse button and the model's verdict are the *first* thing on the screen; the market list follows underneath instead of pushing the analysis to the bottom.
- **Chat is a standard messenger.** No pill strip across the top, no bottom tab bar inside chat, composer welded to the bottom edge, back key in the header returns to Sportykit, and the AI room is one header action.
- **Real URLs per screen.** `/​kwov`, `/​board`, `/​chat`, `/​fixtures`, `/​account` are real Next routes that open the app on that screen, so back and refresh keep the person inside Sportykit.
- **Kwov runs inside Sportykit.** The company browser from the kwovit repo (tabs, address bar, reader mode, history, start page) now replaces the Explore tab, retinted for the navy shell. Search/read/feed run on Sportykit's own API routes with a process-local cache — no second database. Explore (news, videos, pictures, clubs) stays reachable from Account.
- **Explore videos have sound.** Tap to play in-app with controls, plus a Mute / Sound-on button; the scroll preview stays quietly muted.
- **YouTube live links play in the app.** A YouTube URL pasted into the admin stream board is detected (`src/lib/youtube.ts`) and played through YouTube's own embed player with a mute toggle — their player, their rights, no proxying or restreaming.

### Batch 4 — the operator's picture, everywhere (2026-12-04)

- **One paste, every live match.** The admin stream form now asks *where* first: **Every live match** / **One league** / **One match**. Choosing "every live match" stores a catch-all link that any fixture without its own entry falls back to — so a single YouTube live URL lights up the whole board.
- **YouTube is a first-class source.** `streams.ts` detects YouTube and stores the link as `kind: "youtube"`; `StreamPlayer` plays it through YouTube's own embed player with a Mute / Sound-on toggle. No proxying, no restreaming, no DRM games.
- **Co-watch in chat.** New `/api/live-now` reports the live fixture plus whatever links apply to it, and `WatchTogether` puts that picture in the **community room** and in **direct messages** — collapsed to a one-line "Watch live in this room" bar until somebody opens it. Chat never depends on the video.
- **Chat opens as a messenger.** `/chat` now lands on the community rooms; the AI room is the header's "AI" button.
- **Bets helped (codes, not stakes).** Admin gets a funnel panel built from real events: codes generated (7/30 days), distinct people, repeat users (codes on 2+ separate days), codes opened on SportyBet, re-checks, and a 14-day bar of codes per day. The panel says plainly that a code is the end of what we can see.
- **Telegram channel** is now `https://t.me/scraypr` (`src/lib/community.ts`), used by every join card and prompt.

### Batch 5 — Sportykit does the reading (2026-12-04)

- **Fixtures is the landing page.** `/` now opens the board of fixtures; the AI picks screen moved to `/picks` (both are real routes, so back and refresh still work). "Home" from any screen — match details, chat, Kwov — returns to fixtures.
- **Predict for me.** The Board opens with one bar: *Sportykit researches the games that have not started and picks for you.* Pressing it starts a genuine research pass (`POST /api/predict-for-me`, streamed as NDJSON):
  1. **Board** — every fixture is read; only not-started, bookable, future matches survive.
  2. **Pricing** — all seven markets are de-vigged for each of them; the strongest market per match is kept, capped at two per competition.
  3. **Research** — for each shortlisted club Sportykit pulls last-six results, goals for/against, league position and the gap, head-to-head, the line-up (formation, starters, bench — that is where availability and rotation show) and the feed's written notes on injuries and squad news.
  4. **Selection** — a blend of market probability, form edge, table edge, head-to-head, squad depth and value scores each pick; only what clears the confidence floor is chosen, and the three strongest go on the board by themselves.
  The panel renders the events the server actually sent: stage by stage, with the real counts (`418 fixtures read · 60 not started and bookable`, `10 researched · 10 cleared the 55% floor`) over a pitch that is being scanned. Picks stream in with price, model chance, the reason and a line of the feed's own writing. It takes as long as it takes — roughly 15–20 seconds of real work — and every number is an estimate, never a promise.
- **Match details actions.** Two buttons at the top of every match: **Watch live in Sporty** (or *Where to watch* before kick-off) and **View in SportyBet**, which opens the fixture on SportyBet's own site and is logged. **Add to slip** appears only while the match has not started — once the ball is moving the price is gone, so the button is gone.
- **Chat opens as an inbox, never a conversation.** Search on top with the exit key at its right; **Sportykit AI** pinned and fixed under it; then a row of communities running left→right from most recent to oldest; then the people you have chatted with, unread first; then the Telegram channel card. The old chip strip now only appears once you are inside a conversation.
- **Kwov has its own mark and its own entrance.** A hand-drawn SVG K cut across a meridian, and an entry sequence that plays on *every* entry: the box draws, the globe sweeps, the K lands, the word follows. Under two seconds, tap to skip.
- **Kwov really does keep you inside.** Result videos now open in an in-app stage (YouTube's own embed player, their rights, no proxying) instead of a new tab; pictures open in an in-app viewer with a line of context; the reader view stopped showing raw HTML in its contents list. The only thing Kwov refuses to do is send you somewhere else.
- **"Leg" is gone from the board too** — the last two strings ("add your first leg", "Review slip (3 live legs)") now say *pick*.
