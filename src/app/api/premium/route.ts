import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { profileFor } from "@/lib/social";
import {
  PLANS,
  PLAN_ORDER,
  PlanId,
  activateWithPoints,
  effectivePlan,
  limitsFor,
  paymentsConfigured,
  providerStatus,
  startCheckout,
  subscriptionFor,
  type Provider,
} from "@/lib/premium";
import { adjustPoints, pointsFor } from "@/lib/points";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * /api/premium
 *   GET                        → plans, current subscription, effective limits
 *   POST { action: "checkout", plan, provider? } → hosted checkout URL
 *   POST { action: "pay_with_points", plan } → no-card activation
 */
export async function GET() {
  const session = await getSession();
  const sub = session ? await subscriptionFor(session.userId) : null;
  const plan = await effectivePlan(session?.userId);
  return NextResponse.json({
    status: "ok",
    plans: PLAN_ORDER.map((id) => PLANS[id]),
    subscription: sub,
    plan,
    limits: limitsFor(plan),
    paymentsConfigured: paymentsConfigured(),
    // Which rails can actually take money right now, and which to lead with.
    providers: providerStatus(),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ status: "error", message: "Sign in first." }, { status: 401 });
  }

  let body: {
    action?: string;
    plan?: string;
    origin?: string;
    provider?: string;
    payCurrency?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid request." }, { status: 400 });
  }

  const planId = body.plan as PlanId | undefined;
  if (!planId || !(planId in PLANS)) {
    return NextResponse.json({ status: "error", message: "Unknown plan." }, { status: 400 });
  }

  const profile = await profileFor(session.userId);

  // Let the user test/keep a plan without paying (operator only, never client-trusted).
  if (body.action === "cancel") {
    await import("@/lib/premium").then(({ ensureSubscriptionSchema }) => ensureSubscriptionSchema());
    await (await import("@/db")).db.execute(
      (await import("drizzle-orm")).sql`
        UPDATE scraypr_subscriptions SET status = 'cancelled', updated_at = NOW()
        WHERE user_id = ${session.userId} AND status = 'active'
      `
    );
    return NextResponse.json({
      status: "ok",
      message: "Subscription cancelled. You keep access until the period ends.",
    });
  }

  if (body.action === "checkout") {
    const plan = PLANS[planId];
    if (plan.priceNgn <= 0) {
      return NextResponse.json({ status: "error", message: "That plan is free." }, { status: 400 });
    }
    const origin = (body.origin || "").replace(/\/$/, "");
    const callbackUrl = `${origin}/premium/callback`;
    try {
      const init = await startCheckout(
        session.userId,
        planId,
        profile?.fullName ? `${profile.username}@sportykit.app` : `${profile?.username ?? "player"}@sportykit.app`,
        callbackUrl,
        body.provider as Provider | undefined,
        body.payCurrency
      );
      return NextResponse.json({
        status: "ok",
        reference: init.reference,
        authorizationUrl: init.authorizationUrl,
        needsPoints: init.needsPoints,
        plan: init.plan,
        provider: init.provider,
        crypto: init.crypto,
        message: init.needsPoints
          ? "No cash rail is configured yet — use points instead."
          : "Redirecting to secure checkout…",
      });
    } catch (error) {
      return NextResponse.json({
        status: "error",
        message: error instanceof Error ? error.message : "Could not start checkout.",
        paymentsConfigured: paymentsConfigured(),
      }, { status: 502 });
    }
  }

  if (body.action === "pay_with_points") {
    try {
      const summary = await pointsFor(session.userId);
      const price = PLANS[planId].pointsPrice;
      if (summary.points < price) {
        return NextResponse.json({
          status: "error",
          message: `You need ${price.toLocaleString()} points — you have ${summary.points.toLocaleString()}.`,
        }, { status: 400 });
      }
      const result = await activateWithPoints(session.userId, planId, async (cost) => {
        await adjustPoints(session.userId, -cost, "premium_purchase", `${PLANS[planId].name} (1 month)`);
        return true;
      });
      return NextResponse.json({ status: "ok", ...result, plan: planId });
    } catch (error) {
      return NextResponse.json({
        status: "error",
        message: error instanceof Error ? error.message : "Could not activate the plan.",
      }, { status: 500 });
    }
  }

  return NextResponse.json({ status: "error", message: "Unknown action." }, { status: 400 });
}
