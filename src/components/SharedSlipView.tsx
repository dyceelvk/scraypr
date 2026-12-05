"use client";

import { VALID_MATCH_ID } from "@/lib/match-registry";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2 } from "lucide-react";
import { SportykitLogo, TeamCrest } from "./SportykitGraphics";
import {
  formatAmount,
  formatOdds,
  riskBandClasses,
  RiskBand,
} from "@/lib/booking-slip";

interface SharedSelection {
  matchId: string;
  matchTitle: string;
  leagueName: string;
  kickoff: string;
  homeTeam: string;
  awayTeam: string;
  homeCode: string;
  awayCode: string;
  marketLabel: string;
  odds: number;
  confidencePercent: number;
  isDerivedOdds: boolean;
}

interface SharedSlip {
  reference: string;
  title: string;
  selections: SharedSelection[];
  totalOdds: number;
  stake: number;
  potentialReturn: number;
  combinedProbability: number;
  riskBand: RiskBand;
  selectionCount: number;
  createdAt: string;
}

export function SharedSlipView({ token }: { token: string }) {
  const [slip, setSlip] = useState<SharedSlip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/shared-slip/${encodeURIComponent(token)}`);
        const data = await res.json();
        if (cancelled) return;
        if (data.status === "ok" && data.slip) {
          setSlip(data.slip);
        } else {
          setError(data.message || "This shared slip could not be found.");
        }
      } catch {
        if (!cancelled) setError("Network error — please try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const risk = slip ? riskBandClasses(slip.riskBand) : riskBandClasses("Moderate");

  return (
    <div className="min-h-screen w-full bg-[var(--sf-shell)] text-slate-100 flex flex-col items-center px-4 py-8">
      <div className="w-full max-w-[440px] space-y-4">
        {/* Brand header — real Sportykit logo, unchanged */}
        <div className="flex flex-col items-center text-center gap-2 pb-1">
          <SportykitLogo size={56} />
          <h1 className="text-xl font-extrabold text-white tracking-tight">
            Shared Booking Slip
          </h1>
          <p className="text-[11px] font-semibold text-cyan-300">
            Predict • Win • Enjoy
          </p>
        </div>

        {loading && (
          <div className="scraypr-glass-card rounded-3xl p-8 flex flex-col items-center gap-3">
            <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
            <p className="text-xs text-slate-300">Loading shared slip…</p>
          </div>
        )}

        {error && !loading && (
          <div className="scraypr-glass-card rounded-3xl p-8 flex flex-col items-center gap-3 text-center">
            <AlertCircle className="w-6 h-6 text-rose-400" />
            <p className="text-sm font-bold text-white">Slip unavailable</p>
            <p className="text-xs text-slate-300">{error}</p>
          </div>
        )}

        {slip && !loading && (
          <>
            <div className="scraypr-glass-card rounded-3xl p-5 space-y-4 border border-cyan-400/30">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-white">
                    {slip.title}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Ref {slip.reference} •{" "}
                    {new Date(slip.createdAt).toLocaleDateString("en-US", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${risk.bg} ${risk.text} ${risk.border}`}
                >
                  {slip.riskBand} risk
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-2xl bg-[var(--sf-panel)] border border-white/10 text-center">
                  <div className="text-lg font-extrabold text-white">
                    {slip.selectionCount}
                  </div>
                  <div className="text-[9px] uppercase tracking-wide text-slate-400">
                    Selections
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 text-center">
                  <div className="text-lg font-extrabold text-cyan-200">
                    {formatOdds(slip.totalOdds)}
                  </div>
                  <div className="text-[9px] uppercase tracking-wide text-cyan-300/80">
                    Combined
                  </div>
                </div>
                <div className="p-2.5 rounded-2xl bg-[var(--sf-panel)] border border-white/10 text-center">
                  <div className="text-lg font-extrabold text-emerald-300">
                    {formatAmount(slip.potentialReturn)}
                  </div>
                  <div className="text-[9px] uppercase tracking-wide text-slate-400">
                    Returns
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {slip.selections.map((sel) => (
                  <div
                    key={`${sel.matchId}-${sel.marketLabel}`}
                    className="p-3 rounded-2xl bg-[var(--sf-panel)] border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider">
                        {sel.leagueName} • {sel.kickoff}
                      </span>
                      <span className="text-sm font-extrabold text-white">
                        {formatOdds(sel.odds)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <TeamCrest code={sel.homeCode} size={26} />
                      <span className="text-xs font-bold text-white flex-1 truncate">
                        {sel.homeTeam} vs {sel.awayTeam}
                      </span>
                      <TeamCrest code={sel.awayCode} size={26} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-[10px] font-bold text-cyan-200">
                        {sel.marketLabel}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {sel.confidencePercent}% model
                        {sel.isDerivedOdds ? " • price estimated" : ""}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/30">
                <div>
                  <div className="text-[10px] uppercase tracking-wide text-emerald-200/80">
                    Stake
                  </div>
                  <div className="text-sm font-extrabold text-white">
                    {formatAmount(slip.stake)}
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className="text-emerald-300/70 text-sm font-bold select-none"
                >
                  →
                </span>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wide text-emerald-200/80">
                    Potential return
                  </div>
                  <div className="text-sm font-extrabold text-emerald-300">
                    {formatAmount(slip.potentialReturn)}
                  </div>
                </div>
              </div>

              <p className="text-[10px] leading-relaxed text-slate-400">
                {slip.selections.every((s) => VALID_MATCH_ID.test(s.matchId))
                  ? `Estimated hit chance ${slip.combinedProbability}% — the bookmaker's prices with its margin removed, multiplied across the selections (assumes each is independent). Prices are those captured when this slip was saved and may have moved since. Not a guarantee. 18+ — please play responsibly.`
                  : `Estimated hit chance ${slip.combinedProbability}% based on Sportykit's earlier benchmark model, assuming each selection is independent. This slip was saved before live bookmaker prices were used, so its prices are model reference odds, not a live sportsbook feed. 18+ — please play responsibly.`}
              </p>
            </div>

            <Link
              href="/"
              className="block w-full py-3.5 rounded-2xl font-bold text-sm text-white text-center scraypr-btn-gradient transition-all"
            >
              Build your own slip on Sportykit
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
