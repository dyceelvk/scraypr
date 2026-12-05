"use client";

/**
 * League tables — live from the data feed.
 * Pick a competition, see the real table with qualification / relegation zones.
 */

import React, { useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import type { StandingsResponse, StandingsRow } from "@/lib/football/types";
import { TABLE_LEAGUES } from "@/lib/football/table-leagues";
import { TeamLogo } from "./TeamLogo";

type Result = { status: "ready"; data: StandingsResponse } | { status: "error"; message: string };

/** Zone colour from the feed's own qualification note. */
function zoneClass(note: string | null): string {
  if (!note) return "border-l-transparent";
  if (/champions league|libertadores|knockout|promotion|title|champion/i.test(note)) return "border-l-sky-400";
  if (/europa/i.test(note)) return "border-l-orange-400";
  if (/conference|sudamericana|qualif|playoff|play-off/i.test(note)) return "border-l-emerald-400";
  if (/relegat/i.test(note)) return "border-l-red-500";
  return "border-l-slate-500";
}

function Row({ r }: { r: StandingsRow }) {
  return (
    <tr className={`border-l-[3px] ${zoneClass(r.note)} border-b border-white/[0.05]`}>
      <td className="w-7 py-2 pl-2 text-[12px] font-bold tabular-nums text-slate-300">{r.position}</td>
      <td className="py-2 pr-1">
        <span className="flex min-w-0 items-center gap-2">
          <TeamLogo team={{ logo: r.team.logo, abbr: r.team.abbr, name: r.team.name }} size={22} />
          <span className="truncate text-[13px] font-semibold text-white">{r.team.short}</span>
        </span>
      </td>
      <td className="w-7 py-2 text-center text-[12px] tabular-nums text-slate-300">{r.played}</td>
      <td className="w-7 py-2 text-center text-[12px] tabular-nums text-slate-400">{r.won}</td>
      <td className="w-7 py-2 text-center text-[12px] tabular-nums text-slate-400">{r.drawn}</td>
      <td className="w-7 py-2 text-center text-[12px] tabular-nums text-slate-400">{r.lost}</td>
      <td className="w-9 py-2 text-center text-[12px] tabular-nums text-slate-300">
        {r.goalDiff > 0 ? `+${r.goalDiff}` : r.goalDiff}
      </td>
      <td className="w-9 py-2 pr-2 text-center text-[13px] font-extrabold tabular-nums text-white">{r.points}</td>
    </tr>
  );
}

export function StandingsView() {
  const [leagueId, setLeagueId] = useState(TABLE_LEAGUES[0].id);
  // Results are keyed by league, so "loading" is simply "no result for this league yet".
  const [results, setResults] = useState<Record<string, Result>>({});
  const [reloadKey, setReloadKey] = useState(0);
  const current = results[leagueId];

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/api/standings/${leagueId}`, { cache: "no-store" });
        const data = (await res.json()) as StandingsResponse & { error?: string };
        if (!res.ok || !data.ok) throw new Error(data.error || "The league table is unavailable right now.");
        if (!cancelled) setResults((r) => ({ ...r, [leagueId]: { status: "ready", data } }));
      } catch (error) {
        if (!cancelled) {
          setResults((r) => ({
            ...r,
            [leagueId]: {
              status: "error",
              message: error instanceof Error ? error.message : "The league table is unavailable right now.",
            },
          }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [leagueId, reloadKey]);

  const notes = current?.status === "ready"
    ? Array.from(
        new Set(current.data.groups.flatMap((g) => g.rows.map((r) => r.note)).filter((n): n is string => !!n))
      )
    : [];

  return (
    <div className="space-y-3">
      <div
        role="tablist"
        aria-label="Competition"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {TABLE_LEAGUES.map((l) => {
          const active = l.id === leagueId;
          return (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setLeagueId(l.id)}
              className={`h-[40px] shrink-0 rounded-full border px-3.5 text-[12.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? "border-[var(--sf-accent)]/60 bg-[linear-gradient(135deg,var(--sf-accent)_0%,var(--sf-accent)_55%,var(--sf-accent)_100%)] text-white"
                  : "border-white/[0.08] bg-[var(--sf-panel)]/85 text-slate-200 hover:border-white/20"
              }`}
            >
              {l.label}
            </button>
          );
        })}
      </div>

      {!current && (
        <div className="flex items-center justify-center gap-2 rounded-[22px] border border-white/[0.08] bg-[var(--sf-panel)]/85 p-8 text-[13px] text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading table…
        </div>
      )}

      {current?.status === "error" && (
        <div className="space-y-3 rounded-[22px] border border-white/[0.08] bg-[var(--sf-panel)]/85 p-6 text-center">
          <p className="text-[13px] text-slate-300">{current.message}</p>
          <button
            type="button"
            onClick={() => {
              setResults((r) => {
                const next = { ...r };
                delete next[leagueId];
                return next;
              });
              setReloadKey((k) => k + 1);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-4 text-[12.5px] font-bold text-cyan-200 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Try again
          </button>
        </div>
      )}

      {current?.status === "ready" &&
        current.data.groups.map((g) => (
          <section
            key={g.name ?? "table"}
            className="overflow-hidden rounded-[22px] border border-white/[0.08] bg-[var(--sf-panel)]/85"
          >
            <div className="flex items-baseline justify-between px-3.5 pt-3 pb-1">
              <h3 className="text-[13px] font-extrabold text-white">{g.name ?? current.data.league.name}</h3>
              {current.data.season && <span className="text-[11px] text-slate-400">Season {current.data.season}</span>}
            </div>
            <table className="w-full table-fixed">
              <thead>
                <tr className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                  <th className="w-7 py-1.5 pl-2 text-left">#</th>
                  <th className="py-1.5 text-left">Team</th>
                  <th className="w-7 py-1.5 text-center">P</th>
                  <th className="w-7 py-1.5 text-center">W</th>
                  <th className="w-7 py-1.5 text-center">D</th>
                  <th className="w-7 py-1.5 text-center">L</th>
                  <th className="w-9 py-1.5 text-center">GD</th>
                  <th className="w-9 py-1.5 pr-2 text-center">Pts</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((r) => (
                  <Row key={r.team.id || r.team.name} r={r} />
                ))}
              </tbody>
            </table>
          </section>
        ))}

      {notes.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-[11px] text-slate-400">
          {notes.map((n) => (
            <li key={n} className="inline-flex items-center gap-1.5">
              <span className={`h-3 w-[3px] rounded-full border-l-[3px] ${zoneClass(n)}`} />
              {n}
            </li>
          ))}
        </ul>
      )}
      <p className="px-1 text-[10.5px] leading-snug text-slate-500">
        Tables update as results come in. Club crests belong to their clubs and are shown for identification only.
      </p>
    </div>
  );
}
