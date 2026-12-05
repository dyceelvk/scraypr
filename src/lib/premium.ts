/**
 * Sportykit Premium — plans, entitlements and the payment record.
 *
 * PAYMENTS ARE PROVIDER-AGNOSTIC. No single processor owns the money flow, and
 * one specific vendor was explicitly ruled out, so nothing here assumes one. A plan is
 * unlocked by a *settled, server-verified* payment from any configured rail:
 *
 *   korapay   — card, bank transfer, USSD, "pay with bank". NGN, naira out.
 *   crypto    — NOWPayments hosted invoice (BTC/ETH/USDT/USDC/TRX/SOL/BNB).
 *               Paid in stablecoin, settled to our own wallet. No Nigerian
 *               processor in the loop, no naira float, no state-gaming exposure.
 *   points    — closed-loop loyalty, no money involved.
 *   manual    — operator-granted (support, refunds, comps).
 *
 * The client NEVER tells the server that someone paid. Two independent checks
 * are accepted, both server-side:
 *   (a) a webhook whose signature we verify (HMAC-SHA256 for Korapay on the
 *       `data` object; HMAC-SHA512 over the sorted JSON body for NOWPayments),
 *   (b) an explicit server-to-server "verify this reference" call before we
 *       trust a browser redirect.
 *
 * Every webhook event id is stored uniquely, so a replayed delivery is a no-op.
 */

import { db } from "@/db";
import { sql } from "drizzle-orm";

/* --------------------------------- Errors --------------------------------- */

export class PaymentNotConfigured extends Error {
  constructor(provider = "card") {
    super(
      `${
        provider === "crypto" ? "Crypto checkout" : "Card checkout"
      } is not switched on yet — the provider keys are missing. Points unlocking works right now.`
    );
    this.name = "PaymentNotConfigured";
  }
}

/* --------------------------------- Plans ---------------------------------- */

export type PlanId = "starter" | "premium" | "elite";
export type Provider = "korapay" | "crypto" | "points" | "manual";

export interface Plan {
  id: PlanId;
  name: string;
  /** Price in naira. Charged as `priceNgn` for Korapay, `priceNgn / NAIRA_PER_USD` for crypto. */
  priceNgn: number;
  interval: "monthly";
  /** Points price, for players with no card. Deliberately bad value vs cash. */
  pointsPrice: number;
  tagline: string;
  aiRequestsPerDay: number;
  entitlements: string[];
  highlight?: boolean;
}

export const PLANS: Record<PlanId, Plan> = {
  starter: {
    id: "starter",
    name: "Starter",
    priceNgn: 0,
    interval: "monthly",
    pointsPrice: 0,
    tagline: "Everything that keeps the lights on.",
    aiRequestsPerDay: 10,
    entitlements: [
      "10 AI analyst requests a day",
      "3 AI slip codes a day (Sure tier)",
      "Fixtures, form and head-to-head",
      "Save matches and build slips",
      "Community chat",
    ],
  },
  premium: {
    id: "premium",
    name: "Premium",
    priceNgn: 2_500,
    interval: "monthly",
    pointsPrice: 12_000,
    tagline: "The full engine, every market, no waiting.",
    aiRequestsPerDay: 100,
    highlight: true,
    entitlements: [
      "100 AI analyst requests a day",
      "All slip codes — Sure, Value and Moonshot",
      "Full Value Engine (edge %, Kelly stake, closing-line estimate)",
      "Injury, suspension and lineup alerts",
      "Match watch links and live scores",
      "2× points on every action",
      "No ads, priority support",
    ],
  },
  elite: {
    id: "elite",
    name: "Elite",
    priceNgn: 9_000,
    interval: "monthly",
    pointsPrice: 42_000,
    tagline: "For people who treat this like a job.",
    aiRequestsPerDay: 500,
    entitlements: [
      "500 AI analyst requests a day",
      "Everything in Premium",
      "Custom code builder (choose legs, risk band, target odds)",
      "60-minute early access to every code",
      "CSV export of picks and results",
      "3× points on every action",
      "Direct analyst desk",
    ],
  },
};

export const PLAN_ORDER: PlanId[] = ["starter", "premium", "elite"];

/** Used to price the crypto invoice. Live-ish, updated by hand — see PAYMENTS.md. */
export const NAIRA_PER_USD = Number(process.env.NAIRA_PER_USD ?? 1_550);

export interface PlanLimits {
  aiRequestsPerDay: number;
  slipCodesPerDay: number;
  allowedTiers: Array<"sure" | "value" | "moonshot">;
  valueEngine: boolean;
  lineups: boolean;
  customBuilder: boolean;
  earlyAccessMinutes: number;
  pointsMultiplier: number;
  csvExport: boolean;
  payoutFromPoints: number;
  analystDesk: boolean;
}

export const LIMITS: Record<PlanId, PlanLimits> = {
  starter: {
    aiRequestsPerDay: 10,
    slipCodesPerDay: 3,
    allowedTiers: ["sure"],
    valueEngine: false,
    lineups: false,
    customBuilder: false,
    earlyAccessMinutes: 0,
    pointsMultiplier: 1,
    csvExport: false,
    payoutFromPoints: 2_000,
    analystDesk: false,
  },
  premium: {
    aiRequestsPerDay: 100,
    slipCodesPerDay: 25,
    allowedTiers: ["sure", "value", "moonshot"],
    valueEngine: true,
    lineups: true,
    customBuilder: false,
    earlyAccessMinutes: 0,
    pointsMultiplier: 2,
    csvExport: false,
    payoutFromPoints: 1_000,
    analystDesk: false,
  },
  elite: {
    aiRequestsPerDay: 500,
    slipCodesPerDay: 100,
    allowedTiers: ["sure", "value", "moonshot"],
    valueEngine: true,
    lineups: true,
    customBuilder: true,
    earlyAccessMinutes: 60,
    pointsMultiplier: 3,
    csvExport: true,
    payoutFromPoints: 1_000,
    analystDesk: true,
  },
};

/* --------------------------------- Schema --------------------------------- */

let ready = false;

export async function ensureSubscriptionSchema(): Promise<void> {
  if (ready) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_subscriptions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      plan TEXT NOT NULL DEFAULT 'premium',
      status TEXT NOT NULL DEFAULT 'pending',
      reference TEXT UNIQUE NOT NULL,
      amount_ngn INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'NGN',
      provider TEXT NOT NULL DEFAULT 'korapay',
      external_ref TEXT,
      period_start TIMESTAMPTZ,
      period_end TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_payment_events (
      id SERIAL PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'korapay',
      event_id TEXT UNIQUE NOT NULL,
      reference TEXT,
      payload TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  // Later additions, applied idempotently so an existing deployment upgrades.
  await db.execute(sql`ALTER TABLE scraypr_subscriptions ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'korapay';`);
  await db.execute(sql`ALTER TABLE scraypr_subscriptions ADD COLUMN IF NOT EXISTS external_ref TEXT;`);
  await db.execute(sql`ALTER TABLE scraypr_subscriptions ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'NGN';`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scraypr_premium_events (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      ref TEXT NOT NULL DEFAULT '',
      created_at DATE NOT NULL DEFAULT CURRENT_DATE
    );
  `);
  ready = true;
}

/* --------------------------------- Status --------------------------------- */

export interface Subscription {
  plan: PlanId;
  status: "active" | "pending" | "cancelled" | "expired" | "none";
  reference: string | null;
  provider: string | null;
  periodEnd: string | null;
  autoRenew: boolean;
}

export async function subscriptionFor(userId: number): Promise<Subscription> {
  await ensureSubscriptionSchema();
  const res = await db.execute<{
    plan: string;
    status: string;
    reference: string;
    provider: string | null;
    period_end: string | null;
  }>(sql`
    SELECT plan, status, reference, provider, period_end
    FROM scraypr_subscriptions
    WHERE user_id = ${userId}
    ORDER BY (status = 'active') DESC, id DESC
    LIMIT 1
  `);
  const row = res.rows[0];
  if (!row) {
    return {
      plan: "starter",
      status: "none",
      reference: null,
      provider: null,
      periodEnd: null,
      autoRenew: false,
    };
  }
  const expired =
    row.status === "active" && row.period_end ? new Date(row.period_end) < new Date() : false;
  return {
    plan: (expired ? "starter" : (row.plan as PlanId)) ?? "starter",
    status: expired ? "expired" : (row.status as Subscription["status"]),
    reference: row.reference,
    provider: row.provider,
    periodEnd: row.period_end ? new Date(row.period_end).toISOString() : null,
    autoRenew: !expired && row.status === "active",
  };
}

/** Effective plan — the `membership_tier` column is legacy and not trusted. */
export async function effectivePlan(userId: number | null | undefined): Promise<PlanId> {
  if (!userId) return "starter";
  try {
    const sub = await subscriptionFor(userId);
    return sub.status === "active" ? sub.plan : "starter";
  } catch {
    return "starter";
  }
}

export function limitsFor(plan: PlanId): PlanLimits {
  return LIMITS[plan] ?? LIMITS.starter;
}

/* ------------------------------ Provider state ----------------------------- */

const KORAPAY_API = "https://api.korapay.com/merchant/api/v1";
const NOWPAYMENTS_API = "https://api.nowpayments.io/v1";

function korapayKey(): string | null {
  const key = (process.env.KORAPAY_SECRET_KEY ?? "").trim();
  return key.length > 10 ? key : null;
}

function nowPaymentsKey(): string | null {
  const key = (process.env.NOWPAYMENTS_API_KEY ?? "").trim();
  return key.length > 10 ? key : null;
}

export interface ProviderStatus {
  /** Which rails can actually take money right now. */
  korapay: boolean;
  crypto: boolean;
  points: true;
  /** The rail the UI should lead with, given what is configured. */
  preferred: "korapay" | "crypto" | "points";
  /** Human label for the primary button. */
  primaryLabel: string;
}

export function providerStatus(): ProviderStatus {
  const k = korapayKey() !== null;
  const c = nowPaymentsKey() !== null;
  return {
    korapay: k,
    crypto: c,
    points: true,
    preferred: k ? "korapay" : c ? "crypto" : "points",
    primaryLabel: k
      ? "Pay with card or transfer"
      : c
      ? "Pay with crypto (USDT, BTC, ETH)"
      : "Unlock with points",
  };
}

/** Kept for older callers: is ANY cash rail configured? */
export function paymentsConfigured(): boolean {
  return korapayKey() !== null || nowPaymentsKey() !== null;
}

/* -------------------------------- Checkout -------------------------------- */

export interface CheckoutInit {
  reference: string;
  provider: Provider;
  /** Where to send the browser. Null when the rail is not configured. */
  authorizationUrl: string | null;
  plan: Plan;
  /** True when no rail can take money and the client must use points. */
  needsPoints: boolean;
  /** For crypto: the exact coin amount and address, so the UI can show it. */
  crypto?: {
    payCurrency: string;
    payAmount: string;
    payAddress: string;
    expiresAt: string | null;
    invoiceUrl: string;
  };
}

function newReference(userId: number, provider: Provider): string {
  return `scr-${provider === "crypto" ? "c" : "k"}-${userId}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

async function insertPending(
  userId: number,
  plan: Plan,
  reference: string,
  provider: Provider,
  currency: string,
  amount: number
): Promise<void> {
  await ensureSubscriptionSchema();
  await db.execute(sql`
    INSERT INTO scraypr_subscriptions
      (user_id, plan, status, reference, amount_ngn, currency, provider)
    VALUES (${userId}, ${plan.id}, 'pending', ${reference}, ${amount}, ${currency}, ${provider})
  `);
}

/**
 * Korapay: card, bank transfer, USSD and pay-with-bank on one hosted checkout.
 * Amount is in naira (Korapay takes major units, not kobo).
 */
async function startKorapay(
  userId: number,
  plan: Plan,
  email: string,
  callbackUrl: string
): Promise<CheckoutInit> {
  const key = korapayKey();
  const reference = newReference(userId, "korapay");
  await insertPending(userId, plan, reference, "korapay", "NGN", plan.priceNgn);
  if (!key) {
    return { reference, provider: "korapay", authorizationUrl: null, plan, needsPoints: true };
  }

  const res = await fetch(`${KORAPAY_API}/charges/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: plan.priceNgn,
      currency: "NGN",
      reference,
      narration: `Sportykit ${plan.name} — 1 month`,
      // Everything the buyer might actually have in Nigeria.
      channels: ["card", "bank_transfer", "pay_with_bank"],
      default_channel: "card",
      merchant_bears_cost: true,
      customer: { name: email.split("@")[0], email },
      notification_url: `${callbackUrl.replace(/\/premium\/callback$/, "")}/api/webhooks/korapay`,
      redirect_url: callbackUrl,
      metadata: { product: "scraypr-premium", plan: plan.id, user_id: userId },
    }),
    cache: "no-store",
  });

  const data = (await res.json()) as {
    status?: boolean;
    message?: string;
    data?: { checkout_url?: string };
  };
  if (!res.ok || !data.status || !data.data?.checkout_url) {
    throw new Error(data.message || `Korapay refused the checkout (HTTP ${res.status}).`);
  }
  return {
    reference,
    provider: "korapay",
    authorizationUrl: data.data.checkout_url,
    plan,
    needsPoints: false,
  };
}

/**
 * Crypto: a NOWPayments hosted invoice. The buyer picks the coin on their page;
 * we pin USDT-TRC20 because it is the cheapest and most common rail in Nigeria.
 * Price is NGN converted at NAIRA_PER_USD — the invoice is denominated in USD so
 * there is no naira float sitting anywhere.
 */
async function startCrypto(
  userId: number,
  plan: Plan,
  email: string,
  callbackUrl: string,
  payCurrency = "usdttrc20"
): Promise<CheckoutInit> {
  const key = nowPaymentsKey();
  const reference = newReference(userId, "crypto");
  const usd = Math.round((plan.priceNgn / NAIRA_PER_USD) * 100) / 100;
  await insertPending(userId, plan, reference, "crypto", "USD", plan.priceNgn);
  if (!key) {
    return { reference, provider: "crypto", authorizationUrl: null, plan, needsPoints: true };
  }

  const origin = callbackUrl.replace(/\/premium\/callback$/, "");
  const res = await fetch(`${NOWPAYMENTS_API}/invoice`, {
    method: "POST",
    headers: { "x-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      price_amount: usd,
      price_currency: "usd",
      pay_currency: payCurrency,
      order_id: reference,
      order_description: `Sportykit ${plan.name} — 1 month`,
      ipn_callback_url: `${origin}/api/webhooks/crypto`,
      success_url: `${callbackUrl}?reference=${reference}`,
      cancel_url: `${origin}/premium`,
      is_fixed_rate: true,
    }),
    cache: "no-store",
  });

  const data = (await res.json()) as {
    id?: string;
    invoice_url?: string;
    message?: string;
  };
  if (!res.ok || !data.invoice_url) {
    throw new Error(data.message || `The crypto invoice could not be created (HTTP ${res.status}).`);
  }
  return {
    reference,
    provider: "crypto",
    authorizationUrl: data.invoice_url,
    plan,
    needsPoints: false,
    crypto: {
      payCurrency: payCurrency.toUpperCase(),
      payAmount: String(usd),
      payAddress: "",
      expiresAt: null,
      invoiceUrl: data.invoice_url,
    },
  };
}

/**
 * Start a checkout on whichever rail the caller asked for. Defaults to Korapay,
 * falls back to crypto, and reports `needsPoints` when neither is configured —
 * never a fake success.
 */
export async function startCheckout(
  userId: number,
  planId: PlanId,
  email: string,
  callbackUrl: string,
  provider?: Provider,
  payCurrency?: string
): Promise<CheckoutInit> {
  const plan = PLANS[planId];
  if (!plan || plan.priceNgn <= 0) throw new Error("That plan does not need a payment.");

  const chosen: Provider =
    provider === "crypto" || provider === "korapay"
      ? provider
      : korapayKey()
      ? "korapay"
      : nowPaymentsKey()
      ? "crypto"
      : "korapay";

  if (chosen === "crypto") {
    return startCrypto(userId, plan, email, callbackUrl, payCurrency);
  }
  return startKorapay(userId, plan, email, callbackUrl);
}

/* --------------------------------- Verify --------------------------------- */

export interface VerifyResult {
  paid: boolean;
  provider: Provider;
  plan?: PlanId;
  userId?: number;
  amountNgn?: number;
  message: string;
}

/** Corapay: ask the API directly. Used by the callback page and the webhook. */
export async function verifyKorapay(reference: string): Promise<VerifyResult> {
  const key = korapayKey();
  if (!key) return { paid: false, provider: "korapay", message: "Korapay is not configured." };
  const res = await fetch(`${KORAPAY_API}/charges/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
  });
  const data = (await res.json()) as {
    status?: boolean;
    message?: string;
    data?: {
      status?: string;
      amount?: number | string;
      currency?: string;
      metadata?: { plan?: PlanId; user_id?: number };
    };
  };
  if (!data.status || data.data?.status !== "success") {
    return {
      paid: false,
      provider: "korapay",
      message: data.message || "That payment is not successful.",
    };
  }
  const amount = Number(data.data.amount ?? 0);
  return {
    paid: true,
    provider: "korapay",
    plan: data.data.metadata?.plan,
    userId: data.data.metadata?.user_id,
    amountNgn: data.data.currency === "NGN" ? amount : Math.round(amount),
    message: "Payment confirmed.",
  };
}

/** Crypto: ask NOWPayments for the payment tied to our order id. */
export async function verifyCrypto(reference: string): Promise<VerifyResult> {
  const key = nowPaymentsKey();
  await ensureSubscriptionSchema();
  if (!key) return { paid: false, provider: "crypto", message: "Crypto is not configured." };

  // The invoice id is the payment we created; NOWPayments can be queried by it.
  const row = await db.execute<{ external_ref: string | null; plan: string; user_id: number }>(sql`
    SELECT external_ref, plan, user_id FROM scraypr_subscriptions
    WHERE reference = ${reference} LIMIT 1
  `);
  const external = row.rows[0]?.external_ref;
  if (!external) {
    return { paid: false, provider: "crypto", message: "We have no crypto invoice for that reference." };
  }

  const res = await fetch(`${NOWPAYMENTS_API}/payment/${encodeURIComponent(external)}`, {
    headers: { "x-api-key": key },
    cache: "no-store",
  });
  const data = (await res.json()) as {
    payment_status?: string;
    price_amount?: number | string;
    order_id?: string;
    message?: string;
  };
  if (!res.ok) {
    return { paid: false, provider: "crypto", message: data.message || "Could not read that payment." };
  }
  const finished = data.payment_status === "finished";
  return {
    paid: finished,
    provider: "crypto",
    plan: row.rows[0]?.plan as PlanId | undefined,
    userId: row.rows[0]?.user_id,
    amountNgn: Math.round(Number(data.price_amount ?? 0) * NAIRA_PER_USD),
    message: finished
      ? "Crypto payment confirmed."
      : `Crypto payment is ${data.payment_status ?? "not complete"}.`,
  };
}

/** Provider-dispatched verify. */
export async function verifyReference(
  reference: string,
  provider?: Provider
): Promise<VerifyResult> {
  const chosen =
    provider ?? (reference.includes("-c-") ? "crypto" : "korapay");
  return chosen === "crypto" ? verifyCrypto(reference) : verifyKorapay(reference);
}

/* -------------------------------- Activate -------------------------------- */

/** Mark a subscription active for one billing period. Idempotent by reference. */
export async function activateSubscription(
  reference: string,
  opts: { plan?: PlanId; amountNgn?: number; provider?: Provider; externalRef?: string } = {}
): Promise<{ ok: boolean; userId?: number; plan?: PlanId }> {
  await ensureSubscriptionSchema();
  const row = await db.execute<{ id: number; user_id: number; plan: string; status: string }>(sql`
    SELECT id, user_id, plan, status FROM scraypr_subscriptions
    WHERE reference = ${reference} LIMIT 1
  `);
  const sub = row.rows[0];

  // A webhook can arrive for a reference we never issued — then we cannot know
  // who to credit, so we record it and refuse rather than guess.
  if (!sub) return { ok: false };

  if (opts.externalRef) {
    await db.execute(sql`
      UPDATE scraypr_subscriptions SET external_ref = ${opts.externalRef}
      WHERE id = ${sub.id} AND external_ref IS NULL
    `);
  }

  if (sub.status === "active") return { ok: true, userId: sub.user_id, plan: sub.plan as PlanId };

  await db.execute(sql`
    UPDATE scraypr_subscriptions
    SET status = 'active',
        period_start = NOW(),
        period_end = NOW() + INTERVAL '31 days',
        updated_at = NOW()
    WHERE id = ${sub.id}
  `);
  return { ok: true, userId: sub.user_id, plan: sub.plan as PlanId };
}

/** Points-based activation — the no-card path, priced to be worse than cash. */
export async function activateWithPoints(
  userId: number,
  planId: PlanId,
  spend: (n: number) => Promise<boolean>
) {
  const plan = PLANS[planId];
  if (!plan || plan.pointsPrice <= 0) throw new Error("That plan cannot be bought with points.");
  await ensureSubscriptionSchema();
  const reference = `pts-${userId}-${Date.now().toString(36)}`;
  const ok = await spend(plan.pointsPrice);
  if (!ok) return { ok: false, message: "Not enough points for that plan." };
  await db.execute(sql`
    INSERT INTO scraypr_subscriptions
      (user_id, plan, status, reference, amount_ngn, provider, period_start, period_end)
    VALUES (${userId}, ${plan.id}, 'active', ${reference}, 0, 'points',
            NOW(), NOW() + INTERVAL '31 days')
  `);
  return { ok: true, message: `${plan.name} unlocked with points.` };
}

/** Operator grant — comps, refunds, support fixes. Recorded like any payment. */
export async function grantPlan(
  userId: number,
  planId: PlanId,
  days = 31,
  note = "manual grant"
): Promise<{ ok: boolean; message: string }> {
  await ensureSubscriptionSchema();
  const reference = `man-${userId}-${Date.now().toString(36)}`;
  await db.execute(sql`
    INSERT INTO scraypr_subscriptions
      (user_id, plan, status, reference, amount_ngn, provider, period_start, period_end)
    VALUES (${userId}, ${planId}, 'active', ${reference}, 0, 'manual',
            NOW(), NOW() + ${`${days} days`}::interval)
  `);
  return { ok: true, message: `${PLANS[planId].name} granted for ${days} days (${note}).` };
}

/** Record a webhook payload once. Returns false when it is a replay. */
export async function recordPaymentEvent(
  eventId: string,
  reference: string | null,
  payload: string,
  provider = "korapay"
): Promise<boolean> {
  await ensureSubscriptionSchema();
  const res = await db.execute(sql`
    INSERT INTO scraypr_payment_events (provider, event_id, reference, payload)
    VALUES (${provider}, ${eventId}, ${reference}, ${payload})
    ON CONFLICT (event_id) DO NOTHING
    RETURNING id
  `);
  return res.rows.length > 0;
}

/** Find the plan a pending reference belongs to (webhooks carry no metadata). */
export async function referenceDetail(
  reference: string
): Promise<{ userId: number; plan: PlanId; provider: string } | null> {
  await ensureSubscriptionSchema();
  const res = await db.execute<{ user_id: number; plan: string; provider: string }>(sql`
    SELECT user_id, plan, provider FROM scraypr_subscriptions
    WHERE reference = ${reference} LIMIT 1
  `);
  const row = res.rows[0];
  return row ? { userId: row.user_id, plan: row.plan as PlanId, provider: row.provider } : null;
}
