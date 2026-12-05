"use client";

import React, { useCallback, useRef, useState } from "react";
import { AlertCircle, Check, Loader2, Radar, RotateCcw, Undo2 } from "lucide-react";
import { useFixtures } from "@/lib/use-fixtures";
import { bookableLeg } from "@/lib/football/slip";
import type { SelectionMarketId } from "@/lib/booking-slip";
import type { BookingSlipController } from "@/lib/use-booking-slip";
import { track } from "@/lib/use-tracking";

/**
 * "Predict for me" — the button that makes Sportykit do the reading.
 *
 * Pressing it starts a real research pass on the server (see
 * /api/predict-for-me): the board is read, every market is priced, each
 * shortlisted club's results, table position, head-to-head, line-up and squad
 * notes are pulled, and only what clears a confidence floor survives. The events
 * come back as they happen and the panel below renders those same events — the
 * picture is the work, not a loop played over it.
 *
 * The one thing the client adds is pacing: a stage stays on screen for roughly a
 * second and a half so a person can read what was looked at. It never invents a
 * stage the server did not send.
 */

interface StageRow {
  id: string;
  label: string;
  state: "run" | "done";
  note?: string;
}

interface Pick {
  matchId: string;
  market: SelectionMarketId;
  marketLabel: string;
  home: string;
  away: string;
  league: string;
  kickoff: string;
  odds: number | null;
  probability: number;
  score: number;
  why: string;
  notes: string[];
  formation: string | null;
}

const STAGE_DWELL = 1300;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function PredictForMe({
  slip,
  showToast,
}: {
  slip: BookingSlipController;
  showToast: (message: string) => void;
}) {
  const { byId } = useFixtures();
  const [phase, setPhase] = useState<"idle" | "working" | "done" | "error">("idle");
  const [stages, setStages] = useState<StageRow[]>([]);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [applied, setApplied] = useState<string[]>([]);
  const [combined, setCombined] = useState<{ odds: number; chance: number } | null>(null);
  const running = useRef(false);
  const ticker = useRef<ReturnType<typeof setInterval> | null>(null);

  const applyPicks = useCallback(
    (incoming: Pick[]) => {
      const placed: string[] = [];
      for (const pick of incoming) {
        const fixture = byId(pick.matchId);
        if (!fixture) continue;
        const leg = bookableLeg(fixture, pick.market);
        if (!leg) continue;
        slip.selectLiveMarket(leg, pick.market);
        placed.push(leg.eventId);
      }
      setApplied(placed);
      return placed;
    },
    [byId, slip]
  );

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setPhase("working");
    setStages([]);
    setPicks([]);
    setError(null);
    setApplied([]);
    setCombined(null);
    setElapsed(0);
    const startedAt = Date.now();
    ticker.current = setInterval(() => setElapsed(Math.round((Date.now() - startedAt) / 1000)), 500);

    try {
      const res = await fetch("/api/predict-for-me", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ legCount: 3 }),
      });
      if (!res.ok || !res.body) throw new Error(`Research pass failed (${res.status})`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let lastStageAt = 0;
      let collected: Pick[] = [];

      const handle = (raw: string) => {
        if (!raw.trim()) return;
        let event: Record<string, unknown>;
        try {
          event = JSON.parse(raw);
        } catch {
          return;
        }
        if (event.t === "stage") {
          const row = event as unknown as StageRow & { t: string };
          setStages((prev) => {
            const next = [...prev];
            const at = next.findIndex((s) => s.id === row.id);
            const entry: StageRow = { id: row.id, label: row.label, state: row.state, note: row.note };
            if (at === -1) next.push(entry);
            else next[at] = entry;
            return next;
          });
        } else if (event.t === "pick") {
          const pick = event.pick as Pick;
          collected = [...collected, pick];
          setPicks(collected);
        } else if (event.t === "error") {
          setError(String(event.message ?? "The research pass failed."));
        } else if (event.t === "done") {
          const donePicks = (event.picks as Pick[]) ?? collected;
          collected = donePicks;
          setPicks(donePicks);
          const c = event.combined as { odds: number; chance: number } | undefined;
          if (c) setCombined({ odds: c.odds, chance: c.chance });
          const placed = applyPicks(donePicks);
          track("predict_for_me", `${donePicks.length} picks`);
          showToast(
            placed.length
              ? `${placed.length} pick${placed.length === 1 ? "" : "s"} put on your board — ${donePicks[0].marketLabel} leads it.`
              : "Sportykit's picks are ready, but they could not be booked just now."
          );
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          // Hold each new stage long enough to be read; the work already happened.
          if (line.includes('"t":"stage"') && line.includes('"state":"run"')) {
            const gap = STAGE_DWELL - (Date.now() - lastStageAt);
            if (gap > 0) await sleep(gap);
            lastStageAt = Date.now();
          }
          handle(line);
        }
      }
      if (buffer.trim()) handle(buffer);
      setPhase((p) => (p === "working" ? "done" : p));
    } catch (err) {
      setError((err as Error)?.message ?? "The research pass failed.");
      setPhase("error");
    } finally {
      if (ticker.current) clearInterval(ticker.current);
      ticker.current = null;
      running.current = false;
      setPhase((p) => (p === "working" ? "done" : p));
    }
  }, [applyPicks, showToast]);

  const undo = () => {
    for (const eventId of applied) slip.removeLeg(eventId);
    setApplied([]);
    showToast("Taken back off the board.");
  };

  /* ------------------------------- idle bar ------------------------------- */
  if (phase === "idle") {
    return (
      <button
        type="button"
        onClick={() => void run()}
        className="flex w-full items-center gap-2.5 rounded-lg border border-[var(--sf-line)] bg-[var(--sf-panel)] px-3 py-2.5 text-left transition-colors hover:border-[var(--sf-line2)] cursor-pointer"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--sf-line)] bg-[var(--sf-field)]">
          <Radar className="h-3.5 w-3.5 text-[var(--sf-muted)]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-semibold leading-tight text-[var(--sf-ink)]">Predict for me</span>
          <span className="mt-0.5 block text-[10.5px] leading-tight text-[var(--sf-muted)]">
            Sportykit reads the games that have not started and picks for you
          </span>
        </span>
        <span className="shrink-0 rounded-full border border-[var(--sf-accent-line)] px-2 py-1 font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--sf-accent)]">
          Research
        </span>
      </button>
    );
  }

  /* --------------------------- working + verdict -------------------------- */
  const activeStage = stages.find((s) => s.state === "run") ?? stages[stages.length - 1];

  return (
    <div className="rounded-2xl border border-cyan-400/30 bg-[var(--sf-panel)] overflow-hidden">
      {/* The picture: a pitch being read, not a spinner. */}
      <div className="relative px-3 pt-2.5 pb-1">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold text-white flex items-center gap-1.5">
            {phase === "working" ? (
              <Loader2 className="w-3.5 h-3.5 text-cyan-300 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5 text-emerald-300" />
            )}
            {phase === "working" ? "Sportykit is working" : phase === "error" ? "Research stopped" : "Research finished"}
          </span>
          <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
            {elapsed}s{phase === "working" ? " · running" : ""}
          </span>
        </div>

        <PitchScan working={phase === "working"} done={phase === "done"} />
      </div>

      {/* Stage log — exactly the stages the server reported. */}
      <div className="px-3 pb-2 space-y-1">
        {stages.map((stage) => (
          <div key={stage.id} className="flex items-start gap-1.5">
            <span className="mt-0.5 shrink-0">
              {stage.state === "done" ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <span className={"block w-3 h-3 rounded-full border-2 border-cyan-300/40 border-t-cyan-300 " + (phase === "working" ? "animate-spin" : "")} />
              )}
            </span>
            <p className="text-[10.5px] leading-snug min-w-0">
              <span className={stage.state === "done" ? "text-slate-300" : "text-white font-semibold"}>{stage.label}</span>
              {stage.note && <span className="text-slate-500"> — {stage.note}</span>}
            </p>
          </div>
        ))}
        {phase === "working" && !activeStage && (
          <p className="text-[10.5px] text-slate-400">Opening the board…</p>
        )}
      </div>

      {error && (
        <div className="mx-3 mb-2 px-2.5 py-2 rounded-xl bg-amber-400/10 border border-amber-300/30 flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
          <p className="text-[10.5px] text-amber-100/90 leading-snug">{error}</p>
        </div>
      )}

      {/* Verdict. */}
      {picks.length > 0 && (
        <div className="border-t border-white/8 px-3 py-2 space-y-1.5">
          {combined && (
            <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
              <span>
                {picks.length} pick{picks.length === 1 ? "" : "s"} · {combined.odds.toFixed(2)} combined
              </span>
              <span className="text-cyan-300">
                about {combined.chance.toFixed(0)} in 100 chance
              </span>
            </div>
          )}
          {picks.map((pick) => (
            <div key={`${pick.matchId}-${pick.market}`} className="rounded-xl bg-[var(--sf-panel)] border border-white/8 px-2.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-white truncate">
                  {pick.home} <span className="text-slate-500 font-normal">v</span> {pick.away}
                </p>
                <span className="shrink-0 text-[10.5px] font-extrabold text-emerald-300 tabular-nums">
                  {pick.odds ? pick.odds.toFixed(2) : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-0.5">
                <p className="text-[10.5px] font-semibold text-cyan-200 truncate">{pick.marketLabel}</p>
                <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                  {pick.probability}% · read {pick.score}
                </span>
              </div>
              <p className="text-[10px] text-slate-400 leading-snug mt-1">{pick.why}</p>
              {pick.notes[0] && (
                <p className="text-[10px] text-slate-500 leading-snug mt-0.5 italic">&ldquo;{pick.notes[0]}&rdquo;</p>
              )}
            </div>
          ))}
          <p className="text-[9.5px] text-slate-500 leading-snug">
            Estimates only, never a guarantee. Read the read: {picks[0].probability}% is a strong call, not a certainty. 18+.
          </p>
          <div className="flex gap-1.5 pt-0.5">
            {applied.length > 0 && (
              <button
                type="button"
                onClick={undo}
                className="flex-1 flex items-center justify-center gap-1 py-2 rounded-xl bg-[var(--sf-panel)] border border-white/12 text-[10.5px] font-bold text-slate-300 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Take off board
              </button>
            )}
            <button
              type="button"
              onClick={() => void run()}
              className="flex-1 flex items-center justify-center gap-1 py-2 rounded-xl bg-[var(--sf-panel)] border border-cyan-400/35 text-[10.5px] font-bold text-cyan-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Research again
            </button>
          </div>
        </div>
      )}

      {phase === "done" && picks.length === 0 && !error && (
        <div className="border-t border-white/8 px-3 py-2.5">
          <p className="text-[10.5px] text-slate-400 leading-snug">
            Nothing on the board cleared the confidence floor. That is the honest answer — no pick rather than a guess.
          </p>
          <button
            type="button"
            onClick={() => void run()}
            className="mt-1.5 w-full py-2 rounded-xl bg-[var(--sf-panel)] border border-cyan-400/35 text-[10.5px] font-bold text-cyan-200 cursor-pointer"
          >
            Research again
          </button>
        </div>
      )}

      {phase === "error" && (
        <div className="px-3 pb-2.5">
          <button
            type="button"
            onClick={() => void run()}
            className="w-full py-2 rounded-xl bg-[var(--sf-panel)] border border-cyan-400/35 text-[10.5px] font-bold text-cyan-200 cursor-pointer"
          >
            Try again
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * The process picture. A pitch, two formations, and a read-head sweeping it —
 * the same five things the research pass touches, in the same order.
 */
function PitchScan({ working, done }: { working: boolean; done: boolean }) {
  const home = [
    [22, 22], [22, 46], [22, 70], [22, 94],
    [58, 34], [58, 58], [58, 82],
    [92, 26], [92, 58], [92, 90], [116, 58],
  ];
  const away = [
    [198, 22], [198, 46], [198, 70], [198, 94],
    [162, 34], [162, 58], [162, 82],
    [128, 26], [128, 58], [128, 90], [104, 58],
  ];

  return (
    <div className="mt-1.5">
      <style>{`
        @keyframes scrySweep { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes scryDot { 0% { opacity: 0; transform: scale(0.6); } 100% { opacity: 1; transform: scale(1); } }
        @keyframes scryPulse { 0%,100% { opacity: 0.25; } 50% { opacity: 0.75; } }
        .scry-sweep { animation: scrySweep 3.4s linear infinite; transform-origin: 110px 60px; }
        .scry-dot { animation: scryDot 0.5s ease-out both; }
        .scry-pulse { animation: scryPulse 2s ease-in-out infinite; }
      `}</style>
      <svg viewBox="0 0 220 120" className="w-full h-[92px]" role="img" aria-label="Sportykit reading the pitch">
        <defs>
          <linearGradient id="scrySweepGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0" />
            <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.7" />
          </linearGradient>
        </defs>
        <rect x="6" y="6" width="208" height="108" rx="10" fill="var(--sf-panel)" stroke="var(--sf-line)" strokeWidth="1" />
        <line x1="110" y1="6" x2="110" y2="114" stroke="var(--sf-line)" strokeWidth="1" strokeDasharray="3 4" />
        <circle cx="110" cy="60" r="18" fill="none" stroke="var(--sf-line)" strokeWidth="1" />
        <rect x="6" y="34" width="18" height="52" fill="none" stroke="var(--sf-line)" strokeWidth="1" />
        <rect x="196" y="34" width="18" height="52" fill="none" stroke="var(--sf-line)" strokeWidth="1" />

        {home.map(([x, y], i) => (
          <circle
            key={`h${i}`}
            className="scry-dot"
            style={{ animationDelay: `${i * 0.07}s` }}
            cx={x}
            cy={y}
            r="3.2"
            fill="var(--sf-accent)"
            opacity={working || done ? 1 : 0.5}
          />
        ))}
        {away.map(([x, y], i) => (
          <circle
            key={`a${i}`}
            className="scry-dot"
            style={{ animationDelay: `${0.35 + i * 0.07}s` }}
            cx={x}
            cy={y}
            r="3.2"
            fill="var(--sf-accent)"
            opacity={working || done ? 1 : 0.5}
          />
        ))}

        {working && (
          <g className="scry-sweep">
            <path d="M110 60 L110 8 A52 52 0 0 1 158 34 Z" fill="url(#scrySweepGrad)" opacity="0.55" />
            <line x1="110" y1="60" x2="110" y2="8" stroke="#22D3EE" strokeWidth="1.2" opacity="0.9" />
          </g>
        )}
        {done && <circle className="scry-pulse" cx="110" cy="60" r="26" fill="none" stroke="#34D399" strokeWidth="1" />}
      </svg>
    </div>
  );
}
