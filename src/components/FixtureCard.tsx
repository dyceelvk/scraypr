"use client";

/**
 * One match, as a scoreboard card.
 *
 *   left     kick-off time (+ countdown) · LIVE minute · HT · FT
 *   middle   the two teams stacked, crest · name · score
 *   bottom   upcoming → bookmaker-implied 1 / X / 2 chances (or "prices not open")
 *            live/finished → the goals and cards so far
 *   actions  analysis · add to slip (only when it can really be booked) · save
 *
 * Everything shown is a real figure from the live feed.
 */

import React from "react";
import { Bookmark, ChevronRight, Goal, Plus } from "lucide-react";
import type { Fixture, FixtureEvent } from "@/lib/football/types";
import { countdown, dayLabel, hasStarted, kickoffTime } from "@/lib/football/client";
import { StatusChip } from "./StatusChip";
import { TeamLogo } from "./TeamLogo";

function EventMark({ kind }: { kind: FixtureEvent["kind"] }) {
  if (kind === "yellow") return <span aria-label="Yellow card" className="inline-block h-3 w-2 rounded-[2px] bg-yellow-400" />;
  if (kind === "red") return <span aria-label="Red card" className="inline-block h-3 w-2 rounded-[2px] bg-red-500" />;
  return <Goal aria-label={kind === "own-goal" ? "Own goal" : "Goal"} className="h-3.5 w-3.5 text-emerald-300" />;
}

function TeamRow({
  fixture,
  side,
  dim,
}: {
  fixture: Fixture;
  side: "home" | "away";
  dim: boolean;
}) {
  const t = fixture[side];
  const started = hasStarted(fixture);
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <TeamLogo team={t} size={28} />
      <span className={`min-w-0 flex-1 truncate text-[14.5px] font-bold leading-tight ${dim ? "text-slate-400" : "text-white"}`}>
        {t.short}
      </span>
      {started && (
        <span
          className={`w-7 shrink-0 text-right text-[18px] font-extrabold tabular-nums leading-none ${
            dim ? "text-slate-400" : "text-white"
          }`}
        >
          {t.score ?? 0}
        </span>
      )}
    </div>
  );
}

export function FixtureCard({
  fixture: f,
  now,
  saved,
  inSlip,
  onOpen,
  onSave,
  onAddToSlip,
}: {
  fixture: Fixture;
  now: number;
  saved: boolean;
  inSlip: boolean;
  onOpen: (f: Fixture) => void;
  onSave: (f: Fixture) => void;
  onAddToSlip: (f: Fixture) => void;
}) {
  const started = hasStarted(f);
  const finished = f.status === "finished";
  const homeWon = finished && (f.home.score ?? 0) > (f.away.score ?? 0);
  const awayWon = finished && (f.away.score ?? 0) > (f.home.score ?? 0);
  const eta = countdown(f, now);
  const fc = f.forecast;
  const top = fc ? Math.max(fc.home, fc.draw, fc.away) : 0;
  const recent = f.events.slice(-3);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onOpen(f)}
        aria-label={`${f.home.name} versus ${f.away.name} — open match details`}
        className="group relative w-full overflow-hidden rounded-[22px] border border-cyan-300/25 bg-[linear-gradient(112deg,#0B1F3E_0%,#0A1730_42%,#0A1229_100%)] px-3 py-2.5 text-left shadow-[0_10px_26px_rgba(2,6,23,0.6)] transition-colors hover:border-cyan-300/50 cursor-pointer"
      >
        <span className="pointer-events-none absolute left-0 top-3 bottom-3 w-[2.5px] rounded-full bg-gradient-to-b from-cyan-300 to-blue-600" />

        <div className="flex items-stretch gap-3">
          {/* time / status */}
          <div className="flex w-[58px] shrink-0 flex-col items-center justify-center gap-1 border-r border-white/10 pr-3 text-center">
            {f.status === "scheduled" ? (
              <>
                <span className="text-[16px] font-extrabold leading-none text-white tabular-nums">
                  {kickoffTime(f.kickoff)}
                </span>
                <span className="text-[10px] font-semibold leading-tight text-cyan-300">
                  {eta ?? dayLabel(f.kickoff)}
                </span>
              </>
            ) : (
              <StatusChip fixture={f} />
            )}
          </div>

          {/* teams */}
          <div className="min-w-0 flex-1 space-y-2">
            <TeamRow fixture={f} side="home" dim={awayWon} />
            <TeamRow fixture={f} side="away" dim={homeWon} />
          </div>
          <ChevronRight className="h-[18px] w-[18px] shrink-0 self-center text-slate-400 transition-colors group-hover:text-cyan-300" />
        </div>

        {/* what happened / what the market thinks */}
        {started && recent.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-2 text-[11.5px] text-slate-300">
            {recent.map((e, i) => (
              <span key={`${e.minute}-${e.player}-${i}`} className="inline-flex items-center gap-1">
                <EventMark kind={e.kind} />
                <span className="tabular-nums text-slate-400">{e.minute}</span>
                <span className="font-semibold text-slate-100">{e.player || (e.side === "home" ? f.home.short : f.away.short)}</span>
              </span>
            ))}
          </div>
        )}
        {f.status === "scheduled" && (
          <div className="mt-2 border-t border-white/10 pt-2">
            {fc ? (
              <div className="grid grid-cols-3 gap-1.5 text-center" aria-label="Bookmaker-implied chances">
                {(
                  [
                    ["1", fc.home],
                    ["X", fc.draw],
                    ["2", fc.away],
                  ] as const
                ).map(([label, pct]) => (
                  <span
                    key={label}
                    className={`rounded-lg py-1 text-[12px] font-bold tabular-nums ${
                      pct === top
                        ? "bg-cyan-400/20 text-cyan-100 ring-1 ring-cyan-300/50"
                        : "bg-white/[0.04] text-slate-300"
                    }`}
                  >
                    <span className="mr-1 text-[10px] font-semibold text-slate-400">{label}</span>
                    {pct}%
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">Bookmaker prices open closer to kick-off.</p>
            )}
          </div>
        )}
      </button>

      {/* actions — every one does something */}
      <div className="mt-1 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onOpen(f)}
          className="flex h-[38px] flex-1 items-center justify-center rounded-lg border border-cyan-400/30 bg-[#12213F] text-[11.5px] font-bold text-cyan-200 cursor-pointer"
        >
          Match details
        </button>
        {f.bookable ? (
          <button
            type="button"
            onClick={() => onAddToSlip(f)}
            aria-pressed={inSlip}
            className={`flex h-[38px] flex-1 items-center justify-center gap-1 rounded-lg border text-[11.5px] font-bold cursor-pointer ${
              inSlip
                ? "border-emerald-400/45 bg-emerald-500/20 text-emerald-200"
                : "border-[#26365F] bg-[#12213F] text-slate-200"
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            {inSlip ? "In slip" : "Add to slip"}
          </button>
        ) : (
          <span
            className="flex h-[38px] flex-1 items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.03] px-1 text-center text-[10.5px] font-semibold leading-tight text-slate-500"
            title="This match is not on the bookmaker's board right now, so it cannot be added to a booking slip."
          >
            {started ? "Betting closed" : "No prices yet"}
          </span>
        )}
        <button
          type="button"
          onClick={() => onSave(f)}
          aria-pressed={saved}
          aria-label={saved ? "Remove from saved matches" : "Save match"}
          className={`flex h-[38px] w-[44px] items-center justify-center rounded-lg border cursor-pointer ${
            saved
              ? "border-amber-300/45 bg-amber-400/20 text-amber-200"
              : "border-[#26365F] bg-[#12213F] text-slate-300"
          }`}
        >
          <Bookmark className="h-4 w-4" fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
    </div>
  );
}
