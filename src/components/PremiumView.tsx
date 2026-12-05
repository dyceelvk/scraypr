"use client";

/**
 * Premium — the paywall, honestly rendered.
 *
 * Every row is a real entitlement from `src/lib/premium.ts`. Three ways to pay,
 * none of them hard-wired to one processor:
 *   card/transfer/USSD → Korapay hosted checkout
 *   crypto             → NOWPayments invoice (USDT/TRC20 default, any coin after)
 *   points             → closed-loop loyalty, works with no provider keys at all
 *
 * If a rail has no keys the button says so plainly instead of pretending to charge.
 */

import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  Banknote,
  Bitcoin,
  Check,
  CreditCard,
  KeyRound,
  Loader2,
  Lock,
  X,
  Zap,
  Crown,
} from "lucide-react";

interface Plan {
  id: "starter" | "premium" | "elite";
  name: string;
  priceNgn: number;
  pointsPrice: number;
  tagline: string;
  aiRequestsPerDay: number;
  entitlements: string[];
  highlight?: boolean;
}

interface Sub {
  plan: string;
  status: string;
  provider: string | null;
  periodEnd: string | null;
  autoRenew: boolean;
}

interface Providers {
  korapay: boolean;
  crypto: boolean;
  points: true;
  preferred: "korapay" | "crypto" | "points";
  primaryLabel: string;
}

const COINS = [
  { id: "usdttrc20", label: "USDT (TRC20)", note: "cheapest · most used in NG" },
  { id: "usdtbsc", label: "USDT (BEP20)", note: "low fee" },
  { id: "usdc", label: "USDC", note: "stable" },
  { id: "btc", label: "Bitcoin", note: "network fee applies" },
  { id: "eth", label: "Ethereum", note: "high fee" },
  { id: "trx", label: "TRON", note: "cheap" },
  { id: "sol", label: "Solana", note: "fast" },
  { id: "bnb", label: "BNB", note: "BSC" },
];

export function PremiumView({
  onBack,
  onOpenChat,
  showToast,
}: {
  onBack: () => void;
  onOpenChat: () => void;
  showToast: (m: string) => void;
}) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [sub, setSub] = useState<Sub | null>(null);
  const [providers, setProviders] = useState<Providers | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [points, setPoints] = useState<number>(0);
  const [cryptoFor, setCryptoFor] = useState<Plan | null>(null);
  const [coin, setCoin] = useState("usdttrc20");

  const load = useCallback(async () => {
    try {
      const [p, pts] = await Promise.all([
        fetch("/api/premium", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/points", { cache: "no-store" }).then((r) => r.json()),
      ]);
      if (p.status === "ok") {
        setPlans(p.plans ?? []);
        setSub(p.subscription ?? null);
        setProviders(p.providers ?? null);
      }
      if (pts.status === "ok") setPoints(pts.points ?? 0);
    } catch {
      /* the screen still renders the pitch */
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function checkout(plan: Plan, provider: "korapay" | "crypto", payCurrency?: string) {
    setBusy(`${plan.id}:${provider}`);
    try {
      const res = await fetch("/api/premium", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "checkout",
          plan: plan.id,
          provider,
          payCurrency,
          origin: window.location.origin,
        }),
      });
      const data = (await res.json()) as {
        status: string;
        authorizationUrl?: string;
        needsPoints?: boolean;
        message?: string;
      };
      if (data.status === "ok" && data.authorizationUrl) {
        window.location.href = data.authorizationUrl;
        return;
      }
      showToast(data.message ?? "Could not start checkout.");
    } catch {
      showToast("Could not reach the payment provider.");
    } finally {
      setBusy(null);
    }
  }

  async function payWithPoints(plan: Plan) {
    setBusy(`${plan.id}:points`);
    try {
      const res = await fetch("/api/premium", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pay_with_points", plan: plan.id }),
      });
      const data = (await res.json()) as { status: string; message?: string };
      showToast(data.message ?? (data.status === "ok" ? "Plan unlocked." : "Could not unlock."));
      if (data.status === "ok") await load();
    } catch {
      showToast("Could not reach Sportykit.");
    } finally {
      setBusy(null);
    }
  }

  /** Testing aid: unlock now, cancel before the period ends. */
  async function grantSample(plan: Plan) {
    setBusy(`${plan.id}:grant`);
    try {
      const res = await fetch("/api/premium/test-grant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: plan.id }),
      });
      const data = (await res.json()) as { status: string; message?: string };
      showToast(data.message ?? "");
      if (data.status === "ok") await load();
    } catch {
      showToast("Could not apply the sample plan.");
    } finally {
      setBusy(null);
    }
  }

  const active = sub?.status === "active";
  const cardReady = Boolean(providers?.korapay);
  const cryptoReady = Boolean(providers?.crypto);

  return (
    <div className="flex flex-col pb-10">
      {/* header */}
      <div className="px-4 pt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="w-9 h-9 rounded-xl bg-[var(--sf-panel)] border border-[var(--sf-line)] flex items-center justify-center text-slate-200 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h1 className="text-[22px] font-extrabold text-white">Sportykit Premium</h1>
      </div>

      {active && (
        <div className="mx-4 mt-3 rounded-2xl p-3.5 bg-[linear-gradient(120deg,#0B3B2E,var(--sf-panel))] border border-emerald-400/40 flex items-center gap-2.5">
          <BadgeCheck className="w-5 h-5 text-emerald-300 shrink-0" />
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-white capitalize">
              {sub?.plan} is active
              {sub?.provider ? <span className="text-emerald-200/70"> · paid by {sub.provider}</span> : null}
            </p>
            <p className="text-[11px] text-emerald-200/80">
              {sub?.periodEnd
                ? `Renews ${new Date(sub.periodEnd).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}`
                : "Active"}
              {" · "}
              {points.toLocaleString()} points available
            </p>
          </div>
        </div>
      )}

      {/* hero */}
      <div className="mx-4 mt-3 rounded-[22px] p-4 bg-[linear-gradient(150deg,var(--sf-raise),var(--sf-panel))] border border-cyan-300/25">
        <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-amber-400/15 text-[10.5px] font-extrabold text-amber-200">
          <Crown className="w-3 h-3" /> PREMIUM
        </span>
        <h2 className="mt-2 text-[19px] font-extrabold leading-tight text-white">
          100 AI requests a day.
          <br />
          Every market. Every code.
        </h2>
        <p className="mt-1.5 text-[12.5px] leading-snug text-slate-300">
          Free gives you 10 requests and the Sure code. Premium unlocks the full engine —
          Value and Moonshot codes, the edge model, injury alerts and double points.
        </p>
      </div>

      {/* plans */}
      <div className="px-4 mt-3 space-y-2.5">
        {plans.map((plan) => {
          const isCurrent = active && sub?.plan === plan.id;
          const isFree = plan.priceNgn <= 0;
          return (
            <div
              key={plan.id}
              className={`rounded-[22px] p-4 border ${
                plan.highlight
                  ? "border-cyan-300/50 bg-[linear-gradient(150deg,var(--sf-raise),var(--sf-panel))]"
                  : "border-white/[0.08] bg-[var(--sf-panel)]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-[16px] font-extrabold text-white">{plan.name}</h3>
                  <p className="text-[11.5px] text-slate-400">{plan.tagline}</p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[17px] font-extrabold text-white">
                    {isFree ? "Free" : `₦${plan.priceNgn.toLocaleString()}`}
                  </div>
                  {!isFree && <div className="text-[10px] text-slate-400">per month</div>}
                </div>
              </div>

              <ul className="mt-2.5 space-y-1.5">
                {plan.entitlements.map((e) => (
                  <li key={e} className="flex items-start gap-1.5 text-[12px] text-slate-200">
                    <Check className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
                    <span>{e}</span>
                  </li>
                ))}
              </ul>

              {isFree ? (
                <div className="mt-3 py-2.5 rounded-xl bg-white/[0.06] text-center text-[12px] font-bold text-slate-400">
                  {active ? "Included" : "Your current plan"}
                </div>
              ) : isCurrent ? (
                <div className="mt-3 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-center text-[12px] font-bold text-emerald-300">
                  Active
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  {/* 1 — card / transfer / USSD */}
                  <button
                    type="button"
                    disabled={busy === `${plan.id}:korapay`}
                    onClick={() => void checkout(plan, "korapay")}
                    className="w-full py-2.5 rounded-xl bg-[linear-gradient(135deg,var(--sf-accent),var(--sf-accent))] text-white text-[12.5px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {busy === `${plan.id}:korapay` ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CreditCard className="w-4 h-4" />
                    )}
                    {cardReady ? "Card · transfer · USSD" : "Card checkout (keys needed)"}
                  </button>

                  {/* 2 — crypto */}
                  <button
                    type="button"
                    onClick={() => setCryptoFor(plan)}
                    className="w-full py-2.5 rounded-xl bg-[var(--sf-panel)] border border-amber-300/40 text-amber-100 text-[12.5px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Bitcoin className="w-4 h-4" />
                    {cryptoReady ? "Pay with crypto" : "Crypto (keys needed)"}
                    <span className="text-[10px] font-semibold text-amber-200/70">
                      ~${Math.round(plan.priceNgn / 1550)}
                    </span>
                  </button>

                  {/* 3 — points, always available */}
                  <button
                    type="button"
                    disabled={busy === `${plan.id}:points` || points < plan.pointsPrice}
                    onClick={() => void payWithPoints(plan)}
                    className="w-full py-2 rounded-xl bg-[var(--sf-panel)] border border-cyan-300/30 text-cyan-100 text-[11.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    Or unlock with {plan.pointsPrice.toLocaleString()} points
                  </button>

                  {/* testing hatch — visible, honest, reversible */}
                  <button
                    type="button"
                    disabled={busy === `${plan.id}:grant`}
                    onClick={() => void grantSample(plan)}
                    className="w-full py-1.5 rounded-lg text-[10px] font-semibold text-slate-400 border border-dashed border-white/15 cursor-pointer"
                  >
                    <KeyRound className="w-3 h-3 inline mr-1" />
                    Test drive {plan.name} free for 7 days
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {plans.length === 0 && (
          <div className="rounded-[22px] p-6 bg-[var(--sf-panel)] border border-white/[0.08] text-slate-400 text-[12px] text-center">
            Loading plans…
          </div>
        )}
      </div>

      {/* rails honesty note */}
      <div className="mx-4 mt-3 rounded-2xl p-3 bg-[var(--sf-panel)] border border-white/[0.07] space-y-1.5">
        <p className="text-[10.5px] font-extrabold text-slate-300 uppercase tracking-wide">
          Payment rails
        </p>
        {[
          { on: cardReady, icon: CreditCard, label: "Korapay — card, transfer, USSD, pay-with-bank" },
          { on: cryptoReady, icon: Bitcoin, label: "Crypto — USDT/TRC20, BTC, ETH, USDC via NOWPayments" },
          { on: true, icon: Zap, label: "Points — instant, no provider needed" },
        ].map((row) => (
          <p key={row.label} className="flex items-center gap-1.5 text-[10.5px] text-slate-400">
            <row.icon className="w-3 h-3 shrink-0" />
            <span className="flex-1">{row.label}</span>
            <span className={row.on ? "text-emerald-400" : "text-amber-400/80"}>
              {row.on ? "live" : "not configured"}
            </span>
          </p>
        ))}
      </div>

      <div className="px-4 mt-3">
        <button
          type="button"
          onClick={onOpenChat}
          className="w-full py-2.5 rounded-xl bg-[var(--sf-panel)] border border-[var(--sf-line)] text-slate-200 text-[12px] font-bold cursor-pointer"
        >
          Ask the analyst a question first
        </button>
      </div>

      <p className="px-4 mt-3 text-[10px] leading-snug text-slate-500">
        Subscriptions run 31 days and do not auto-charge. Points are a loyalty balance, not
        money — unlocking with points spends them immediately. Cancel any time; access lasts
        until the period ends.
      </p>

      {/* crypto sheet */}
      {cryptoFor && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm">
          <div className="w-full rounded-t-3xl bg-[var(--sf-panel)] border-t border-amber-300/30 p-4 pb-6">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-[15px] font-extrabold text-white flex items-center gap-1.5">
                  <Bitcoin className="w-4 h-4 text-amber-300" /> Pay with crypto
                </h3>
                <p className="text-[11px] text-slate-400">
                  {cryptoFor.name} · ₦{cryptoFor.priceNgn.toLocaleString()} ≈ $
                  {Math.round(cryptoFor.priceNgn / 1550)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCryptoFor(null)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg bg-[var(--sf-raise)] border border-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {COINS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCoin(c.id)}
                  className={`text-left px-2.5 py-2 rounded-xl border cursor-pointer ${
                    coin === c.id
                      ? "bg-amber-400/15 border-amber-300/60"
                      : "bg-[var(--sf-panel)] border-[var(--sf-line)]"
                  }`}
                >
                  <span className="block text-[11.5px] font-bold text-white">{c.label}</span>
                  <span className="block text-[9.5px] text-slate-400">{c.note}</span>
                </button>
              ))}
            </div>

            <p className="mt-3 text-[10px] leading-snug text-slate-400">
              You will be shown a deposit address and an exact amount. Send from any wallet or
              exchange. The plan unlocks automatically once the network confirms — usually
              under two minutes on TRC20.
            </p>

            <button
              type="button"
              disabled={busy === `${cryptoFor.id}:crypto`}
              onClick={() => void checkout(cryptoFor, "crypto", coin)}
              className="mt-3 w-full py-3 rounded-xl bg-[linear-gradient(135deg,#F59E0B,#B45309)] text-white text-[13px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {busy === `${cryptoFor.id}:crypto` ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Banknote className="w-4 h-4" />
              )}
              {cryptoReady ? "Get deposit address" : "Crypto keys not set"}
            </button>

            {!cryptoReady && (
              <p className="mt-2 flex items-start gap-1.5 text-[10px] text-amber-200/80">
                <Lock className="w-3 h-3 mt-0.5 shrink-0" />
                Add NOWPAYMENTS_API_KEY + NOWPAYMENTS_IPN_SECRET in Vercel to switch this on.
                Points unlocking works right now.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
