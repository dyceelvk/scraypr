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
import { Bookmark, ChevronRight, Plus } from "lucide-react";
import { BallIcon } from "./BallIcon";
import type { Fixture, FixtureEvent } from "@/lib/football/types";
import { countdown, dayLabel, hasStarted, kickoffTime } from "@/lib/football/client";
import { StatusChip } from "./StatusChip";
import { TeamLogo } from "./TeamLogo";

function EventMark({ kind }: { kind: FixtureEvent["kind"] }) {
  if (kind === "yellow") return <span aria-label="Yellow card" className="inline-block h-3 w-2 rounded-[2px] bg-yellow-400" />;
  if (kind === "red") return <span aria-label="Red card" className="inline-block h-3 w-2 rounded-[2px] bg-red-500" />;
  return <BallIcon className="h-3.5 w-3.5 text-emerald-300" />;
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
    <div className="flex items-center gap-2 min-w-0">
      <TeamLogo team={t} size={24} />
      <span className={`min-w-0 flex-1 truncate text-[13px] font-bold leading-tight ${dim ? "text-slate-400" : "text-white"}`}>
        {t.short}
      </span>
      {started && (
        <span
          className={`w-6 shrink-0 text-right text-[16px] font-extrabold tabular-nums leading-none ${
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
        className="group relative w-full overflow-hidden rounded-xl border border-[var(--sf-line)] bg-[var(--sf-panel)] px-3 py-2.5 text-left transition-colors hover:border-[var(--sf-line2)] cursor-pointer"
      >

        <div className="flex items-stretch gap-3">
          {/* time / status */}
          <div className="flex w-[60px] shrink-0 flex-col items-center justify-center gap-1 border-r border-[var(--sf-line)] pr-3 text-center">
            {f.status === "scheduled" ? (
              <>
                <span className="text-[15px] font-semibold leading-none text-[var(--sf-ink)] tabular-nums">
                  {kickoffTime(f.kickoff)}
                </span>
                <span className="font-mono text-[9.5px] font-medium uppercase leading-tight tracking-[0.08em] text-[var(--sf-quiet)]">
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
          <ChevronRight className="h-[16px] w-[16px] shrink-0 self-center text-[var(--sf-quiet)] transition-colors group-hover:text-[var(--sf-ink)]" />
        </div>

        {/* what happened / what the market thinks */}
        {started && recent.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--sf-line)] pt-2 text-[11.5px] text-[var(--sf-body)]">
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
          <div className="mt-2 border-t border-[var(--sf-line)] pt-2">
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
                        ? "bg-[var(--sf-accent-wash)] text-[var(--sf-ink)] ring-1 ring-inset ring-[var(--sf-accent-line)]"
                        : "bg-[var(--sf-field)] text-[var(--sf-muted)]"
                    }`}
                  >
                    <span className="mr-1 font-mono text-[9.5px] font-medium uppercase text-[var(--sf-quiet)]">{label}</span>
                    {pct}%
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--sf-muted)]">Bookmaker prices open closer to kick-off.</p>
            )}
          </div>
        )}
      </button>

      {/* actions — every one does something */}
      <div className="mt-1 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onOpen(f)}
          className="flex h-[36px] flex-1 items-center justify-center rounded-lg border border-[var(--sf-line)] bg-transparent text-[11.5px] font-semibold text-[var(--sf-body)] transition-colors hover:border-[var(--sf-line2)] hover:text-[var(--sf-ink)] cursor-pointer"
        >
          Match details
        </button>
        {f.bookable ? (
          <button
            type="button"
            onClick={() => onAddToSlip(f)}
            aria-pressed={inSlip}
            className={`flex h-[36px] flex-1 items-center justify-center gap-1 rounded-lg border text-[11.5px] font-semibold cursor-pointer ${
              inSlip
                ? "border-[var(--sf-line2)] bg-[var(--sf-raise)] text-[var(--sf-ink)]"
                : "border-[var(--sf-line2)] bg-[var(--sf-raise)] text-[var(--sf-ink)] hover:bg-[var(--sf-panel)]"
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
          className={`flex h-[36px] w-[42px] items-center justify-center rounded-lg border border-[var(--sf-line)] cursor-pointer ${
            saved
              ? "border-amber-300/45 bg-amber-400/20 text-amber-200"
              : "border-[var(--sf-line)] bg-[var(--sf-panel)] text-slate-300"
          }`}
        >
          <Bookmark className="h-4 w-4" fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
    </div>
  );
}
