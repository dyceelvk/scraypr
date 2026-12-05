"use client";

/**
 * Match details — live.
 *
 *   header    teams, live score + minute, goals and cards as they happen
 *   Analysis  the bookmaker-implied outlook (before kick-off), key insights, your pick
 *   Stats     events · team stats · head-to-head · form · league position · line-ups
 *   Odds      the real prices, and the booking slip
 *
 * Every figure comes from the live feed. When the feed has nothing for a block, the
 * block is not drawn — it is never filled with a plausible-looking estimate.
 */

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  Plus,
  Lightbulb,
  Loader2,
  ShieldAlert,
  Tv,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import type { Fixture, FixtureDetail, FixtureEvent, FormGame } from "@/lib/football/types";
import {
  agoText,
  dayLabel,
  hasStarted,
  isLive,
  kickoffTime,
  longDayLabel,
  plainDate,
  plainDayMonth,
} from "@/lib/football/client";
import { useFixtures } from "@/lib/use-fixtures";
import { track } from "@/lib/use-tracking";
import { StatusChip } from "./StatusChip";
import { BallIcon } from "./BallIcon";
import { TeamLogo } from "./TeamLogo";
import { StreamPlayer } from "./StreamPlayer";
import { SelectionMarketId, formatOdds, SELECTION_MARKETS } from "@/lib/booking-slip";
import { priceFor } from "@/lib/football/slip";
import { PICK_STAKE_POINTS } from "@/lib/predictions";

type Tab = "analysis" | "stats" | "odds";
type DetailResult = { status: "ready"; detail: FixtureDetail } | { status: "error"; message: string };

/* ------------------------------ Detail loading ------------------------------ */

/**
 * Loads /api/fixtures/<id> and keeps it fresh: every 20 s while the match is in
 * play, once when it is not. Results are keyed by id, so "loading" is simply
 * "nothing stored for this id yet".
 */
function useDetail(id: string, live: boolean): { result: DetailResult | undefined; retry: () => void } {
  const [results, setResults] = useState<Record<string, DetailResult>>({});
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      try {
        const res = await fetch(`/api/fixtures/${encodeURIComponent(id)}`, { cache: "no-store" });
        const data = (await res.json()) as FixtureDetail & { ok?: boolean; error?: string };
        if (!res.ok || data.ok === false) throw new Error(data.error || "Match details are unavailable right now.");
        if (!cancelled) setResults((r) => ({ ...r, [id]: { status: "ready", detail: data } }));
      } catch (error) {
        if (!cancelled) {
          setResults((r) =>
            r[id]?.status === "ready"
              ? r // keep showing what we have
              : { ...r, [id]: { status: "error", message: error instanceof Error ? error.message : "Match details are unavailable right now." } }
          );
        }
      }
      if (!cancelled && live && document.visibilityState === "visible") timer = setTimeout(run, 20_000);
      else if (!cancelled && live) {
        const onVisible = () => {
          document.removeEventListener("visibilitychange", onVisible);
          if (!cancelled) void run();
        };
        document.addEventListener("visibilitychange", onVisible);
      }
    };
    void run();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [id, live, nonce]);

  return {
    result: results[id],
    retry: () => {
      setResults((r) => {
        const next = { ...r };
        delete next[id];
        return next;
      });
      setNonce((n) => n + 1);
    },
  };
}

/* ---------------------------------- Pieces ---------------------------------- */

const FORM_STYLE: Record<string, string> = {
  W: "bg-emerald-500/25 text-emerald-300 border border-emerald-400/40",
  D: "bg-amber-500/25 text-amber-300 border border-amber-400/40",
  L: "bg-red-500/25 text-red-300 border border-red-400/40",
};

function FormDots({ results }: { results: string[] }) {
  return (
    <div className="flex items-center gap-1.5">
      {results.map((r, i) => (
        <span key={i} className={`flex h-6 w-6 items-center justify-center rounded-lg text-[11px] font-extrabold ${FORM_STYLE[r] ?? ""}`}>
          {r}
        </span>
      ))}
    </div>
  );
}

function EventLine({ e, f }: { e: FixtureEvent; f: Fixture }) {
  const team = e.side === "home" ? f.home.short : f.away.short;
  const label =
    e.kind === "yellow" ? "Yellow card" : e.kind === "red" ? "Red card" : e.kind === "own-goal" ? "Own goal" : e.kind === "penalty" ? "Penalty" : "Goal";
  return (
    <li className={`flex items-center gap-2.5 text-[12.5px] ${e.side === "home" ? "" : "flex-row-reverse text-right"}`}>
      <span className="w-12 shrink-0 text-[11.5px] font-semibold tabular-nums text-slate-400">{e.minute}</span>
      {e.kind === "yellow" ? (
        <span className="h-3.5 w-2.5 shrink-0 rounded-[2px] bg-yellow-400" aria-hidden />
      ) : e.kind === "red" ? (
        <span className="h-3.5 w-2.5 shrink-0 rounded-[2px] bg-red-500" aria-hidden />
      ) : (
        <BallIcon className="h-4 w-4 shrink-0 text-emerald-300" />
      )}
      <span className="min-w-0 truncate text-slate-100">
        <span className="font-semibold">{e.player || team}</span>
        <span className="ml-1.5 text-slate-400">{label}</span>
      </span>
    </li>
  );
}

function FormGameRow({ g }: { g: FormGame }) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-xl bg-[var(--sf-panel)]/80 px-3 py-2 text-[12px]">
      <span className="w-[56px] shrink-0 text-slate-400 tabular-nums">{plainDayMonth(g.date)}</span>
      <span className="min-w-0 flex-1 truncate text-slate-200">
        {g.atHome ? "vs" : "@"} {g.opponent}
      </span>
      <span className="font-bold tabular-nums text-white">{g.score}</span>
      <span className={`flex h-5 w-5 items-center justify-center rounded-md text-[10.5px] font-extrabold ${FORM_STYLE[g.result]}`}>{g.result}</span>
    </li>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`scraypr-glass-card rounded-3xl p-5 ${className}`}>{children}</div>;
}

function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="space-y-2.5" aria-busy="true">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="h-4 animate-pulse rounded bg-white/[0.07]" style={{ width: `${92 - i * 14}%` }} />
      ))}
    </div>
  );
}

/* ----------------------------------- View ----------------------------------- */

export function MatchAnalysisView({
  fixture: initial,
  initialTab = "analysis",
  isSaved,
  onToggleSave,
  onSubmitPrediction,
  onBackHome,
  slipMarket = null,
  onToggleSlipMarket,
  slipLegCount = 0,
  onOpenSlip,
  showToast,
}: {
  fixture: Fixture;
  initialTab?: Tab;
  isSaved: boolean;
  onToggleSave: (matchId: string) => void;
  onSubmitPrediction: (payload: {
    matchId: string;
    matchTitle: string;
    leagueName: string;
    kickoff: string;
    pickedOutcome: string;
    pickedLabel: string;
    predictedScore: string;
    confidence: number;
  }) => Promise<void>;
  onBackHome: () => void;
  /** Market currently selected for this match on the booking slip, if any. */
  slipMarket?: SelectionMarketId | null;
  onToggleSlipMarket?: (market: SelectionMarketId) => void;
  slipLegCount?: number;
  onOpenSlip?: () => void;
  showToast?: (message: string) => void;
}) {
  // The shared live loop keeps the score and minute current; the detail adds the depth.
  const { byId, lastUpdated } = useFixtures();
  const live = byId(initial.id) ?? initial;
  const inPlay = isLive(live);
  const { result, retry } = useDetail(initial.id, inPlay);
  const detail = result?.status === "ready" ? result.detail : null;
  const f: Fixture = useMemo(
    () => ({
      ...(detail?.fixture ?? live),
      ...live,
      // the detail response can carry fresher events; the shared loop carries fresher scores
      events: live.events.length >= (detail?.fixture.events.length ?? 0) ? live.events : detail!.fixture.events,
      prices: live.prices ?? detail?.fixture.prices ?? null,
      forecast: live.forecast ?? detail?.fixture.forecast ?? null,
      sportyId: live.sportyId ?? detail?.fixture.sportyId ?? null,
      bookable: live.bookable || (detail?.fixture.bookable ?? false),
    }),
    [live, detail]
  );

  const [activeTab, setActiveTab] = useState<Tab>(initialTab);
  const [selectedOutcome, setSelectedOutcome] = useState<"HOME_WIN" | "DRAW" | "AWAY_WIN">("HOME_WIN");
  const [predictedScore, setPredictedScore] = useState(f.forecast?.scoreline ?? "1-0");
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState(false);
  const [lineupSide, setLineupSide] = useState<"home" | "away">("home");
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const started = hasStarted(f);
  const scheduled = f.status === "scheduled";
  const fc = f.forecast;

  /** SportyBet's own page for this fixture — the same link the watch sheet uses. */
  const sportyEventUrl = `https://www.sportybet.com/ng/sport/football/sr:sport:1/${f.sportyId ?? f.id}`;

  /* ------------------------------ Watch live ------------------------------ */
  // No legal free restream of football exists, so this does the honest thing:
  // confirm whether the match is actually live, then point the user at the
  // official broadcaster. Nothing is embedded, proxied or scraped.
  const [watch, setWatch] = useState<{
    open: boolean;
    loading: boolean;
    message?: string;
    match?: { homeTeam: string; awayTeam: string; kickoffLabel: string; live: boolean };
    official?: { label: string; url: string }[];
    streams?: { id: number; label: string; url: string; kind: string; primary: boolean }[];
    playable?: boolean;
    note?: string;
    playing?: string | null;
    sportybet?: { eventPageUrl: string; hasLiveFeed: boolean; label: string } | null;
  }>({ open: false, loading: false });

  const playableList: { key: string; label: string; url: string; kind: string }[] = (
    (watch.streams ?? []) as { id: number; label: string; url: string; kind: string; primary: boolean }[]
  )
    .map((st) => ({ key: `s${st.id}`, label: st.label, url: st.url, kind: st.kind }))
    .concat(
      (watch.official ?? []).map((o, i) => ({
        key: `o${i}`,
        label: o.label.split("—")[0].trim(),
        url: o.url,
        kind: "page",
      }))
    );

  async function openWatch() {
    setWatch({ open: true, loading: true });
    try {
      const qs = new URLSearchParams({ eventId: f.sportyId ?? f.id });
      qs.set("home", f.home.name);
      qs.set("away", f.away.name);
      qs.set("league", f.league.name);
      const res = await fetch(`/api/live-watch?${qs.toString()}`, { cache: "no-store" });
      const data = await res.json();
      setWatch({
        open: true,
        loading: false,
        message: data.message,
        match: data.match,
        official: data.official,
        streams: data.streams,
        playable: data.playable,
        note: data.note,
        sportybet: data.sportybet ?? null,
        playing: (data.streams?.[0]?.url as string | undefined) ?? (data.official?.[0]?.url as string | undefined) ?? null,
      });
    } catch {
      setWatch({ open: true, loading: false, message: "Couldn't check the live status just now." });
    }
  }

  /* ------------------------------- Lock-in pick ------------------------------ */
  async function handleSavePick() {
    if (!/^\d{1,2}\s*-\s*\d{1,2}$/.test(predictedScore.trim())) {
      setScoreError("Enter a score like 2-1.");
      return;
    }
    setScoreError(null);
    setSubmitting(true);
    const label = {
      HOME_WIN: `${f.home.short} to win`,
      DRAW: "Draw",
      AWAY_WIN: `${f.away.short} to win`,
    }[selectedOutcome];
    await onSubmitPrediction({
      matchId: f.id,
      matchTitle: `${f.home.short} vs. ${f.away.short}`,
      leagueName: f.league.name,
      kickoff: `${dayLabel(f.kickoff)} ${kickoffTime(f.kickoff)}`,
      pickedOutcome: selectedOutcome,
      pickedLabel: label,
      predictedScore: predictedScore.trim().replace(/\s+/g, ""),
      confidence: fc?.confidence ?? 0,
    });
    setSubmitting(false);
    setSubmittedNotice(true);
    setTimeout(() => setSubmittedNotice(false), 3500);
  }

  // Donut geometry
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const homeArc = fc ? (fc.home / 100) * circumference : 0;
  const drawArc = fc ? (fc.draw / 100) * circumference : 0;
  const awayArc = fc ? (fc.away / 100) * circumference : 0;
  const lead = fc
    ? fc.home >= fc.draw && fc.home >= fc.away
      ? { pct: fc.home, label: `${f.home.abbr} win` }
      : fc.away >= fc.draw
      ? { pct: fc.away, label: `${f.away.abbr} win` }
      : { pct: fc.draw, label: "Draw" }
    : null;

  const addable = SELECTION_MARKETS.map((def) => ({ def, odds: priceFor(f, def.id) })).filter(
    (o): o is { def: (typeof SELECTION_MARKETS)[number]; odds: number } => o.odds !== null
  );

  const noDetailYet =
    detail && !detail.stats.length && !detail.h2h.meetings.length && !detail.form.home.length &&
    !detail.form.away.length && !detail.table.home && !detail.lineups.home && !f.events.length;

  return (
    <div className="flex flex-col pb-24 px-4 pt-4 space-y-4">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackHome}
          className="flex h-11 w-11 items-center justify-center rounded-xl scraypr-glass-pill text-slate-200 hover:text-white cursor-pointer"
          aria-label="Back to fixtures"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-extrabold tracking-tight text-white">Match Details</h1>
        <button
          type="button"
          onClick={() => onToggleSave(f.id)}
          aria-pressed={isSaved}
          className={`flex h-11 w-11 items-center justify-center rounded-xl scraypr-glass-pill transition-colors cursor-pointer ${
            isSaved ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-300" : "text-slate-300 hover:text-white"
          }`}
          aria-label={isSaved ? "Remove from saved matches" : "Save match"}
          title={isSaved ? "Saved in My Account" : "Save Match"}
        >
          <Bookmark className="h-4 w-4" fill={isSaved ? "currentColor" : "none"} />
        </button>
      </div>

      {/* Match header: live scoreboard */}
      <div className="scraypr-glass-card relative overflow-hidden rounded-3xl p-5">
        <div className="pointer-events-none absolute -top-12 left-1/2 h-28 w-56 -translate-x-1/2 bg-blue-500/20 blur-2xl" />
        <div className="mb-3 flex items-center justify-center gap-2 text-center">
          <span className="inline-block rounded-full border border-cyan-400/20 bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
            {f.league.name}
          </span>
          {!scheduled && <StatusChip fixture={f} size="md" />}
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex w-[30%] flex-col items-center text-center">
            <TeamLogo team={f.home} size={56} />
            <span className="mt-2 text-xs font-bold leading-tight text-white">{f.home.name}</span>
          </div>
          <div className="flex flex-1 flex-col items-center text-center">
            {started ? (
              <>
                <p className="text-[34px] font-extrabold leading-none tabular-nums text-white">
                  {f.home.score ?? 0}
                  <span className="mx-1.5 text-slate-500">-</span>
                  {f.away.score ?? 0}
                </p>
                {f.shootout && (
                  <p className="mt-1 text-[12px] font-semibold text-cyan-300">
                    Penalties {f.shootout.home}-{f.shootout.away}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-[28px] font-extrabold leading-none tabular-nums text-white">{kickoffTime(f.kickoff)}</p>
                <p className="mt-1.5 text-[12px] font-semibold text-cyan-300">{longDayLabel(f.kickoff)}</p>
              </>
            )}
            <p className="mt-2 max-w-[150px] text-[11px] font-medium text-slate-400">
              {detail?.venue.name ?? f.venue ?? "Venue TBC"}
              {detail?.venue.city ? `, ${detail.venue.city}` : ""}
            </p>
          </div>
          <div className="flex w-[30%] flex-col items-center text-center">
            <TeamLogo team={f.away} size={56} />
            <span className="mt-2 text-xs font-bold leading-tight text-white">{f.away.name}</span>
          </div>
        </div>
        {f.events.length > 0 && (
          <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-3" aria-label="Goals and cards">
            {f.events.filter((e) => e.kind !== "yellow").map((e, i) => (
              <EventLine key={`${e.minute}-${e.player}-${i}`} e={e} f={f} />
            ))}
          </ul>
        )}
        {inPlay && (
          <p className="mt-3 text-center text-[10.5px] text-slate-500">
            Updates automatically · last update {agoText(lastUpdated, now)}
          </p>
        )}
      </div>

      {/* Direct actions: the match on SportyBet, and one-tap add to the slip.
          A finished or live match has no "add to slip" — the price is gone. */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={openWatch}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/40 bg-gradient-to-r from-rose-600/85 via-red-600/85 to-orange-500/85 py-2.5 text-[11.5px] font-extrabold tracking-wide text-white shadow-[0_0_16px_rgba(244,63,94,0.3)] cursor-pointer"
        >
          <Tv className="h-3.5 w-3.5" />
          {started ? "Watch live in Sporty" : "Where to watch"}
        </button>
        <a
          href={sportyEventUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("sportybet_event_opened", f.sportyId ?? f.id)}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[var(--sf-panel)] py-2.5 text-[11.5px] font-bold text-slate-200 cursor-pointer hover:border-cyan-300/40"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          View in SportyBet
        </a>
      </div>

      {!started && (
        <button
          type="button"
          onClick={() => {
            const best = addable[0];
            if (!best) {
              showToast?.("No price on this match yet — check back closer to kick-off.");
              return;
            }
            onToggleSlipMarket?.(best.def.id);
            showToast?.(
              slipMarket === best.def.id
                ? "Removed from your slip"
                : `${best.def.label} @ ${best.odds.toFixed(2)} added to your slip`
            );
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/12 py-2.5 text-[11.5px] font-extrabold text-cyan-200 cursor-pointer hover:bg-cyan-500/20"
        >
          <Plus className="h-3.5 w-3.5" />
          {slipMarket ? "In your slip — tap to remove" : `Add to slip${addable[0] ? ` · ${addable[0].def.label} @ ${addable[0].odds.toFixed(2)}` : ""}`}
        </button>
      )}

      {watch.open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-md space-y-3 rounded-3xl border border-rose-400/30 bg-[var(--sf-panel)] p-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Tv className="h-4 w-4 text-rose-400" />
                <h3 className="text-sm font-extrabold text-white">Watch Now</h3>
              </div>
              <button
                type="button"
                onClick={() => setWatch((w) => ({ ...w, open: false }))}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-slate-300 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {watch.loading && (
              <div className="flex items-center justify-center gap-2 py-4 text-[11px] text-cyan-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking live status…
              </div>
            )}

            {!watch.loading && watch.sportybet && (
              <div
                className={`rounded-2xl border p-3 ${
                  watch.sportybet.hasLiveFeed
                    ? "border-emerald-400/35 bg-emerald-500/10"
                    : "border-white/10 bg-[var(--sf-shell)]"
                }`}
              >
                <div className="flex items-start gap-2">
                  <Tv
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      watch.sportybet.hasLiveFeed ? "text-emerald-300" : "text-slate-400"
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-white">{watch.sportybet.label}</p>
                    <p className="mt-0.5 text-[9.5px] leading-snug text-slate-400">
                      The feed opens inside SportyBet with your own account — Sportykit hands you
                      over rather than restreaming it.
                    </p>
                  </div>
                </div>
                <a
                  href={watch.sportybet.eventPageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 py-2 text-[10.5px] font-bold text-emerald-200"
                >
                  Open on SportyBet
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            {!watch.loading && playableList.length > 0 && (
              <div className="space-y-2">
                <StreamPlayer
                  sources={playableList}
                  activeUrl={watch.playing ?? playableList[0]?.url ?? null}
                  onPick={(u) => setWatch((w) => ({ ...w, playing: u }))}
                  className="overflow-hidden rounded-2xl border border-cyan-400/30"
                />
                <div className="flex flex-wrap gap-1.5">
                  {playableList.map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setWatch((w) => ({ ...w, playing: st.url }))}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                        watch.playing === st.url ? "bg-cyan-400 text-[var(--sf-shell)]" : "border border-white/10 bg-[var(--sf-raise)] text-slate-300"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!watch.loading && watch.match && (
              <div className="rounded-2xl border border-white/10 bg-[var(--sf-shell)] px-3 py-2">
                <p className="text-[12px] font-bold text-white">
                  {watch.match.homeTeam} vs {watch.match.awayTeam}
                </p>
                <p className="text-[10px] text-slate-400">{watch.match.live ? "LIVE now" : `Kick-off ${watch.match.kickoffLabel}`}</p>
              </div>
            )}

            {!watch.loading && watch.message && <p className="text-[10.5px] text-amber-300">{watch.message}</p>}

            {!watch.loading && !!watch.official?.length && (
              <div className="space-y-1.5">
                {!!watch.streams?.length && (
                  <p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Official broadcasters</p>
                )}
                {watch.official.map((o) => (
                  <a
                    key={o.url}
                    href={o.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--sf-line)] bg-[var(--sf-field)] px-3 py-2.5 text-[11px] font-medium text-[var(--sf-body)]"
                  >
                    <span className="leading-snug">{o.label}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ))}
              </div>
            )}

            {!watch.loading && watch.note && <p className="text-[9px] leading-snug text-slate-500">{watch.note}</p>}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div role="tablist" aria-label="Match sections" className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--sf-line)] bg-[var(--sf-field)] p-1">
        {(["analysis", "stats", "odds"] as const).map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab)}
              className={`h-9 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                isActive
                  ? "bg-[var(--sf-raise)] text-[var(--sf-ink)] ring-1 ring-inset ring-[var(--sf-line2)]"
                  : "text-[var(--sf-muted)] hover:text-[var(--sf-ink)]"
              }`}
            >
              {tab === "analysis" ? "Analysis" : tab === "stats" ? "Stats" : "Odds"}
            </button>
          );
        })}
      </div>

      {/* A single, honest error for the detail feed — the rest of the screen still works. */}
      {result?.status === "error" && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-300/30 bg-amber-400/10 px-4 py-3 text-[12px] text-amber-100">
          <span>{result.message}</span>
          <button type="button" onClick={retry} className="h-9 shrink-0 rounded-lg border border-amber-300/40 px-3 text-[11.5px] font-bold cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* ANALYSIS */}
      {activeTab === "analysis" && (
        <div className="space-y-4">
          {fc ? (
            <Card>
              <h2 className="mb-1 text-sm font-bold text-white">{started ? "Pre-match outlook" : "Prediction Summary"}</h2>
              <p className="mb-4 text-[11px] text-slate-400">From the bookmaker&apos;s own prices, with its margin removed.</p>
              <div className="flex items-center justify-between gap-4">
                <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                  <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100" role="img" aria-label={`${f.home.short} ${fc.home}%, draw ${fc.draw}%, ${f.away.short} ${fc.away}%`}>
                    <circle cx="50" cy="50" r={radius} stroke="var(--sf-raise)" strokeWidth="10" fill="transparent" />
                    <circle cx="50" cy="50" r={radius} stroke="var(--sf-accent)" strokeWidth="10" strokeDasharray={`${homeArc} ${circumference}`} strokeDashoffset={0} fill="transparent" />
                    <circle cx="50" cy="50" r={radius} stroke="var(--sf-line2)" strokeWidth="10" strokeDasharray={`${drawArc} ${circumference}`} strokeDashoffset={-homeArc} fill="transparent" />
                    <circle cx="50" cy="50" r={radius} stroke="var(--sf-muted)" strokeWidth="10" strokeDasharray={`${awayArc} ${circumference}`} strokeDashoffset={-(homeArc + drawArc)} fill="transparent" />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-xl font-extrabold leading-none text-white">{lead?.pct}%</span>
                    <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--sf-quiet)]">{lead?.label}</span>
                  </div>
                </div>
                <div className="flex-1 space-y-2.5">
                  {(
                    [
                      ["bg-[var(--sf-accent)]", `${f.home.short} win`, fc.home],
                      ["bg-[var(--sf-line2)]", "Draw", fc.draw],
                      ["bg-[var(--sf-muted)]", `${f.away.short} win`, fc.away],
                    ] as const
                  ).map(([dot, label, pct]) => (
                    <div key={label} className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2 font-medium text-slate-200">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />
                        <span className="truncate">{label}</span>
                      </span>
                      <span className="font-bold text-white">{pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-[var(--sf-line)] bg-[var(--sf-field)] p-2.5">
                  <div className="text-[15px] font-semibold text-[var(--sf-ink)] tabular-nums">{fc.scoreline ?? "–"}</div>
                  <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--sf-quiet)]">Likely score</div>
                </div>
                <div className="rounded-2xl border border-cyan-400/20 bg-[var(--sf-panel)] p-2.5">
                  <div className="text-base font-extrabold text-cyan-300">{fc.over25 !== null ? `${fc.over25}%` : "–"}</div>
                  <div className="text-[10px] text-slate-400">Over 2.5</div>
                </div>
                <div className="rounded-2xl border border-purple-400/20 bg-[var(--sf-panel)] p-2.5">
                  <div className="text-base font-extrabold text-purple-300">{fc.bttsYes !== null ? `${fc.bttsYes}%` : "–"}</div>
                  <div className="text-[10px] text-slate-400">Both score</div>
                </div>
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-slate-300">
                <strong className="text-cyan-300">Read: </strong>
                {fc.verdict} Markets agree with each other {fc.confidence}%.
              </p>
            </Card>
          ) : scheduled ? (
            <Card>
              <h2 className="mb-1 text-sm font-bold text-white">Prediction Summary</h2>
              <p className="text-[12px] leading-relaxed text-slate-300">
                The bookmaker hasn&apos;t opened prices for this match yet, so there is no probability to show. They usually
                appear a day or two before kick-off — this screen fills in by itself.
              </p>
            </Card>
          ) : null}

          {!scheduled && (
            <Card>
              <h2 className="mb-2 text-sm font-bold text-white">
                {f.status === "finished" ? "Full-time" : f.status === "live" || f.status === "halftime" ? "Live now" : "Status"}
              </h2>
              <p className="text-[13px] text-slate-200">
                {f.status === "postponed" || f.status === "cancelled" || f.status === "suspended" ? (
                  <>This match is <strong>{f.clock.toLowerCase()}</strong>.</>
                ) : (
                  <>
                    <strong>{f.home.name}</strong> {f.home.score ?? 0} – {f.away.score ?? 0} <strong>{f.away.name}</strong>
                    {f.clock ? ` (${f.clock})` : ""}
                    {f.shootout ? `, ${f.home.short} ${f.shootout.home}-${f.shootout.away} ${f.away.short} on penalties` : ""}.
                  </>
                )}
              </p>
            </Card>
          )}

          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Lightbulb className="h-4 w-4 text-cyan-400" />
                Key Insights
              </h2>
              {fc && scheduled && (
                <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
                  Markets agree {fc.confidence}%
                </span>
              )}
            </div>
            {!result ? (
              <Skeleton lines={4} />
            ) : detail && detail.insights.length > 0 ? (
              <ul className="space-y-2.5">
                {detail.insights.map((insight, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-200">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
                    <span>{insight}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs leading-relaxed text-slate-400">
                Form, league position and head-to-head appear here as soon as the data provider publishes them for this match.
              </p>
            )}
          </Card>

          {/* Lock-in pick: only before kick-off */}
          <Card className="border border-purple-400/30">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Lock In Your Match Pick</h3>
              <span className="text-[11px] font-medium text-purple-300">Saves to My Predictions</span>
            </div>
            {scheduled ? (
              <>
                <div className="mb-3 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "HOME_WIN", label: f.home.short, prob: fc ? `${fc.home}%` : "1" },
                      { id: "DRAW", label: "Draw", prob: fc ? `${fc.draw}%` : "X" },
                      { id: "AWAY_WIN", label: f.away.short, prob: fc ? `${fc.away}%` : "2" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedOutcome(opt.id)}
                      aria-pressed={selectedOutcome === opt.id}
                      className={`min-h-[56px] rounded-xl border px-2 py-2.5 text-center transition-all cursor-pointer ${
                        selectedOutcome === opt.id
                          ? "border-cyan-400 bg-cyan-500/20 text-white shadow-[0_0_12px_rgba(34,211,238,0.25)]"
                          : "border-white/10 bg-[var(--sf-panel)] text-slate-300 hover:text-white"
                      }`}
                    >
                      <div className="text-sm font-extrabold">{opt.prob}</div>
                      <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-cyan-200">{opt.label}</div>
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2.5">
                  <label className="scraypr-input flex h-11 items-center gap-2 rounded-xl px-3 text-xs">
                    <span className="text-slate-400">Score:</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      aria-label="Predicted score"
                      value={predictedScore}
                      onChange={(e) => setPredictedScore(e.target.value)}
                      className="w-14 bg-transparent text-center font-bold text-white focus:outline-none"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSavePick}
                    className="scraypr-btn-gradient h-11 flex-1 rounded-xl px-4 text-xs font-bold text-white cursor-pointer"
                  >
                    {submitting ? "Saving Pick..." : "Save to My Predictions"}
                  </button>
                </div>
                <p className="mt-2 text-[11px] leading-snug text-slate-400">
                  Saving a pick uses <strong className="text-slate-200">{PICK_STAKE_POINTS} points</strong> from your balance.
                </p>
                {scoreError && <p className="mt-2 text-[11.5px] text-red-300">{scoreError}</p>}
                {submittedNotice && (
                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/15 p-2.5 text-xs text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span>Prediction saved! View it anytime in Account → My Predictions.</span>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-400">Picks close at kick-off.</p>
            )}
          </Card>
        </div>
      )}

      {/* STATS */}
      {activeTab === "stats" && (
        <div className="space-y-4">
          {!result && (
            <Card>
              <Skeleton lines={5} />
            </Card>
          )}

          {f.events.length > 0 && (
            <Card>
              <h2 className="mb-3 text-sm font-bold text-white">Match events</h2>
              <ul className="space-y-2">
                {f.events.map((e, i) => (
                  <EventLine key={`${e.minute}-${e.player}-${i}`} e={e} f={f} />
                ))}
              </ul>
            </Card>
          )}

          {detail && detail.stats.length > 0 && (
            <Card className="space-y-3.5">
              <h2 className="text-sm font-bold text-white">Team statistics</h2>
              {detail.stats.map((s) => {
                const total = s.home + s.away;
                const pct = total > 0 ? (s.home / total) * 100 : 50;
                const fmt = (v: number) => `${Number.isInteger(v) ? v : v.toFixed(1)}${s.unit}`;
                return (
                  <div key={s.key} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-bold text-cyan-300">{fmt(s.home)}</span>
                      <span className="font-medium text-slate-300">{s.label}</span>
                      <span className="font-bold text-purple-300">{fmt(s.away)}</span>
                    </div>
                    <div className="flex h-2 overflow-hidden rounded-full bg-purple-500/30">
                      <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </Card>
          )}

          {detail && detail.h2h.meetings.length > 0 && (
            <Card>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
                <BarChart3 className="h-4 w-4 text-cyan-400" />
                Head-to-Head (last {detail.h2h.meetings.length})
              </h2>
              <div className="mb-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl border border-cyan-400/20 bg-cyan-500/10 p-3">
                  <div className="text-xl font-extrabold text-cyan-300">{detail.h2h.homeWins}</div>
                  <div className="text-[11px] font-medium text-slate-300">{f.home.short}</div>
                </div>
                <div className="rounded-2xl border border-indigo-400/20 bg-indigo-500/10 p-3">
                  <div className="text-xl font-extrabold text-indigo-300">{detail.h2h.draws}</div>
                  <div className="text-[11px] font-medium text-slate-300">Draws</div>
                </div>
                <div className="rounded-2xl border border-purple-400/20 bg-purple-500/10 p-3">
                  <div className="text-xl font-extrabold text-purple-300">{detail.h2h.awayWins}</div>
                  <div className="text-[11px] font-medium text-slate-300">{f.away.short}</div>
                </div>
              </div>
              <ul className="space-y-2">
                {detail.h2h.meetings.map((m, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--sf-panel)]/80 px-3 py-2 text-xs">
                    <span className="w-[84px] shrink-0 text-slate-400 tabular-nums">{plainDate(m.date)}</span>
                    <span className="min-w-0 flex-1 truncate text-center text-slate-200">
                      {m.home} <span className="font-bold text-white">{m.score}</span> {m.away}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {detail && (detail.form.home.length > 0 || detail.form.away.length > 0) && (
            <Card className="space-y-4">
              <h2 className="text-sm font-bold text-white">Recent form (last 5)</h2>
              {(
                [
                  [f.home, detail.form.home],
                  [f.away, detail.form.away],
                ] as const
              ).map(([team, games]) =>
                games.length ? (
                  <div key={team.name} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-100">
                        <TeamLogo team={team} size={20} />
                        <span className="truncate">{team.short}</span>
                      </span>
                      <FormDots results={games.map((g) => g.result)} />
                    </div>
                    <ul className="space-y-1.5">
                      {games.map((g, i) => (
                        <FormGameRow key={i} g={g} />
                      ))}
                    </ul>
                  </div>
                ) : null
              )}
            </Card>
          )}

          {detail && (detail.table.home || detail.table.away) && (
            <Card>
              <h2 className="mb-3 text-sm font-bold text-white">League position</h2>
              <div className="overflow-hidden rounded-2xl border border-white/10">
                <table className="w-full table-fixed text-xs">
                  <thead className="bg-white/[0.04] text-[10.5px] uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="py-2 pl-3 text-left">Team</th>
                      <th className="w-8 text-center">#</th>
                      <th className="w-8 text-center">P</th>
                      <th className="w-8 text-center">W</th>
                      <th className="w-8 text-center">D</th>
                      <th className="w-8 text-center">L</th>
                      <th className="w-9 text-center">GD</th>
                      <th className="w-10 pr-2 text-center">Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        [f.home, detail.table.home],
                        [f.away, detail.table.away],
                      ] as const
                    ).map(([team, row]) =>
                      row ? (
                        <tr key={team.name} className="border-t border-white/[0.06] text-slate-200">
                          <td className="truncate py-2 pl-3 font-semibold text-white">{team.short}</td>
                          <td className="text-center font-bold tabular-nums">{row.position}</td>
                          <td className="text-center tabular-nums">{row.played}</td>
                          <td className="text-center tabular-nums">{row.won}</td>
                          <td className="text-center tabular-nums">{row.drawn}</td>
                          <td className="text-center tabular-nums">{row.lost}</td>
                          <td className="text-center tabular-nums">{row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}</td>
                          <td className="pr-2 text-center font-extrabold tabular-nums text-white">{row.points}</td>
                        </tr>
                      ) : null
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {detail && (detail.lineups.home || detail.lineups.away) && (
            <Card>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
                <Users className="h-4 w-4 text-cyan-400" />
                Line-ups
              </h2>
              <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--sf-panel)] p-1">
                {(["home", "away"] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={lineupSide === side}
                    onClick={() => setLineupSide(side)}
                    className={`h-10 rounded-lg text-xs font-bold cursor-pointer ${
                      lineupSide === side ? "bg-cyan-500/25 text-white" : "text-slate-400"
                    }`}
                  >
                    {f[side].short}
                    {detail.lineups[side]?.formation ? ` · ${detail.lineups[side]?.formation}` : ""}
                  </button>
                ))}
              </div>
              {(() => {
                const lu = detail.lineups[lineupSide];
                if (!lu) return <p className="text-xs text-slate-400">Line-up not announced yet.</p>;
                return (
                  <div className="space-y-3">
                    <ul className="grid grid-cols-1 gap-1.5">
                      {lu.starters.map((p, i) => (
                        <li key={`${p.name}-${i}`} className="flex items-center gap-2.5 rounded-xl bg-[var(--sf-panel)]/80 px-3 py-1.5 text-xs">
                          <span className="w-6 text-right font-bold tabular-nums text-cyan-300">{p.number ?? ""}</span>
                          <span className="min-w-0 flex-1 truncate font-semibold text-white">{p.name}</span>
                          <span className="text-[10.5px] text-slate-400">{p.position ?? ""}</span>
                        </li>
                      ))}
                    </ul>
                    {lu.subs.length > 0 && (
                      <p className="text-[11px] leading-relaxed text-slate-400">
                        <span className="font-bold text-slate-300">Substitutes: </span>
                        {lu.subs.map((p) => p.name).join(", ")}
                      </p>
                    )}
                  </div>
                );
              })()}
            </Card>
          )}

          {noDetailYet && (
            <Card>
              <p className="text-xs leading-relaxed text-slate-300">
                Detailed statistics, form and line-ups appear here as the data provider publishes them — usually closer to
                kick-off. This screen refreshes by itself.
              </p>
            </Card>
          )}
        </div>
      )}

      {/* ODDS */}
      {activeTab === "odds" && (
        <div className="space-y-4">
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <TrendingUp className="h-4 w-4 text-cyan-400" />
                Match odds
              </h2>
              {f.prices && (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  SportyBet · live prices
                </span>
              )}
            </div>

            {f.prices ? (
              <>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      ["HOME (1)", f.prices.home, fc?.home, "text-cyan-300"],
                      ["DRAW (X)", f.prices.draw, fc?.draw, "text-indigo-300"],
                      ["AWAY (2)", f.prices.away, fc?.away, "text-purple-300"],
                    ] as const
                  ).map(([label, odds, pct, tint]) => {
                    // The favourite (shortest price) is the highlighted tile.
                    const shortest = Math.min(...[f.prices!.home, f.prices!.draw, f.prices!.away].filter((v): v is number => !!v));
                    const fav = !!odds && odds === shortest;
                    return (
                      <div
                        key={label}
                        className={`rounded-2xl border p-3.5 text-center ${
                          fav ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-200" : "border-blue-400/20 bg-[var(--sf-panel)] text-slate-300"
                        }`}
                      >
                        <div className="text-[11px] font-semibold">{label}</div>
                        <div className="mt-1 text-xl font-extrabold text-white">{odds ? formatOdds(odds) : "–"}</div>
                        <div className={`mt-1 text-[10px] ${tint}`}>{pct !== undefined ? `Implied: ${pct}%` : ""}</div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  {(
                    [
                      ["Over 2.5 goals", f.prices.over25],
                      ["Under 2.5 goals", f.prices.under25],
                      ["Both teams score", f.prices.bttsYes],
                      ["Not both score", f.prices.bttsNo],
                    ] as const
                  ).map(([label, odds]) => (
                    <div key={label} className="flex items-center justify-between rounded-2xl border border-white/10 bg-[var(--sf-panel)] p-3">
                      <span className="text-xs text-slate-300">{label}</span>
                      <span className="text-sm font-extrabold text-cyan-300">{odds ? formatOdds(odds) : "–"}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-[12.5px] leading-relaxed text-slate-300">
                {started
                  ? "Betting on this match has closed."
                  : "SportyBet hasn't opened prices for this match yet. Prices usually appear a day or two before kick-off, and this screen updates by itself."}
              </p>
            )}

            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-blue-400/20 bg-blue-500/10 p-3 text-[11px] text-slate-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
              <span>
                These are the bookmaker&apos;s real prices at {f.prices ? agoText(lastUpdated, now) : "the last update"} and can
                move. &ldquo;Implied&rdquo; is the price with the bookmaker&apos;s margin removed. 18+ only — bet responsibly.
              </span>
            </div>

            {onToggleSlipMarket && f.bookable && addable.length > 0 && (
              <div className="mt-4 space-y-2.5 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold text-white">Add to Booking Slip</h3>
                  {slipLegCount > 0 && (
                    <button type="button" onClick={onOpenSlip} className="h-9 text-[11px] font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer">
                      View slip ({slipLegCount}) →
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {addable.map(({ def, odds }) => {
                    const selected = slipMarket === def.id;
                    return (
                      <button
                        key={def.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          onToggleSlipMarket(def.id);
                          showToast?.(selected ? "Removed from booking slip" : `${def.label} added to booking slip`);
                        }}
                        className={`min-h-[52px] rounded-xl border px-2 py-2 text-left transition-all cursor-pointer ${
                          selected
                            ? "border-cyan-400/70 bg-gradient-to-b from-cyan-500/40 to-blue-600/30 shadow-[0_0_12px_rgba(34,211,238,0.3)]"
                            : "border-white/10 bg-[var(--sf-panel)] hover:border-cyan-400/40"
                        }`}
                      >
                        <div className={`truncate text-[10px] font-bold ${selected ? "text-white" : "text-slate-300"}`}>{def.label}</div>
                        <div className="text-xs font-extrabold text-white">{formatOdds(odds)}</div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[9.5px] leading-relaxed text-slate-500">
                  One selection per match. Prices shown are the ones that will be booked.
                </p>
              </div>
            )}
            {onToggleSlipMarket && !f.bookable && f.prices && (
              <p className="mt-4 border-t border-white/10 pt-4 text-[11.5px] text-slate-400">
                This match can&apos;t be added to a booking slip right now.
              </p>
            )}
          </Card>
        </div>
      )}

      <button
        type="button"
        onClick={onBackHome}
        className="scraypr-btn-gradient h-12 w-full rounded-2xl text-sm font-bold text-white transition-all cursor-pointer"
      >
        Back to Fixtures
      </button>
    </div>
  );
}
