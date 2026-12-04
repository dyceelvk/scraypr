"use client";

import React, { useRef, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  TrendingUp,
  ShieldAlert,
  BarChart3,
  Tv,
  Loader2,
  ExternalLink,
  X,
  Lightbulb,
} from "lucide-react";
import { MatchData, SCRAYPR_MATCHES } from "@/lib/scraypr-data";
import { TeamCrest } from "./ScrayprGraphics";
import { StreamPlayer } from "./StreamPlayer";
import {
  SelectionMarketId,
  formatOdds,
  marketOffersForMatch,
} from "@/lib/booking-slip";

export function MatchAnalysisView({
  match,
  initialTab = "analysis",
  isSaved,
  onToggleSave,
  onSelectMatch,
  onSubmitPrediction,
  onBackHome,
  slipMarket = null,
  onToggleSlipMarket,
  slipLegCount = 0,
  onOpenSlip,
  showToast,
}: {
  match: MatchData;
  initialTab?: "analysis" | "stats" | "odds";
  isSaved: boolean;
  onToggleSave: (matchId: string) => void;
  onSelectMatch: (match: MatchData) => void;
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
  /** Toggle a market on/off the booking slip (one leg per match). */
  onToggleSlipMarket?: (market: SelectionMarketId) => void;
  /** Number of legs already on the slip, for the footer entry point. */
  slipLegCount?: number;
  onOpenSlip?: () => void;
  showToast?: (message: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<"analysis" | "stats" | "odds">(
    initialTab
  );
  const [selectedOutcome, setSelectedOutcome] = useState<
    "HOME_WIN" | "DRAW" | "AWAY_WIN"
  >("HOME_WIN");
  const [predictedScore, setPredictedScore] = useState("2 - 1");
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState(false);

  /* ------------------------------ Watch live ----------------------------- */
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
  }>({ open: false, loading: false });

  // The render helpers below run outside the fetch callback, so they read the
  // latest stream list from a ref.
  const watchRef = useRef<{ id: number; label: string; url: string; kind: string; primary: boolean }[] | null>(null);
  watchRef.current = watch.streams ?? null;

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
      const qs = new URLSearchParams({ eventId: match.id });
      if (match.homeTeam) qs.set("home", match.homeTeam);
      if (match.awayTeam) qs.set("away", match.awayTeam);
      if (match.leagueName) qs.set("league", match.leagueName);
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
        // Auto-select the server the admin set for this fixture; if they set
        // none, open the first official broadcaster route instead.
        playing:
          (data.streams?.[0]?.url as string | undefined) ??
          (data.official?.[0]?.url as string | undefined) ??
          null,
      });
    } catch {
      setWatch({ open: true, loading: false, message: "Couldn't check the live status just now." });
    }
  }

  // Prices already used across Scraypr — reused verbatim so the slip never
  // disagrees with what this screen shows.
  const slipOffers = marketOffersForMatch(match);
  const slipAddable = slipOffers.filter((o) => o.available);

  // SVG Donut ring geometry
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const homeArc = (match.homeWinProb / 100) * circumference;
  const drawArc = (match.drawProb / 100) * circumference;

  async function handleSavePick() {
    setSubmitting(true);
    const labelMap = {
      HOME_WIN: `${match.homeShort} Home Win (${match.homeWinProb}%)`,
      DRAW: `Draw / Risk Pick (${match.drawProb}%)`,
      AWAY_WIN: `${match.awayShort} Value Play (${match.awayWinProb}%)`,
    };
    await onSubmitPrediction({
      matchId: match.id,
      matchTitle: `${match.homeShort} vs. ${match.awayShort}`,
      leagueName: match.leagueName,
      kickoff: match.kickoff,
      pickedOutcome: selectedOutcome,
      pickedLabel: labelMap[selectedOutcome],
      predictedScore,
      confidence: match.confidencePercent,
    });
    setSubmitting(false);
    setSubmittedNotice(true);
    setTimeout(() => setSubmittedNotice(false), 3500);
  }

  return (
    <div className="flex flex-col pb-24 px-4 pt-4 space-y-4">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBackHome}
          className="w-10 h-10 rounded-xl scraypr-glass-pill flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
          aria-label="Back to Home"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-extrabold text-white tracking-tight">
          Match Details
        </h1>
        <button
          type="button"
          onClick={() => onToggleSave(match.id)}
          className={`w-10 h-10 rounded-xl scraypr-glass-pill flex items-center justify-center transition-colors cursor-pointer ${
            isSaved
              ? "text-cyan-300 border-cyan-400/50 bg-cyan-500/15"
              : "text-slate-300 hover:text-white"
          }`}
          aria-label="Save Match"
          title={isSaved ? "Saved in My Account" : "Save Match"}
        >
          <Bookmark
            className="w-4 h-4"
            fill={isSaved ? "currentColor" : "none"}
          />
        </button>
      </div>

      {/* Quick Fixture Switcher Pill Strip */}
      <div className="flex flex-wrap items-center gap-2">
        {SCRAYPR_MATCHES.map((m) => {
          const active = m.id === match.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMatch(m)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                active
                  ? "bg-gradient-to-r from-cyan-500/30 to-purple-500/30 text-cyan-200 border border-cyan-400/50"
                  : "bg-[#111936]/80 text-slate-400 border border-white/5 hover:text-slate-200"
              }`}
            >
              {m.homeShort} vs {m.awayShort}
            </button>
          );
        })}
      </div>

      {/* Watch Live — honest live-status + official broadcaster links */}
      <button
        type="button"
        onClick={openWatch}
        className="w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-gradient-to-r from-rose-600/80 via-red-600/80 to-orange-500/80 border border-rose-400/40 text-white text-xs font-extrabold tracking-wide shadow-[0_0_18px_rgba(244,63,94,0.35)] cursor-pointer"
      >
        <Tv className="w-4 h-4" />
        Watch Now
        <span className="ml-1 px-1.5 py-0.5 rounded bg-black/30 text-[9px] font-bold">
          plays the match
        </span>
      </button>

      {watch.open && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3">
          <div className="w-full max-w-md rounded-3xl bg-[#0B1230] border border-rose-400/30 p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Tv className="w-4 h-4 text-rose-400" />
                <h3 className="text-sm font-extrabold text-white">Watch Now</h3>
              </div>
              <button
                type="button"
                onClick={() => setWatch((w) => ({ ...w, open: false }))}
                aria-label="Close"
                className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {watch.loading && (
              <div className="flex items-center gap-2 text-[11px] text-cyan-300 py-4 justify-center">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking live status…
              </div>
            )}

            {/* What plays: the operator's server for this fixture if the admin
                set one, otherwise their competition / catch-all server,
                otherwise the official broadcaster list below. */}
            {!watch.loading && playableList.length > 0 && (
              <div className="space-y-2">
                <StreamPlayer
                  sources={playableList}
                  activeUrl={watch.playing ?? playableList[0]?.url ?? null}
                  onPick={(u) => setWatch((w) => ({ ...w, playing: u }))}
                  className="rounded-2xl overflow-hidden border border-cyan-400/30"
                />

                <div className="flex flex-wrap gap-1.5">
                  {playableList.map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setWatch((w) => ({ ...w, playing: st.url }))}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                        watch.playing === st.url
                          ? "bg-cyan-400 text-[#04121F]"
                          : "bg-[#141C3E] text-slate-300 border border-white/10"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!watch.loading && watch.match && (
              <div className="rounded-2xl bg-[#060B22] border border-white/10 px-3 py-2">
                <p className="text-[12px] font-bold text-white">
                  {watch.match.homeTeam} vs {watch.match.awayTeam}
                </p>
                <p className="text-[10px] text-slate-400">
                  {watch.match.live ? "LIVE now" : `Kick-off ${watch.match.kickoffLabel}`}
                </p>
              </div>
            )}

            {!watch.loading && watch.message && (
              <p className="text-[10.5px] text-amber-300">{watch.message}</p>
            )}

            {!watch.loading && !!watch.official?.length && (
              <div className="space-y-1.5">
                {!!watch.streams?.length && (
                  <p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">
                    Official broadcasters
                  </p>
                )}
                {watch.official.map((o) => (
                  <a
                    key={o.url}
                    href={o.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#141C3E] border border-white/10 px-3 py-2 text-[10.5px] font-semibold text-cyan-200"
                  >
                    <span className="leading-snug">{o.label}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            )}

            {!watch.loading && watch.note && (
              <p className="text-[9px] text-slate-500 leading-snug">{watch.note}</p>
            )}
          </div>
        </div>
      )}

      {/* Match Teams Header Card */}
      <div className="scraypr-glass-card rounded-3xl p-5 relative overflow-hidden">
        <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-56 h-28 bg-blue-500/20 blur-2xl" />
        <div className="text-center mb-2">
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/15 text-cyan-300 border border-cyan-400/20">
            {match.leagueName}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col items-center w-24 text-center">
            <TeamCrest code={match.homeCode} size={56} />
            <span className="mt-2 text-xs font-bold text-white leading-tight">
              {match.homeTeam}
            </span>
          </div>

          <div className="flex flex-col items-center text-center flex-1">
            <p className="text-base font-extrabold text-white leading-snug">
              {match.homeShort}
              <span className="block text-xs font-semibold text-slate-400 my-0.5">
                vs
              </span>
              {match.awayShort}
            </p>
            <p className="mt-2 text-xs font-medium text-slate-300">
              {match.venue} • {match.kickoff}
            </p>
          </div>

          <div className="flex flex-col items-center w-24 text-center">
            <TeamCrest code={match.awayCode} size={56} />
            <span className="mt-2 text-xs font-bold text-white leading-tight">
              {match.awayTeam}
            </span>
          </div>
        </div>
      </div>

      {/* 3-Tab Switcher: Analysis | Stats | Odds */}
      <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-[#0D142E] border border-blue-400/20">
        {(["analysis", "stats", "odds"] as const).map((tab) => {
          const isActive = activeTab === tab;
          const label =
            tab === "analysis"
              ? "Analysis"
              : tab === "stats"
              ? "Stats"
              : "Odds";
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? "bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-600 text-white shadow-[0_4px_14px_rgba(59,130,246,0.45)]"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: ANALYSIS */}
      {activeTab === "analysis" && (
        <div className="space-y-4">
          <div className="scraypr-glass-card rounded-3xl p-5">
            <h2 className="text-sm font-bold text-white mb-4">
              Prediction Summary
            </h2>
            <div className="flex items-center justify-between gap-4">
              {/* Circular Donut Ring */}
              <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
                <svg
                  className="w-28 h-28 -rotate-90"
                  viewBox="0 0 100 100"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    stroke="#1E293B"
                    strokeWidth="10"
                    fill="transparent"
                  />
                  {/* Draw Arc */}
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    stroke="#818CF8"
                    strokeWidth="10"
                    strokeDasharray={`${homeArc + drawArc} ${circumference}`}
                    strokeLinecap="round"
                    fill="transparent"
                  />
                  {/* Home Win Arc */}
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    stroke="#22D3EE"
                    strokeWidth="10"
                    strokeDasharray={`${homeArc} ${circumference}`}
                    strokeLinecap="round"
                    fill="transparent"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xl font-extrabold text-white leading-none">
                    {match.homeWinProb}%
                  </span>
                  <span className="text-[10px] font-semibold text-cyan-300 mt-1">
                    Home Win
                  </span>
                </div>
              </div>

              {/* Legend */}
              <div className="flex-1 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-slate-200 font-medium">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
                    Home Win
                  </span>
                  <span className="font-bold text-white">
                    {match.homeWinProb}%
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-slate-200 font-medium">
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-400" />
                    Draw (Risk Pick)
                  </span>
                  <span className="font-bold text-white">{match.drawProb}%</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-slate-200 font-medium">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-400" />
                    Away Win (Value)
                  </span>
                  <span className="font-bold text-white">
                    {match.awayWinProb}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Key Insights Card */}
          <div className="scraypr-glass-card rounded-3xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-cyan-400" />
                Key Insights
              </h2>
              <span className="text-[11px] font-semibold text-cyan-300 bg-cyan-500/15 px-2.5 py-0.5 rounded-full">
                Confidence {match.confidencePercent}%
              </span>
            </div>
            <ul className="space-y-2.5">
              {match.keyInsights.map((insight, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed"
                >
                  <span className="mt-1 w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee] shrink-0" />
                  <span>{insight}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 pt-3.5 border-t border-white/10 text-xs text-slate-300 leading-relaxed">
              <strong className="text-cyan-300">AI Tactical Breakdown: </strong>
              {match.aiSummary}
            </div>
          </div>

          {/* Lock In User Prediction Card */}
          <div className="scraypr-glass-card rounded-3xl p-5 border border-purple-400/30">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-white">
                Lock In Your Match Pick
              </h3>
              <span className="text-[11px] text-purple-300 font-medium">
                Saves to My Predictions
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {(
                [
                  {
                    id: "HOME_WIN",
                    label: "Home Win",
                    prob: `${match.homeWinProb}%`,
                  },
                  {
                    id: "DRAW",
                    label: "Risk Pick",
                    prob: `${match.drawProb}%`,
                  },
                  {
                    id: "AWAY_WIN",
                    label: "Value Play",
                    prob: `${match.awayWinProb}%`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedOutcome(opt.id)}
                  className={`py-2.5 px-2 rounded-xl text-center border transition-all cursor-pointer ${
                    selectedOutcome === opt.id
                      ? "bg-cyan-500/20 border-cyan-400 text-white shadow-[0_0_12px_rgba(34,211,238,0.25)]"
                      : "bg-[#0F1734] border-white/10 text-slate-300 hover:text-white"
                  }`}
                >
                  <div className="text-sm font-extrabold">{opt.prob}</div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
                    {opt.label}
                  </div>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl scraypr-input text-xs">
                <span className="text-slate-400">Score:</span>
                <input
                  type="text"
                  value={predictedScore}
                  onChange={(e) => setPredictedScore(e.target.value)}
                  className="w-14 bg-transparent text-white font-bold text-center focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSavePick}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold text-white scraypr-btn-gradient cursor-pointer"
              >
                {submitting ? "Saving Pick..." : "Save to My Predictions"}
              </button>
            </div>

            {submittedNotice && (
              <div className="mt-3 p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center gap-2 text-xs text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Prediction saved! View it anytime in Account → My Predictions.
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STATS */}
      {activeTab === "stats" && (
        <div className="space-y-4">
          {/* Head-to-Head Card */}
          <div className="scraypr-glass-card rounded-3xl p-5">
            <h2 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-cyan-400" />
              Head-to-Head (Last {match.h2h.played} Meetings)
            </h2>
            <div className="grid grid-cols-3 gap-2 text-center mb-4">
              <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-400/20">
                <div className="text-xl font-extrabold text-cyan-300">
                  {match.h2h.homeWins}
                </div>
                <div className="text-[11px] text-slate-300 font-medium">
                  {match.homeShort} Wins
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-400/20">
                <div className="text-xl font-extrabold text-indigo-300">
                  {match.h2h.draws}
                </div>
                <div className="text-[11px] text-slate-300 font-medium">
                  Draws
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-purple-500/10 border border-purple-400/20">
                <div className="text-xl font-extrabold text-purple-300">
                  {match.h2h.awayWins}
                </div>
                <div className="text-[11px] text-slate-300 font-medium">
                  {match.awayShort} Wins
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {match.h2h.lastMeetings.map((m, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0D142E]/80 text-xs"
                >
                  <span className="text-slate-400">{m.date}</span>
                  <span className="font-bold text-white">{m.score}</span>
                  <span className="text-cyan-300 font-medium">{m.winner}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Form Guide */}
          <div className="scraypr-glass-card rounded-3xl p-5 space-y-3.5">
            <h2 className="text-sm font-bold text-white">
              Recent Form & Venue Performance
            </h2>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                {match.homeShort} (Home Win Rate: {match.form.homeWinRateAtHome}%)
              </span>
              <div className="flex items-center gap-1.5">
                {match.form.home.map((res, idx) => (
                  <span
                    key={idx}
                    className={`w-6 h-6 rounded-lg text-[11px] font-extrabold flex items-center justify-center ${
                      res === "W"
                        ? "bg-emerald-500/25 text-emerald-300 border border-emerald-400/40"
                        : res === "D"
                        ? "bg-amber-500/25 text-amber-300 border border-amber-400/40"
                        : "bg-red-500/25 text-red-300 border border-red-400/40"
                    }`}
                  >
                    {res}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                {match.awayShort} (Away Win Rate: {match.form.awayWinRateAway}%)
              </span>
              <div className="flex items-center gap-1.5">
                {match.form.away.map((res, idx) => (
                  <span
                    key={idx}
                    className={`w-6 h-6 rounded-lg text-[11px] font-extrabold flex items-center justify-center ${
                      res === "W"
                        ? "bg-emerald-500/25 text-emerald-300 border border-emerald-400/40"
                        : res === "D"
                        ? "bg-amber-500/25 text-amber-300 border border-amber-400/40"
                        : "bg-red-500/25 text-red-300 border border-red-400/40"
                    }`}
                  >
                    {res}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Team & Goal Statistics Comparison */}
          <div className="scraypr-glass-card rounded-3xl p-5 space-y-3.5">
            <h2 className="text-sm font-bold text-white">
              Team Performance & Goal Statistics
            </h2>
            {[
              {
                label: "Expected Goals (xG)",
                home: match.stats.homeXG,
                away: match.stats.awayXG,
                pct:
                  (match.stats.homeXG /
                    (match.stats.homeXG + match.stats.awayXG)) *
                  100,
              },
              {
                label: "Average Possession",
                home: `${match.stats.homePossession}%`,
                away: `${match.stats.awayPossession}%`,
                pct: match.stats.homePossession,
              },
              {
                label: "Shots on Target / Game",
                home: match.stats.homeShotsOnTarget,
                away: match.stats.awayShotsOnTarget,
                pct:
                  (match.stats.homeShotsOnTarget /
                    (match.stats.homeShotsOnTarget +
                      match.stats.awayShotsOnTarget)) *
                  100,
              },
              {
                label: "Goals Scored / Game",
                home: match.stats.homeGoalsPerGame,
                away: match.stats.awayGoalsPerGame,
                pct:
                  (match.stats.homeGoalsPerGame /
                    (match.stats.homeGoalsPerGame +
                      match.stats.awayGoalsPerGame)) *
                  100,
              },
            ].map((stat, i) => (
              <div key={i} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-cyan-300">{stat.home}</span>
                  <span className="text-slate-300 font-medium">
                    {stat.label}
                  </span>
                  <span className="font-bold text-purple-300">{stat.away}</span>
                </div>
                <div className="h-2 rounded-full bg-purple-500/30 overflow-hidden flex">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full"
                    style={{ width: `${stat.pct}%` }}
                  />
                </div>
              </div>
            ))}

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-3 rounded-2xl bg-[#0D142E] border border-cyan-400/20 text-center">
                <div className="text-lg font-extrabold text-cyan-300">
                  {match.stats.over25Prob}%
                </div>
                <div className="text-[11px] text-slate-300">
                  Over 2.5 Goals Probability
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-[#0D142E] border border-purple-400/20 text-center">
                <div className="text-lg font-extrabold text-purple-300">
                  {match.stats.bttsProb}%
                </div>
                <div className="text-[11px] text-slate-300">
                  Both Teams To Score (BTTS)
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ODDS */}
      {activeTab === "odds" && (
        <div className="space-y-4">
          <div className="scraypr-glass-card rounded-3xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cyan-400" />
                1X2 Market Odds & Model Edge
              </h2>
              <span className="text-[11px] font-semibold text-emerald-300 bg-emerald-500/15 px-2.5 py-0.5 rounded-full">
                {match.odds.valueEdgeLabel}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3.5 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 text-center">
                <div className="text-[11px] font-semibold text-cyan-200">
                  HOME (1)
                </div>
                <div className="mt-1 text-xl font-extrabold text-white">
                  {match.odds.homeDecimal}
                </div>
                <div className="mt-1 text-[10px] text-cyan-300">
                  Model: {match.homeWinProb}%
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#101836] border border-blue-400/20 text-center">
                <div className="text-[11px] font-semibold text-slate-300">
                  DRAW (X)
                </div>
                <div className="mt-1 text-xl font-extrabold text-white">
                  {match.odds.drawDecimal}
                </div>
                <div className="mt-1 text-[10px] text-indigo-300">
                  Model: {match.drawProb}%
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#101836] border border-purple-400/20 text-center">
                <div className="text-[11px] font-semibold text-slate-300">
                  AWAY (2)
                </div>
                <div className="mt-1 text-xl font-extrabold text-white">
                  {match.odds.awayDecimal}
                </div>
                <div className="mt-1 text-[10px] text-purple-300">
                  Model: {match.awayWinProb}%
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-[#0D142E] border border-white/10 flex items-center justify-between">
                <span className="text-xs text-slate-300">Over 2.5 Goals</span>
                <span className="text-sm font-extrabold text-cyan-300">
                  {match.odds.over25Decimal}
                </span>
              </div>
              <div className="p-3 rounded-2xl bg-[#0D142E] border border-white/10 flex items-center justify-between">
                <span className="text-xs text-slate-300">BTTS: Yes</span>
                <span className="text-sm font-extrabold text-purple-300">
                  {match.odds.bttsYesDecimal}
                </span>
              </div>
            </div>

            <div className="mt-4 p-3 rounded-2xl bg-blue-500/10 border border-blue-400/20 flex items-start gap-2.5 text-[11px] text-slate-300">
              <ShieldAlert className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                Reference odds & probabilities shown are generated from the Scraypr analytical benchmark model for informational comparison.
              </span>
            </div>

            {/* ADD TO BOOKING SLIP — reuses the odds above, no duplicated maths */}
            {onToggleSlipMarket && (
              <div className="mt-4 pt-4 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold text-white">
                    Add to Booking Slip
                  </h3>
                  {slipLegCount > 0 && (
                    <button
                      type="button"
                      onClick={onOpenSlip}
                      className="text-[10px] font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer"
                    >
                      View slip ({slipLegCount}) →
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {slipAddable.map((offer) => {
                    const selected = slipMarket === offer.market;
                    return (
                      <button
                        key={offer.market}
                        type="button"
                        onClick={() => {
                          onToggleSlipMarket(offer.market);
                          showToast?.(
                            selected
                              ? "Removed from booking slip"
                              : `${offer.label} added to booking slip`
                          );
                        }}
                        className={`px-2 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                          selected
                            ? "bg-gradient-to-b from-cyan-500/40 to-blue-600/30 border-cyan-400/70 shadow-[0_0_12px_rgba(34,211,238,0.3)]"
                            : "bg-[#101836] border-white/10 hover:border-cyan-400/40"
                        }`}
                      >
                        <div
                          className={`text-[10px] font-bold truncate ${
                            selected ? "text-white" : "text-slate-300"
                          }`}
                        >
                          {offer.label}
                          {offer.isDerived && (
                            <span className="text-cyan-300/70"> *</span>
                          )}
                        </div>
                        <div className="text-xs font-extrabold text-white">
                          {formatOdds(offer.odds)}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[9px] leading-relaxed text-slate-500">
                  One selection per match. A price marked * is estimated from the
                  model because no stored price exists for that market.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Back to Home Gradient Button */}
      <button
        type="button"
        onClick={onBackHome}
        className="w-full py-3.5 rounded-2xl font-bold text-sm text-white scraypr-btn-gradient transition-all cursor-pointer"
      >
        Back to Home
      </button>
    </div>
  );
}
