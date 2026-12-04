"use client";

/**
 * Fixtures — pixel match of the reference mockup.
 *
 * Geometry is taken from the 2x mockup (841×1870 → 420 CSS px):
 *   header · title block · date tabs · search · league capsules · cards · nav.
 * One floodlit-stadium hero sits behind the title, tabs, search and capsules,
 * exactly as in the mockup; the cards then sit on the navy field beneath it.
 *
 * Card row: [home crest] [league label + H/D/A column] [team line + kickoff]
 *           [away crest] [chevron → match detail].
 */

import React, { useMemo, useState } from "react";
import {
  Bookmark,
  Calendar,
  CalendarDays,
  ChevronRight,
  Clock,
  Plus,
  Search,
  Trophy,
  Activity,
  LayoutGrid,
} from "lucide-react";
import { MatchData } from "@/lib/scraypr-data";
import { LeagueMark } from "./LeagueMark";
import { TeamCrest } from "./ScrayprGraphics";
import { r2Src } from "./R2Image";

type DayTab = "today" | "tomorrow" | "week";

const DAY_TABS: { id: DayTab; label: string; icon: typeof Calendar }[] = [
  { id: "today", label: "Today", icon: Calendar },
  { id: "tomorrow", label: "Tomorrow", icon: Clock },
  { id: "week", label: "This Week", icon: CalendarDays },
];

/** Competition crests for the capsules, in mockup order. */
const LEAGUE_ORDER = ["premier-league", "laliga", "serie-a", "bundesliga", "ligue-1", "ucl"];

const PILL_IDLE =
  "border-white/[0.08] bg-[#081228]/85 text-slate-100 hover:border-white/20";
const PILL_ACTIVE =
  "border-[#7DD3FC]/60 text-white bg-[linear-gradient(135deg,#0EA5E9_0%,#2563EB_55%,#3B2FD1_100%)] shadow-[0_6px_20px_rgba(37,99,235,0.5)]";

export function FixturesScreen({
  matches,
  leagues,
  day,
  onDayChange,
  search,
  onSearchChange,
  leagueFilter,
  onLeagueFilterChange,
  onOpenMatch,
  onReset,
  onAddToSlip,
  onSaveMatch,
  savedIds = [],
  slipMatchIds = [],
}: {
  matches: MatchData[];
  leagues: { id: string; name: string }[];
  day: DayTab;
  onDayChange: (d: DayTab) => void;
  search: string;
  onSearchChange: (s: string) => void;
  leagueFilter: string;
  onLeagueFilterChange: (id: string) => void;
  onOpenMatch: (m: MatchData) => void;
  onReset: () => void;
  /** Adds the model's top pick for this match to the booking slip. */
  onAddToSlip?: (m: MatchData) => void;
  /** Toggles the save (bookmark) on the match. */
  onSaveMatch?: (m: MatchData) => void;
  savedIds?: string[];
  slipMatchIds?: string[];
}) {
  const [heroFailed, setHeroFailed] = useState(false);

  const dayMatches = useMemo(
    () => matches.filter((m) => m.dayBucket === day),
    [matches, day]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dayMatches.filter((m) => {
      if (leagueFilter !== "all" && m.leagueId !== leagueFilter) return false;
      if (!q) return true;
      return (
        m.homeTeam.toLowerCase().includes(q) ||
        m.awayTeam.toLowerCase().includes(q) ||
        m.homeShort.toLowerCase().includes(q) ||
        m.awayShort.toLowerCase().includes(q) ||
        m.leagueName.toLowerCase().includes(q) ||
        m.venue.toLowerCase().includes(q)
      );
    });
  }, [dayMatches, leagueFilter, search]);

  const pillLeagues = useMemo(() => {
    const byId = new Map(leagues.map((l) => [l.id, l]));
    const ordered = LEAGUE_ORDER.map((id) => byId.get(id)).filter(Boolean) as {
      id: string;
      name: string;
    }[];
    const used = new Set(ordered.map((l) => l.id));
    return [...ordered, ...leagues.filter((l) => !used.has(l.id))];
  }, [leagues]);

  const pill = (lg: { id: string; name: string }, active: boolean) => (
    <button
      key={lg.id}
      type="button"
      onClick={() => onLeagueFilterChange(active ? "all" : lg.id)}
      aria-pressed={active}
      className={`inline-flex shrink-0 items-center gap-1.5 h-[46px] pl-1.5 pr-2 rounded-full text-[11.5px] font-semibold border transition-all cursor-pointer ${
        active ? PILL_ACTIVE : PILL_IDLE
      }`}
    >
      <LeagueMark leagueId={lg.id} size={20} />
      <span className="whitespace-nowrap">{lg.name}</span>
    </button>
  );

  return (
    <div className="flex flex-col pb-14">
      {/* ── Hero: stadium behind the title, tabs, search and capsules ─────── */}
      <div className="relative">
        {!heroFailed && (
          <div className="absolute inset-0 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={r2Src("/media/scraypr/art/stadium.jpg")}
              alt=""
              aria-hidden="true"
              onError={() => setHeroFailed(true)}
              className="w-full h-full object-cover"
              style={{ objectPosition: "62% 42%" }}
            />
            {/* Crowd bright on the right, navy on the left — as in the mockup. */}
            <div className="absolute inset-0 bg-[linear-gradient(100deg,#050A1C_4%,rgba(5,10,28,0.95)_26%,rgba(5,10,28,0.62)_55%,rgba(5,10,28,0.12)_78%,rgba(5,10,28,0.45)_100%)]" />
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent via-[#050A1C]/70 to-[#050A1C]" />
          </div>
        )}

        <div className="relative px-4 pt-[30px]">
          {/* title row: trophy · Fixtures · tagline ........ N Matches pill */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="relative shrink-0 h-12 w-10 flex items-center justify-center">
                <span className="absolute inset-x-1 top-0.5 h-2 rounded-full bg-amber-200/40 blur-[3px]" />
                <Trophy
                  className="w-10 h-10 text-amber-400 drop-shadow-[0_3px_10px_rgba(251,191,36,0.55)]"
                  strokeWidth={1.7}
                />
              </span>
              <div>
                <h1 className="text-[28px] leading-none font-extrabold tracking-tight text-white">
                  Fixtures
                </h1>
                <p className="mt-1.5 text-[12.5px] font-medium text-slate-300">
                  Live matches. Big games.
                </p>
              </div>
            </div>

            <span className="mt-2.5 shrink-0 inline-flex items-center gap-1.5 h-[40px] px-3 rounded-[13px] bg-[#061426]/70 border border-cyan-400/55 text-[14px] font-bold text-white shadow-[inset_0_0_16px_rgba(34,211,238,0.12)]">
              <Calendar className="w-4 h-4 text-cyan-300" />
              {matches.length} {matches.length === 1 ? "Match" : "Matches"}
            </span>
          </div>

          {/* date tabs */}
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {DAY_TABS.map((tab) => {
              const active = day === tab.id;
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onDayChange(tab.id)}
                  aria-pressed={active}
                  className={`flex items-center justify-center gap-1.5 h-[50px] rounded-[17px] text-[14px] font-semibold transition-all cursor-pointer border ${
                    active
                      ? "border-[#7DD3FC]/70 text-white shadow-[0_6px_22px_rgba(37,99,235,0.55)] bg-[linear-gradient(135deg,#0EA5E9_0%,#2563EB_48%,#3B2FD1_100%)]"
                      : "border-white/[0.08] bg-[#081228]/85 text-slate-200 hover:border-white/20"
                  }`}
                >
                  <Icon
                    className={`w-[18px] h-[18px] ${active ? "text-white" : "text-slate-300"}`}
                  />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* search */}
          <label className="mt-3 flex items-center gap-3 h-[46px] px-4 rounded-[17px] bg-[#081228]/85 border border-white/[0.08]">
            <Search className="w-[19px] h-[19px] text-slate-400 shrink-0" />
            <input
              type="text"
              placeholder="Filter by team or competition..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full bg-transparent text-[14.5px] text-white placeholder:text-slate-400 focus:outline-none"
            />
          </label>

          {/* league capsules — three / three / one full width, as in the mockup */}
          <div className="mt-3 space-y-2.5">
            <div className="flex gap-[7px]">
              <button
                type="button"
                onClick={() => onLeagueFilterChange("all")}
                aria-pressed={leagueFilter === "all"}
                className={`inline-flex shrink-0 items-center gap-1.5 h-[46px] pl-1.5 pr-2 rounded-full text-[11.5px] font-semibold border transition-all cursor-pointer ${
                  leagueFilter === "all" ? PILL_ACTIVE : PILL_IDLE
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] leading-none ${
                    leagueFilter === "all" ? "bg-white/25 text-white" : "bg-white/15 text-white"
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                </span>
                All Leagues
              </button>
              {pillLeagues.slice(0, 2).map((lg) => pill(lg, leagueFilter === lg.id))}
            </div>

            <div className="flex gap-[7px]">
              {pillLeagues.slice(2, 5).map((lg) => pill(lg, leagueFilter === lg.id))}
            </div>

            {pillLeagues.slice(5).map((lg) => {
              const active = leagueFilter === lg.id;
              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => onLeagueFilterChange(active ? "all" : lg.id)}
                  aria-pressed={active}
                  className={`w-full inline-flex items-center gap-1.5 h-[46px] pl-1.5 pr-2 rounded-full text-[11.5px] font-semibold border transition-all cursor-pointer ${
                    active ? PILL_ACTIVE : PILL_IDLE
                  }`}
                >
                  <LeagueMark leagueId={lg.id} size={20} />
                  <span className="whitespace-nowrap">{lg.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Match cards ──────────────────────────────────────────────────── */}
      <div className="px-4 mt-4 space-y-2.5">
        {visible.length === 0 ? (
          <div className="rounded-[22px] p-6 text-center space-y-2.5 bg-[#081228]/85 border border-white/[0.08]">
            <p className="text-[13px] text-slate-300">
              No fixtures match the current filter criteria.
            </p>
            <button
              type="button"
              onClick={onReset}
              className="px-3.5 py-2 rounded-xl bg-cyan-500/15 text-cyan-300 text-[12px] font-bold cursor-pointer border border-cyan-400/35"
            >
              Reset filters
            </button>
          </div>
        ) : (
          visible.map((m) => {
            const saved = savedIds.includes(m.id);
            const inSlip = slipMatchIds.includes(m.id);
            return (
            <div key={m.id} className="relative">
              <button
                type="button"
                onClick={() => onOpenMatch(m)}
                aria-label={`${m.homeShort} vs ${m.awayShort} — open match analysis`}
                className="relative w-full text-left rounded-[22px] pl-2.5 pr-2.5 py-2 border border-cyan-300/25 bg-[linear-gradient(112deg,#0B1F3E_0%,#0A1730_42%,#0A1229_100%)] shadow-[0_10px_26px_rgba(2,6,23,0.6)] transition-all cursor-pointer group overflow-hidden hover:border-cyan-300/50"
              >
                <span className="pointer-events-none absolute left-0 top-3 bottom-3 w-[2.5px] rounded-full bg-gradient-to-b from-cyan-300 to-blue-600" />
                <span className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-cyan-200/35 to-transparent" />

                <div className="flex items-center gap-2">
                  <TeamCrest code={m.homeCode} size={44} className="shrink-0" />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="max-w-[78px] text-[11.5px] font-extrabold uppercase leading-[1.15] tracking-wide text-[#38D6F5]">
                        {m.leagueName}
                      </span>
                      <span className="shrink-0 text-right text-[11.5px] font-semibold leading-[1.35] text-slate-200">
                        {m.homeWinProb}% H
                        <span className="text-slate-500">/</span>
                        {m.drawProb}% D
                        <span className="text-slate-500">/</span>
                        {m.awayWinProb}% A
                      </span>
                    </div>

                    <h3 className="mt-1 text-[15px] font-extrabold leading-tight text-white whitespace-nowrap">
                      {m.homeShort} vs {m.awayShort}
                    </h3>

                    <p className="mt-1 flex items-center gap-1 text-[12px] text-slate-300">
                      <Clock className="w-[13px] h-[13px] text-cyan-300 shrink-0" />
                      <span className="truncate">
                        {m.kickoff} • {m.venue}
                      </span>
                    </p>
                  </div>

                  <TeamCrest code={m.awayCode} size={52} className="shrink-0" />
                  <ChevronRight className="w-[18px] h-[18px] text-slate-400 group-hover:text-cyan-300 transition-colors shrink-0" />
                </div>
              </button>

              {/* Real actions: each one does something — AI read, add to slip, save. */}
              <div className="mt-1 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onOpenMatch(m)}
                  className="flex-1 flex items-center justify-center gap-1 h-[30px] rounded-lg bg-[#12213F] border border-cyan-400/30 text-[10.5px] font-bold text-cyan-200 cursor-pointer"
                >
                  <Activity className="w-3 h-3" />
                  Match analysis
                </button>
                <button
                  type="button"
                  onClick={() => onAddToSlip?.(m)}
                  aria-pressed={inSlip}
                  className={`flex-1 flex items-center justify-center gap-1 h-[30px] rounded-lg text-[10.5px] font-bold cursor-pointer border ${
                    inSlip
                      ? "bg-emerald-500/20 border-emerald-400/45 text-emerald-200"
                      : "bg-[#12213F] border-[#26365F] text-slate-200"
                  }`}
                >
                  <Plus className="w-3 h-3" />
                  {inSlip ? "In slip" : "Add to slip"}
                </button>
                <button
                  type="button"
                  onClick={() => onSaveMatch?.(m)}
                  aria-pressed={saved}
                  aria-label={saved ? "Remove from saved" : "Save match"}
                  className={`w-[34px] h-[30px] rounded-lg flex items-center justify-center cursor-pointer border ${
                    saved
                      ? "bg-amber-400/20 border-amber-300/45 text-amber-200"
                      : "bg-[#12213F] border-[#26365F] text-slate-300"
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" fill={saved ? "currentColor" : "none"} />
                </button>
              </div>
            </div>
            );
          })
        )}
      </div>

      <p className="px-4 mt-3 mb-1 text-[10.5px] leading-snug text-slate-500">
        Club crests belong to their clubs and are shown for identification only.
      </p>
    </div>
  );
}
