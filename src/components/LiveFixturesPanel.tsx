"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  Loader2,
  Radio,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import {
  SelectionMarketId,
  formatOdds,
} from "@/lib/booking-slip";
import { LiveLegMeta } from "@/lib/use-booking-slip";
import { TeamCrest } from "./SportykitGraphics";

interface LiveOffer {
  market: string;
  label: string;
  odds: number;
  eventId: string;
  marketId: string;
  specifier: string | null;
  outcomeId: string;
}

interface LiveMatch {
  id: string;
  eventId: string;
  leagueName: string;
  homeTeam: string;
  awayTeam: string;
  kickoff: number;
  kickoffLabel: string;
  offers: LiveOffer[];
  live: boolean;
}

/** The markets Sportykit shows on a match, in display order. */
const MARKET_ORDER: SelectionMarketId[] = [
  "HOME_WIN",
  "DRAW",
  "AWAY_WIN",
  "OVER_2_5",
  "UNDER_2_5",
  "BTTS_YES",
  "BTTS_NO",
];

const SHORT: Record<string, string> = {
  HOME_WIN: "1",
  DRAW: "X",
  AWAY_WIN: "2",
  OVER_2_5: "O2.5",
  UNDER_2_5: "U2.5",
  BTTS_YES: "BTTS Y",
  BTTS_NO: "BTTS N",
};

function crestFor(name: string): string {
  // TeamCrest falls back gracefully for unknown codes; derive a 3-letter code.
  return name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "TBD";
}

export function LiveFixturesPanel({
  selected,
  onSelect,
  showToast,
}: {
  /** Currently selected markets, keyed by live event id. */
  selected: Record<string, SelectionMarketId>;
  onSelect: (meta: LiveLegMeta, market: SelectionMarketId) => void;
  showToast: (message: string) => void;
}) {
  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [source, setSource] = useState<"live" | "unavailable" | "loading">("loading");
  const [reason, setReason] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [league, setLeague] = useState("all");

  const load = useCallback(
    async (force = false) => {
      setRefreshing(true);
      try {
        const res = await fetch(
          `/api/live-fixtures${force ? "?refresh=1" : ""}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (data.source === "live" && Array.isArray(data.matches)) {
          setMatches(data.matches);
          setSource("live");
          setReason(null);
          setFetchedAt(data.fetchedAt ?? null);
        } else {
          setMatches([]);
          setSource("unavailable");
          setReason(data.reason ?? "Live odds are unavailable right now.");
        }
      } catch {
        setMatches([]);
        setSource("unavailable");
        setReason("Could not reach the live odds service.");
      } finally {
        setRefreshing(false);
      }
    },
    []
  );

  // Initial fetch. `load` sets state only after its first await, so this never
  // triggers the synchronous setState-in-effect cascade.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await load(false);
      if (cancelled) return;
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const leagues = useMemo(() => {
    const seen = new Set<string>();
    matches.forEach((m) => seen.add(m.leagueName));
    return Array.from(seen).sort();
  }, [matches]);

  const visible = useMemo(
    () =>
      league === "all"
        ? matches
        : matches.filter((m) => m.leagueName === league),
    [matches, league]
  );

  if (source === "loading") {
    return (
      <div className="scraypr-glass-card rounded-2xl p-6 flex flex-col items-center gap-2">
        <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
        <p className="text-xs text-slate-300">Loading live SportyBet odds…</p>
      </div>
    );
  }

  if (source === "unavailable") {
    return (
      <div className="scraypr-glass-card rounded-2xl p-4 space-y-2.5 border border-amber-400/40">
        <div className="flex items-start gap-2">
          <WifiOff className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-bold text-white">Live odds are offline</p>
            <p className="text-[11px] text-slate-300 leading-relaxed mt-0.5">
              {reason} Booking codes need live selections, so they are paused
              until the feed returns. You can still build a slip from the model
              data in the Build tab.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          className="w-full py-2 rounded-xl bg-[var(--sf-raise)] border border-blue-400/30 text-[11px] font-bold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Live status bar */}
      <div className="flex items-center justify-between p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-400/30">
        <div className="flex items-center gap-1.5">
          <span className="relative flex w-2 h-2">
            <span className="absolute inline-flex w-full h-full rounded-full bg-emerald-400 opacity-75 animate-ping" />
            <span className="relative inline-flex w-2 h-2 rounded-full bg-emerald-400" />
          </span>
          <span className="text-[11px] font-bold text-emerald-200">
            Live · SportyBet
          </span>
          <span className="text-[10px] text-emerald-300/70">
            {matches.length} fixtures
          </span>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={refreshing}
          className="flex items-center gap-1 text-[10px] font-bold text-emerald-200 hover:text-white cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* League filter */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setLeague("all")}
          className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
            league === "all"
              ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50"
              : "bg-[var(--sf-panel)] text-slate-400"
          }`}
        >
          All
        </button>
        {leagues.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setLeague(name)}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
              league === name
                ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50"
                : "bg-[var(--sf-panel)] text-slate-400"
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      {/* Fixtures */}
      <div className="space-y-2">
        {visible.map((match) => {
          const activeMarket = selected[match.eventId];
          const isOpen = expanded === match.eventId || !!activeMarket;
          return (
            <div
              key={match.eventId}
              className={`rounded-2xl p-3 space-y-2 transition-all ${
                activeMarket
                  ? "scraypr-glass-card border-cyan-400/55"
                  : "scraypr-glass-card hover:border-cyan-400/35"
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setExpanded(expanded === match.eventId ? null : match.eventId)
                }
                className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <TeamCrest code={crestFor(match.homeTeam)} size={24} />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider truncate">
                      {match.leagueName} • {match.kickoffLabel}
                    </div>
                    <div className="text-xs font-extrabold text-white truncate">
                      {match.homeTeam} vs {match.awayTeam}
                    </div>
                  </div>
                  <TeamCrest code={crestFor(match.awayTeam)} size={24} />
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {match.live && (
                    <span className="px-1.5 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/40 text-[8px] font-bold text-rose-200">
                      LIVE
                    </span>
                  )}
                  {activeMarket && (
                    <span className="px-1.5 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/40 text-[9px] font-bold text-cyan-200">
                      ADDED
                    </span>
                  )}
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </div>
              </button>

              {isOpen && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-3 gap-1.5">
                    {MARKET_ORDER.filter((m) =>
                      ["HOME_WIN", "DRAW", "AWAY_WIN"].includes(m)
                    ).map((market) => (
                      <LiveChip
                        key={market}
                        match={match}
                        market={market}
                        selected={activeMarket === market}
                        onSelect={onSelect}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MARKET_ORDER.filter((m) =>
                      ["OVER_2_5", "UNDER_2_5"].includes(m)
                    ).map((market) => (
                      <LiveChip
                        key={market}
                        match={match}
                        market={market}
                        selected={activeMarket === market}
                        onSelect={onSelect}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {MARKET_ORDER.filter((m) =>
                      ["BTTS_YES", "BTTS_NO"].includes(m)
                    ).map((market) => (
                      <LiveChip
                        key={market}
                        match={match}
                        market={market}
                        selected={activeMarket === market}
                        onSelect={onSelect}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {fetchedAt && (
        <p className="text-[9px] text-slate-500 text-center flex items-center justify-center gap-1">
          <Radio className="w-2.5 h-2.5" />
          Odds from SportyBet, refreshed {new Date(fetchedAt).toLocaleTimeString()}
        </p>
      )}
    </div>
  );
}

function LiveChip({
  match,
  market,
  selected,
  onSelect,
}: {
  match: LiveMatch;
  market: SelectionMarketId;
  selected: boolean;
  onSelect: (meta: LiveLegMeta, market: SelectionMarketId) => void;
}) {
  const offer = match.offers.find((o) => o.market === market);
  const available = !!offer;

  return (
    <button
      type="button"
      disabled={!available}
      onClick={() => {
        if (!offer) return;
        onSelect(
          {
            eventId: offer.eventId,
            marketId: offer.marketId,
            specifier: offer.specifier,
            outcomeId: offer.outcomeId,
            homeTeam: match.homeTeam,
            awayTeam: match.awayTeam,
            leagueName: match.leagueName,
            kickoffLabel: match.kickoffLabel,
            odds: offer.odds,
            marketLabel: offer.label,
          },
          market
        );
      }}
      className={`px-2 py-2 rounded-xl text-center border transition-all ${
        selected
          ? "bg-gradient-to-b from-cyan-500/40 to-blue-600/30 border-cyan-400/70 shadow-[0_0_12px_rgba(34,211,238,0.3)]"
          : available
          ? "bg-[var(--sf-panel)] border-white/10 hover:border-cyan-400/40 cursor-pointer"
          : "bg-[var(--sf-panel)] border-white/5 opacity-40 cursor-not-allowed"
      }`}
    >
      <div
        className={`text-[10px] font-bold truncate ${
          selected ? "text-white" : "text-slate-300"
        }`}
      >
        {SHORT[market] ?? market}
      </div>
      <div className="text-xs font-extrabold text-white">
        {offer ? formatOdds(offer.odds) : "—"}
      </div>
    </button>
  );
}
