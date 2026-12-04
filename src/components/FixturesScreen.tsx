"use client";

/**
 * Fixtures — live.
 *
 * Every match here comes from the live feed (see src/lib/football). There is no
 * hand-written card and no "realigned" dates: if a match is on the board it shows,
 * with its real kick-off time in YOUR timezone, its live score and minute while it
 * is in play, and its result afterwards. The list refreshes itself.
 *
 *   Live · Results · Today · Tomorrow · This Week      day tabs
 *   Top competitions / All / one league                league filter
 *   Matches | Tables                                   real league tables
 */

import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CalendarDays,
  Clock,
  LayoutGrid,
  ListOrdered,
  Radio,
  RefreshCw,
  Search,
  Table2,
  Trophy,
  WifiOff,
  X,
} from "lucide-react";
import type { Fixture } from "@/lib/football/types";
import {
  agoText,
  dayBucket,
  dayOffset,
  isLive,
  longDayLabel,
  kickoffTime,
  localDayKey,
  matchesQuery,
  userTimeZone,
  zoneLabel,
} from "@/lib/football/client";
import { useFixtures } from "@/lib/use-fixtures";
import { FixtureCard } from "./FixtureCard";
import { LeagueMark } from "./LeagueMark";
import { StandingsView } from "./StandingsView";
import { TelegramCard } from "./TelegramCard";
import { r2Src } from "./R2Image";

export type DayTab = "live" | "results" | "today" | "tomorrow" | "week";
export type FixtureMode = "matches" | "tables";

const DAY_TABS: { id: DayTab | "tables"; label: string; icon: typeof Calendar }[] = [
  { id: "live", label: "Live", icon: Radio },
  { id: "today", label: "Today", icon: Calendar },
  { id: "tomorrow", label: "Tomorrow", icon: Clock },
  { id: "week", label: "This Week", icon: CalendarDays },
  { id: "results", label: "Results", icon: ListOrdered },
  { id: "tables", label: "Tables", icon: Table2 },
];

const PILL_IDLE = "border-white/[0.08] bg-[#081228]/85 text-slate-100 hover:border-white/20";
const PILL_ACTIVE =
  "border-[#7DD3FC]/60 text-white bg-[linear-gradient(135deg,#0EA5E9_0%,#2563EB_55%,#3B2FD1_100%)] shadow-[0_6px_20px_rgba(37,99,235,0.5)]";
const GROUP_CAP = 30;

/* ------------------------------ Pure selection ------------------------------ */

/** The matches a tab shows, before the league filter. */
export function selectForDay(all: Fixture[], day: DayTab, search: string, now: number, tz: string): Fixture[] {
  const q = search.trim();
  let list: Fixture[];
  switch (day) {
    case "live":
      list = all.filter(isLive);
      break;
    case "results":
      list = all.filter((f) => f.status === "finished");
      break;
    case "today":
      list = all.filter((f) => dayBucket(f.kickoff, now, tz) === "today");
      break;
    case "tomorrow":
      list = all.filter((f) => dayBucket(f.kickoff, now, tz) === "tomorrow");
      break;
    default:
      list = all.filter((f) => {
        const d = dayOffset(f.kickoff, now, tz);
        return d >= 0 && d <= 6;
      });
  }
  return q ? list.filter((f) => matchesQuery(f, q)) : list;
}

function sortFor(day: DayTab, list: Fixture[]): Fixture[] {
  const copy = list.slice();
  if (day === "results") return copy.sort((a, b) => b.kickoff.localeCompare(a.kickoff));
  return copy.sort((a, b) => a.kickoff.localeCompare(b.kickoff) || a.home.name.localeCompare(b.home.name));
}

function groupByLeague(list: Fixture[]) {
  const map = new Map<string, { league: Fixture["league"]; items: Fixture[] }>();
  for (const f of list) {
    const g = map.get(f.league.id) ?? { league: f.league, items: [] };
    g.items.push(f);
    map.set(f.league.id, g);
  }
  return [...map.values()].sort(
    (a, b) => a.league.priority - b.league.priority || a.league.name.localeCompare(b.league.name)
  );
}

function groupByDay(list: Fixture[], tz: string) {
  const map = new Map<string, { label: string; items: Fixture[] }>();
  for (const f of list) {
    const key = localDayKey(Date.parse(f.kickoff), tz);
    const g = map.get(key) ?? { label: longDayLabel(f.kickoff, tz), items: [] };
    g.items.push(f);
    map.set(key, g);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, g]) => ({ key, ...g }));
}

/** Re-render every `ms` so countdowns and "updated 12 s ago" stay true. */
function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/* ---------------------------------- Screen ---------------------------------- */

export function FixturesScreen({
  day,
  onDayChange,
  search,
  onSearchChange,
  leagueFilter,
  onLeagueFilterChange,
  mode,
  onModeChange,
  onOpenMatch,
  onSaveMatch,
  onAddToSlip,
  savedIds = [],
  slipMatchIds = [],
}: {
  day: DayTab;
  onDayChange: (d: DayTab) => void;
  search: string;
  onSearchChange: (s: string) => void;
  /** "top" | "all" | a league id */
  leagueFilter: string;
  onLeagueFilterChange: (id: string) => void;
  mode: FixtureMode;
  onModeChange: (m: FixtureMode) => void;
  onOpenMatch: (f: Fixture) => void;
  onSaveMatch: (f: Fixture) => void;
  /** Adds the market's most-likely 1X2 outcome to the booking slip (bookable matches only). */
  onAddToSlip: (f: Fixture) => void;
  savedIds?: string[];
  /** Ids (SportyBet or canonical) of matches already on the slip. */
  slipMatchIds?: string[];
}) {
  const { fixtures, status, stale, lastUpdated, sources, liveCount, online, errorMessage, refresh } = useFixtures();
  const now = useNow(30_000);
  const tz = useMemo(() => userTimeZone(), []);
  const [heroFailed, setHeroFailed] = useState(false);
  const [spin, setSpin] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const dayList = useMemo(() => selectForDay(fixtures, day, search, now, tz), [fixtures, day, search, now, tz]);

  const leagueChips = useMemo(() => {
    const counts = new Map<string, { id: string; name: string; short: string; priority: number; n: number }>();
    for (const f of dayList) {
      const c = counts.get(f.league.id) ?? { id: f.league.id, name: f.league.name, short: f.league.short, priority: f.league.priority, n: 0 };
      c.n += 1;
      counts.set(f.league.id, c);
    }
    return [...counts.values()]
      .sort((a, b) => a.priority - b.priority || b.n - a.n || a.name.localeCompare(b.name))
      .slice(0, 16);
  }, [dayList]);

  const topCount = useMemo(() => dayList.filter((f) => f.league.priority < 100).length, [dayList]);

  // Searching looks everywhere; otherwise honour the league filter.
  const effectiveFilter = search.trim() ? "all" : leagueFilter;
  const { visible, fellBack } = useMemo(() => {
    const filtered =
      effectiveFilter === "all"
        ? dayList
        : effectiveFilter === "top"
        ? dayList.filter((f) => f.league.priority < 100)
        : dayList.filter((f) => f.league.id === effectiveFilter);
    // "Top competitions" is a preference, not a trap: when none of them are on, show
    // everything that is rather than an empty screen next to a "26 Live" badge.
    const fellBack = effectiveFilter === "top" && filtered.length === 0 && dayList.length > 0;
    return { visible: sortFor(day, fellBack ? dayList : filtered), fellBack };
  }, [dayList, effectiveFilter, day]);

  const grouped = useMemo(
    () => (day === "week" ? null : groupByLeague(visible)),
    [visible, day]
  );
  const byDay = useMemo(() => (day === "week" ? groupByDay(visible, tz) : null), [visible, day, tz]);

  const nextKickoff = useMemo(() => {
    const upcoming = fixtures
      .filter((f) => f.status === "scheduled" && Date.parse(f.kickoff) > now && f.league.priority < 100)
      .sort((a, b) => a.kickoff.localeCompare(b.kickoff));
    return upcoming[0] ?? null;
  }, [fixtures, now]);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const slipSet = useMemo(() => new Set(slipMatchIds), [slipMatchIds]);

  const renderCard = (f: Fixture) => (
    <FixtureCard
      key={f.id}
      fixture={f}
      now={now}
      saved={savedSet.has(f.id) || (!!f.sportyId && savedSet.has(f.sportyId))}
      inSlip={slipSet.has(f.id) || (!!f.sportyId && slipSet.has(f.sportyId))}
      onOpen={onOpenMatch}
      onSave={onSaveMatch}
      onAddToSlip={onAddToSlip}
    />
  );

  function renderGroup(key: string, items: Fixture[], header: React.ReactNode) {
    const isOpen = expanded[key];
    const shown = isOpen ? items : items.slice(0, GROUP_CAP);
    return (
      <section key={key} className="space-y-2.5" aria-label={typeof header === "string" ? header : undefined}>
        {header}
        {shown.map(renderCard)}
        {items.length > shown.length && (
          <button
            type="button"
            onClick={() => setExpanded((e) => ({ ...e, [key]: true }))}
            className="h-11 w-full rounded-xl border border-white/10 bg-white/[0.04] text-[12.5px] font-bold text-slate-200 cursor-pointer"
          >
            Show all {items.length} matches
          </button>
        )}
      </section>
    );
  }

  const dayCounts: Record<DayTab, number> = {
    live: liveCount,
    today: fixtures.filter((f) => dayBucket(f.kickoff, now, tz) === "today").length,
    tomorrow: fixtures.filter((f) => dayBucket(f.kickoff, now, tz) === "tomorrow").length,
    week: 0,
    results: 0,
  };
  const emptyReset = () => {
    onSearchChange("");
    onLeagueFilterChange("all");
  };

  return (
    <div className="flex flex-col pb-14">
      {/* ── Hero: stadium behind the title and controls ───────────────────── */}
      <div className="relative">
        {!heroFailed && (
          <div className="absolute inset-0 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={r2Src("/media/scraypr/art/stadium.jpg")}
              alt=""
              aria-hidden="true"
              onError={() => setHeroFailed(true)}
              className="h-full w-full object-cover"
              style={{ objectPosition: "62% 42%" }}
            />
            <div className="absolute inset-0 bg-[linear-gradient(100deg,#050A1C_4%,rgba(5,10,28,0.95)_26%,rgba(5,10,28,0.62)_55%,rgba(5,10,28,0.12)_78%,rgba(5,10,28,0.45)_100%)]" />
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent via-[#050A1C]/70 to-[#050A1C]" />
          </div>
        )}

        <div className="relative px-4 pt-[26px]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="relative flex h-12 w-10 shrink-0 items-center justify-center">
                <span className="absolute inset-x-1 top-0.5 h-2 rounded-full bg-amber-200/40 blur-[3px]" />
                <Trophy className="h-10 w-10 text-amber-400 drop-shadow-[0_3px_10px_rgba(251,191,36,0.55)]" strokeWidth={1.7} />
              </span>
              <div>
                <h1 className="text-[28px] font-extrabold leading-none tracking-tight text-white">Fixtures</h1>
                <p className="mt-1.5 text-[12.5px] font-medium text-slate-300">Live matches. Big games.</p>
              </div>
            </div>

            {liveCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  onModeChange("matches");
                  onDayChange("live");
                }}
                className="mt-2.5 inline-flex h-[40px] shrink-0 items-center gap-2 rounded-[13px] border border-red-400/55 bg-[#2A0D14]/70 px-3 text-[14px] font-bold text-white cursor-pointer"
                aria-label={`${liveCount} live ${liveCount === 1 ? "match" : "matches"} — show them`}
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-red-400" />
                </span>
                {liveCount} Live
              </button>
            ) : (
              <span className="mt-2.5 inline-flex h-[40px] shrink-0 items-center gap-1.5 rounded-[13px] border border-cyan-400/55 bg-[#061426]/70 px-3 text-[14px] font-bold text-white">
                <Calendar className="h-4 w-4 text-cyan-300" />
                {dayCounts.today} today
              </span>
            )}
          </div>

          {/* day tabs — and Tables, the league standings */}
          <div
            role="tablist"
            aria-label="View"
            className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {DAY_TABS.map((tab) => {
              const active = tab.id === "tables" ? mode === "tables" : mode === "matches" && day === tab.id;
              const Icon = tab.icon;
              const n = tab.id === "tables" ? 0 : dayCounts[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (tab.id === "tables") {
                      onModeChange("tables");
                    } else {
                      onModeChange("matches");
                      onDayChange(tab.id);
                    }
                  }}
                  className={`inline-flex h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-[17px] border px-4 text-[14px] font-semibold cursor-pointer transition-colors ${
                    active ? PILL_ACTIVE : PILL_IDLE
                  }`}
                >
                  <Icon className={`h-[17px] w-[17px] ${tab.id === "live" && n > 0 && !active ? "text-red-400" : active ? "text-white" : "text-slate-300"}`} />
                  {tab.label}
                  {tab.id === "live" && n > 0 && (
                    <span className="rounded-full bg-red-500 px-1.5 py-px text-[10.5px] font-extrabold leading-none text-white">{n}</span>
                  )}
                </button>
              );
            })}
          </div>

          {mode === "matches" && (
            <>

              {/* search */}
              <label className="mt-3 flex h-[46px] items-center gap-3 rounded-[17px] border border-white/[0.08] bg-[#081228]/85 px-4">
                <Search className="h-[19px] w-[19px] shrink-0 text-slate-400" />
                <input
                  type="text"
                  inputMode="search"
                  placeholder="Search team, league or stadium…"
                  aria-label="Search fixtures"
                  value={search}
                  onChange={(e) => onSearchChange(e.target.value)}
                  className="w-full bg-transparent text-[14.5px] text-white placeholder:text-slate-400 focus:outline-none"
                />
                {search && (
                  <button type="button" aria-label="Clear search" onClick={() => onSearchChange("")} className="shrink-0 cursor-pointer text-slate-400">
                    <X className="h-4 w-4" />
                  </button>
                )}
              </label>

              {/* league filter */}
              <div
                role="group"
                aria-label="Competition filter"
                className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {(
                  [
                    { id: "top", label: "Top competitions", n: topCount, icon: <Trophy className="h-3.5 w-3.5" /> },
                    { id: "all", label: "All", n: dayList.length, icon: <LayoutGrid className="h-3.5 w-3.5" /> },
                  ] as const
                ).map((c) => {
                  const active = !search.trim() && leagueFilter === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onLeagueFilterChange(c.id)}
                      className={`inline-flex h-[44px] shrink-0 items-center gap-1.5 rounded-full border pl-3 pr-3.5 text-[12.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        active ? PILL_ACTIVE : PILL_IDLE
                      }`}
                    >
                      {c.icon}
                      {c.label}
                      <span className="text-[11px] opacity-70 tabular-nums">{c.n}</span>
                    </button>
                  );
                })}
                {leagueChips.map((l) => {
                  const active = !search.trim() && leagueFilter === l.id;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onLeagueFilterChange(active ? "top" : l.id)}
                      className={`inline-flex h-[44px] shrink-0 items-center gap-1.5 rounded-full border pl-1.5 pr-3 text-[12.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        active ? PILL_ACTIVE : PILL_IDLE
                      }`}
                    >
                      <LeagueMark leagueId={l.id} size={24} />
                      {l.short.length > 18 ? l.name : l.short}
                      <span className="text-[11px] opacity-70 tabular-nums">{l.n}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* ── Body ─────────────────────────────────────────────────────────── */}
      <div className="mt-3 space-y-3 px-4">
        {mode === "tables" ? (
          <StandingsView />
        ) : (
          <>
            {/* live status line */}
            <div className="flex items-center justify-between gap-2 text-[11.5px] text-slate-400">
              <span className="flex min-w-0 items-center gap-1.5" aria-live="polite">
                {!online ? (
                  <>
                    <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="truncate text-amber-200">Offline — showing the last update</span>
                  </>
                ) : stale ? (
                  <>
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    <span className="truncate text-amber-200">Reconnecting… last update {agoText(lastUpdated, now)}</span>
                  </>
                ) : (
                  <>
                    <span className="relative flex h-1.5 w-1.5 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    </span>
                    <span className="truncate">
                      Live · updated {agoText(lastUpdated, now)} · times in {zoneLabel(tz)}
                    </span>
                  </>
                )}
              </span>
              <button
                type="button"
                aria-label="Refresh fixtures"
                onClick={() => {
                  setSpin(true);
                  refresh();
                  setTimeout(() => setSpin(false), 1200);
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-200 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${spin ? "animate-spin" : ""}`} />
              </button>
            </div>

            {sources && !sources.espn.ok && (
              <p className="rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-[11.5px] text-amber-100">
                Live scores are limited right now — showing the bookmaker&apos;s schedule only.
              </p>
            )}
            {sources && !sources.sportybet.ok && (
              <p className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11.5px] text-slate-300">
                Bookmaker prices are temporarily unavailable, so percentages and &ldquo;Add to slip&rdquo; are paused.
              </p>
            )}

            {fellBack && status === "ready" && (
              <p className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11.5px] text-slate-300">
                No top-competition matches {day === "live" ? "in play" : "in this view"} — showing all {visible.length}.
              </p>
            )}

            {status === "loading" && (
              <div className="space-y-2.5" aria-busy="true" aria-label="Loading fixtures">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-[112px] animate-pulse rounded-[22px] border border-white/[0.06] bg-white/[0.04]" />
                ))}
              </div>
            )}

            {status === "error" && (
              <div className="space-y-3 rounded-[22px] border border-white/[0.08] bg-[#081228]/85 p-6 text-center">
                <p className="text-[13px] font-semibold text-white">Couldn&apos;t load fixtures</p>
                <p className="text-[12px] text-slate-300">{errorMessage ?? "Check your connection and try again."}</p>
                <button
                  type="button"
                  onClick={refresh}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-4 text-[12.5px] font-bold text-cyan-200 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Try again
                </button>
              </div>
            )}

            {status === "ready" && visible.length === 0 && (
              <div className="space-y-2.5 rounded-[22px] border border-white/[0.08] bg-[#081228]/85 p-6 text-center">
                {day === "live" ? (
                  <>
                    <p className="text-[13.5px] font-semibold text-white">No live matches right now</p>
                    {nextKickoff ? (
                      <p className="text-[12px] text-slate-300">
                        Next kick-off: <span className="font-semibold text-white">{nextKickoff.home.short} v {nextKickoff.away.short}</span> at{" "}
                        {kickoffTime(nextKickoff.kickoff, tz)}.
                      </p>
                    ) : (
                      <p className="text-[12px] text-slate-300">New matches appear here the moment they kick off.</p>
                    )}
                    <button
                      type="button"
                      onClick={() => onDayChange("today")}
                      className="mt-1 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-4 py-2.5 text-[12.5px] font-bold text-cyan-200 cursor-pointer"
                    >
                      See today&apos;s fixtures
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-[13px] text-slate-300">
                      {search.trim()
                        ? `No matches found for “${search.trim()}”.`
                        : leagueFilter === "top" && dayList.length > 0
                        ? "No top-competition matches in this view."
                        : "No matches in this view."}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {search.trim() && day !== "week" && (
                        <button
                          type="button"
                          onClick={() => onDayChange("week")}
                          className="min-h-[44px] rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-4 py-2.5 text-[12.5px] font-bold text-cyan-200 cursor-pointer"
                        >
                          Search the whole week
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={emptyReset}
                        className="min-h-[44px] rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-[12.5px] font-bold text-slate-200 cursor-pointer"
                      >
                        {dayList.length > 0 && !search.trim() ? `Show all ${dayList.length} matches` : "Clear filters"}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {status === "ready" &&
              grouped?.map((g, i) => (
                <React.Fragment key={`${day}:${g.league.id}`}>
                  {renderGroup(
                    `${day}:${g.league.id}`,
                    g.items,
                    <h2 className="flex items-center gap-2 pt-1 text-[13px] font-extrabold uppercase tracking-wide text-[#38D6F5]">
                      <LeagueMark leagueId={g.league.id} size={22} />
                      <span className="min-w-0 truncate">{g.league.name}</span>
                      <span className="text-[11px] font-semibold text-slate-500">{g.items.length}</span>
                    </h2>
                  )}
                  {i === 0 && <TelegramCard variant="banner" />}
                </React.Fragment>
              ))}

            {status === "ready" &&
              byDay?.map((g, i) => (
                <React.Fragment key={`week:${g.key}`}>
                  {renderGroup(
                    `week:${g.key}`,
                    g.items,
                    <h2 className="pt-1 text-[13px] font-extrabold uppercase tracking-wide text-[#38D6F5]">
                      {g.label}
                      <span className="ml-2 text-[11px] font-semibold text-slate-500">{g.items.length}</span>
                    </h2>
                  )}
                  {i === 0 && <TelegramCard variant="banner" />}
                </React.Fragment>
              ))}

            {status === "ready" && visible.length === 0 && <TelegramCard variant="banner" />}

            <p className="px-1 pb-1 text-[10.5px] leading-snug text-slate-500">
              Schedules and scores come from live football data feeds; prices from SportyBet. Percentages are the
              bookmaker&apos;s own prices with its margin removed — estimates, not guarantees. 18+ only. Club crests
              belong to their clubs and are shown for identification only.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
