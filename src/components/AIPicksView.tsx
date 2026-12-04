"use client";

/**
 * Scraypr AI — the primary screen.
 *
 * The user does not pick matches. The engine picks them, builds the codes, and
 * this screen hands over the result: one tap mints a genuine SportyBet booking
 * code. Everything the user needs is on one card.
 */

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Ticket,
  TrendingUp,
  Zap,
  Crown,
  Target,
} from "lucide-react";

interface Leg {
  eventId: string;
  matchLabel: string;
  leagueName: string;
  kickoffLabel: string;
  marketLabel: string;
  odds: number;
  probability: number;
  confidence: number;
  marketId: string;
  specifier: string | null;
  outcomeId: string;
  reason: string;
}

interface Code {
  id: string;
  tier: "sure" | "value" | "moonshot";
  title: string;
  subtitle: string;
  legs: Leg[];
  combinedOdds: number;
  hitChance: number;
  floorConfidence: number;
  returnPer100: number;
}

interface Briefing {
  source: "llm" | "template";
  provider: string | null;
  headline: string;
  analysis: string;
  codeNotes: Record<string, string>;
  warnings: string[];
  flagged?: string[];
}

interface Forecast {
  eventId: string;
  homeTeam: string;
  awayTeam: string;
  leagueName: string;
  kickoffLabel: string;
  home: number;
  draw: number;
  away: number;
  expectedGoals: number;
  scoreline: string;
  bttsYes: number;
  over25: number;
  agreement: number;
  verdict: string;
}

interface Board {
  source: "live" | "unavailable";
  reason?: string;
  generatedAt?: string;
  fixturesAnalysed?: number;
  marketsRead?: number;
  briefing?: Briefing;
  aiConfigured?: boolean;
  codes?: Code[];
  forecast?: Forecast[];
  safest?: Leg[];
}

const TIER_STYLE: Record<Code["tier"], { chip: string; ring: string; icon: typeof ShieldCheck }> = {
  sure: {
    chip: "bg-emerald-500/20 text-emerald-200 border-emerald-400/40",
    ring: "border-emerald-400/40",
    icon: ShieldCheck,
  },
  value: {
    chip: "bg-cyan-500/20 text-cyan-200 border-cyan-400/40",
    ring: "border-cyan-400/40",
    icon: TrendingUp,
  },
  moonshot: {
    chip: "bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/40",
    ring: "border-fuchsia-400/40",
    icon: Zap,
  },
};

export function AIPicksView({
  showToast,
  onNavigate,
  onPremium,
}: {
  showToast: (m: string) => void;
  onNavigate: (screen: "home" | "insights" | "leagues" | "fixtures") => void;
  /** Opens the Premium screen (plans + checkout). */
  onPremium?: () => void;
}) {
  const [plan, setPlan] = useState<string>("starter");
  const [board, setBoard] = useState<Board | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [codes, setCodes] = useState<Record<string, { code: string; shareUrl: string; expiresAt: number }>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [briefingLoading, setBriefingLoading] = useState(true);

  const load = useCallback(async (force = false) => {
    try {
      const res = await fetch(`/api/predict${force ? "?refresh=1" : ""}`, { cache: "no-store" });
      const data: Board = await res.json();
      // Codes first — never hold the screen for the language model.
      setBoard(data);
      setLoading(false);
      if (data.codes?.length) setOpenCode((prev) => prev ?? data.codes![0].id);

      // Commentary arrives after, and only replaces the template copy.
      void (async () => {
        try {
          const bRes = await fetch("/api/predict/briefing", { cache: "no-store" });
          const bData = await bRes.json();
          if (bData?.briefing) {
            setBoard((prev) => (prev ? { ...prev, briefing: bData.briefing } : prev));
          }
        } catch {
          /* template copy already on screen */
        } finally {
          setBriefingLoading(false);
        }
      })();
      return;
    } catch {
      setBoard({ source: "unavailable", reason: "Could not reach the prediction service." });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Kick off the first analysis. State is only written after the first await, so
  // this does not trigger a synchronous setState cascade.
  useEffect(() => {
    // The plan decides how many tiers are unlocked below.
    fetch("/api/premium", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.status === "ok") setPlan(d.plan ?? "starter");
      })
      .catch(() => {});
  }, []);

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

  async function generate(code: Code) {
    setBusy(code.id);
    setErrors((e) => ({ ...e, [code.id]: "" }));
    try {
      const res = await fetch("/api/booking-slips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_booking_code",
          legs: code.legs.map((l) => ({
            eventId: l.eventId,
            marketId: l.marketId,
            specifier: l.specifier,
            outcomeId: l.outcomeId,
          })),
        }),
      });
      const data = await res.json();
      if (data.status === "ok" && data.booking?.code) {
        setCodes((c) => ({
          ...c,
          [code.id]: {
            code: data.booking.code,
            shareUrl: data.booking.shareUrl,
            expiresAt: data.booking.expiresAt,
          },
        }));
        showToast(`Booking code ${data.booking.code} ready`);
      } else {
        setErrors((e) => ({
          ...e,
          [code.id]: data.message || "SportyBet did not return a code. Try another code.",
        }));
      }
    } catch {
      setErrors((e) => ({ ...e, [code.id]: "Network error while contacting SportyBet." }));
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 px-6">
        <div className="relative">
          <Brain className="w-10 h-10 text-cyan-400" />
          <span className="absolute inset-0 rounded-full bg-cyan-400/20 blur-xl animate-pulse" />
        </div>
        <p className="text-sm font-bold text-white">Scraypr AI is analysing the board…</p>
        <p className="text-[11px] text-slate-400 text-center">
          Pulling live prices and scoring every market.
        </p>
      </div>
    );
  }

  if (!board || board.source === "unavailable") {
    return (
      <div className="px-4 py-10 space-y-3">
        <div className="scraypr-glass-card rounded-3xl p-5 space-y-2 border border-amber-400/40">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-300" />
            <p className="text-sm font-bold text-white">The live board is offline</p>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            {board?.reason ?? "The odds feed is unreachable."} No codes are shown rather than
            showing stale or invented ones.
          </p>
          <button
            type="button"
            onClick={() => { setRefreshing(true); void load(true); }}
            className="w-full py-2.5 rounded-xl bg-[#151F42] border border-blue-400/30 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Try again
          </button>
        </div>
      </div>
    );
  }

  const briefing = board.briefing;
  const topCodes = board.codes ?? [];
  const paid = plan === "premium" || plan === "elite";

  return (
    <div className="px-4 pt-4 pb-8 space-y-3">
      {/* Plan strip: free accounts see exactly what Premium adds. */}
      <button
        type="button"
        onClick={() => onPremium?.()}
        className={`w-full text-left rounded-2xl px-3 py-2.5 border flex items-center gap-2 cursor-pointer ${
          paid
            ? "bg-emerald-500/10 border-emerald-400/35"
            : "bg-[linear-gradient(120deg,#152A55,#101A38)] border-amber-300/35"
        }`}
      >
        <Crown className={`w-4 h-4 shrink-0 ${paid ? "text-emerald-300" : "text-amber-300"}`} />
        <span className="min-w-0 flex-1">
          <span className="block text-[11.5px] font-extrabold text-white">
            {paid ? `${plan === "elite" ? "Elite" : "Premium"} — all tiers unlocked` : "Free plan: Sure codes only"}
          </span>
          <span className="block text-[10px] text-slate-300/85">
            {paid ? "100+ AI requests a day · Moonshot codes · edge model" : "Upgrade for 100 AI requests a day, Value + Moonshot codes"}
          </span>
        </span>
        <span className="shrink-0 text-[10.5px] font-extrabold text-cyan-300">
          {paid ? "Manage" : "Upgrade"}
        </span>
      </button>
      {/* ---------- AI HEADER ---------- */}
      <div className="rounded-3xl p-4 bg-gradient-to-br from-[#0B1533] via-[#101B44] to-[#1A1140] border border-cyan-400/35">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center">
              <Target className="w-4 h-4 text-cyan-300" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold text-white leading-tight">Scraypr AI Picks</h1>
              <p className="text-[10px] text-cyan-300/80">
                {board.fixturesAnalysed} fixtures · {board.marketsRead?.toLocaleString()} markets read
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => { setRefreshing(true); void load(true); }}
            disabled={refreshing}
            className="p-2 rounded-xl bg-[#101836] border border-white/10 cursor-pointer disabled:opacity-50"
            aria-label="Refresh analysis"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-300 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>

        {!briefing && briefingLoading && (
          <p className="mt-2 text-[10px] text-cyan-300/70 flex items-center gap-1.5">
            <Loader2 className="w-3 h-3 animate-spin" />
            AI is writing the analysis…
          </p>
        )}
        {briefing && (
          <div className="mt-3 space-y-1.5">
            <p className="text-xs font-bold text-white leading-snug">{briefing.headline}</p>
            <p className="text-[11px] text-slate-300 leading-relaxed">{briefing.analysis}</p>
            <p className="text-[9px] text-slate-500">
              {briefing.source === "llm"
                ? `Written by AI (${briefing.provider}). Numbers from the Scraypr engine.`
                : "Engine summary — AI commentary is not configured on this deployment."}
            </p>
          </div>
        )}
      </div>

      {/* ---------- CODES ---------- */}
      {topCodes.length === 0 && (
        <div className="scraypr-glass-card rounded-3xl p-5 text-center space-y-1">
          <p className="text-sm font-bold text-white">No safe code on the board</p>
          <p className="text-[11px] text-slate-400">
            Nothing currently clears the engine&apos;s confidence floor. Refresh shortly.
          </p>
        </div>
      )}

      {topCodes.map((code) => {
        const style = TIER_STYLE[code.tier];
        const TierIcon = style.icon;
        const isOpen = openCode === code.id;
        const issued = codes[code.id];
        const err = errors[code.id];

        return (
          <div
            key={code.id}
            className={`scraypr-glass-card rounded-3xl border ${style.ring} overflow-hidden`}
          >
            {/* Header row */}
            <button
              type="button"
              onClick={() => setOpenCode(isOpen ? null : code.id)}
              className="w-full p-3.5 flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <TierIcon className="w-4 h-4 text-white shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`px-1.5 py-0.5 rounded-md border text-[8px] font-extrabold uppercase ${style.chip}`}>
                      {code.tier}
                    </span>
                    <span className="text-[11px] font-bold text-white truncate">{code.title}</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {Math.round(code.hitChance * 100)}% model chance · ₦100 → ₦
                    {code.returnPer100.toLocaleString()}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right">
                  <div className="text-sm font-extrabold text-white">{code.combinedOdds.toFixed(2)}</div>
                  <div className="text-[8px] text-slate-400 uppercase tracking-wide">odds</div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? "rotate-180" : ""}`}
                />
              </div>
            </button>

            {isOpen && (
              <div className="px-3.5 pb-3.5 space-y-2.5">
                <p className="text-[10px] text-slate-400 leading-relaxed">{code.subtitle}</p>
                {briefing?.codeNotes?.[code.title] && (
                  <p className="text-[10px] text-cyan-200/90 leading-relaxed p-2 rounded-xl bg-cyan-500/10 border border-cyan-400/20">
                    {briefing.codeNotes[code.title]}
                  </p>
                )}

                {/* Legs — the AI's work, not the user's homework */}
                <div className="space-y-1.5">
                  {code.legs.map((leg) => (
                    <div
                      key={`${leg.eventId}-${leg.marketLabel}`}
                      className="p-2.5 rounded-xl bg-[#0D142E] border border-white/10 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-white truncate">
                          {leg.marketLabel}
                        </span>
                        <span className="text-[11px] font-extrabold text-cyan-300 shrink-0">
                          {leg.odds.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-slate-400 truncate">
                          {leg.matchLabel} · {leg.leagueName}
                        </span>
                        <span className="text-[9px] font-bold text-emerald-300 shrink-0">
                          {Math.round(leg.probability * 100)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* One-tap code */}
                {issued ? (
                  <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/40 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-[10px] font-bold text-emerald-200">
                        Live SportyBet booking code
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#04121F] border border-emerald-400/30 text-center">
                      <div className="text-2xl font-extrabold tracking-[0.2em] text-white">
                        {issued.code}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(issued.code);
                            showToast("Code copied");
                          } catch {
                            window.prompt("Copy this code:", issued.code);
                          }
                        }}
                        className="py-2 rounded-xl bg-[#151F42] border border-blue-400/30 text-[11px] font-bold text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> Copy code
                      </button>
                      <a
                        href={issued.shareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-bold text-emerald-200 flex items-center justify-center gap-1.5"
                      >
                        <ExternalLink className="w-3 h-3" /> View on SportyBet
                      </a>
                    </div>
                    <p className="text-[9px] text-slate-400 text-center">
                      {issued.expiresAt
                        ? `Expires ${new Date(issued.expiresAt).toLocaleString()}`
                        : "Load the code in the SportyBet app to place it."}
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => generate(code)}
                    disabled={busy === code.id}
                    className="w-full py-3 rounded-2xl font-bold text-sm text-white scraypr-btn-gradient cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                  >
                    {busy === code.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Ticket className="w-4 h-4" />
                    )}
                    {busy === code.id ? "Getting your code…" : "Get my booking code"}
                  </button>
                )}

                {err && (
                  <p className="text-[10px] text-rose-300 leading-relaxed flex items-start gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" /> {err}
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* ---------- WARNINGS ---------- */}
      {briefing?.warnings?.length ? (
        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/30 space-y-1">
          <p className="text-[10px] font-extrabold text-amber-200 uppercase tracking-wide">
            Read before you stake
          </p>
          {briefing.warnings.map((w, i) => (
            <p key={i} className="text-[10px] text-amber-100/85 leading-relaxed">
              · {w}
            </p>
          ))}
        </div>
      ) : null}

      {/* ---------- FIXTURE FORECASTS ---------- */}
      {board.forecast?.length ? (
        <div className="space-y-2">
          <h2 className="text-xs font-extrabold text-white px-1">What the engine sees</h2>
          {board.forecast.slice(0, 10).map((f) => (
            <div key={f.eventId} className="scraypr-glass-card rounded-2xl p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-cyan-300 uppercase tracking-wide truncate">
                  {f.leagueName} · {f.kickoffLabel}
                </span>
                <span className="text-[9px] text-slate-500 shrink-0">{f.agreement}% agreement</span>
              </div>
              <p className="text-xs font-extrabold text-white">
                {f.homeTeam} vs {f.awayTeam}
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { k: "Home", v: f.home },
                  { k: "Draw", v: f.draw },
                  { k: "Away", v: f.away },
                ].map((x) => (
                  <div key={x.k} className="p-1.5 rounded-lg bg-[#0D142E] text-center">
                    <div className="text-[9px] text-slate-400">{x.k}</div>
                    <div className="text-xs font-extrabold text-white">{Math.round(x.v * 100)}%</div>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-slate-400">
                Likely {f.scoreline} · {f.expectedGoals} goals expected · {f.verdict}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {/* Secondary navigation — fixed grid, never scrolls. Keeps the dashboard,
          insights and leagues one tap away now that the AI screen is home. */}
      <div className="grid grid-cols-4 gap-2 pt-1">
        {[
          { id: "home" as const, label: "Dashboard" },
          { id: "fixtures" as const, label: "Fixtures" },
          { id: "insights" as const, label: "Insights" },
          { id: "leagues" as const, label: "Leagues" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className="py-2.5 rounded-2xl bg-[#0F1734]/90 border border-white/10 hover:border-cyan-400/45 text-[10px] font-bold text-slate-200 cursor-pointer"
          >
            {item.label}
          </button>
        ))}
      </div>

      <p className="text-[9px] text-slate-500 text-center leading-relaxed px-4 pt-1">
        Probabilities are modelled from live SportyBet prices. Codes are issued by SportyBet and
        can be reviewed there before any stake is placed. Nothing here is a guarantee. 18+ · Bet
        responsibly.
      </p>
    </div>
  );
}
