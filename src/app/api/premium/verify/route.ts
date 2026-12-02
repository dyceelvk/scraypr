import { NextRequest, NextResponse } from "next/server";
import { verifyReference, type Provider } from "@/lib/premium";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * /api/premium/verify?reference=…
 *
 * The processor redirects the buyer back to `/premium/callback?reference=…`. A redirect
 * proves nothing on its own (anyone can craft the URL), so the server asks
 * the processor directly whether that reference is actually paid before unlocking.
 */
export async function GET(req: NextRequest) {
  const reference = req.nextUrl.searchParams.get("reference");
  const providerParam = req.nextUrl.searchParams.get("provider");
  const provider =
    providerParam === "crypto" || providerParam === "korapay"
      ? (providerParam as Provider)
      : undefined;
  if (!reference) {
    return NextResponse.json({ status: "error", message: "Missing reference." }, { status: 400 });
  }
  try {
    const result = await verifyReference(reference, provider);
    if (!result.paid) {
      return NextResponse.json(
        { status: "error", message: result.message },
        { status: 402 }
      );
    }
    // Deferred import keeps the module graph small for the callback path.
    const { activateSubscription } = await import("@/lib/premium");
    const activated = await activateSubscription(reference, {
      plan: result.plan,
      amountNgn: result.amountNgn,
      provider: result.provider,
    });
    return NextResponse.json({
      status: "ok",
      paid: true,
      plan: activated.plan ?? result.plan ?? "premium",
      message: "Payment confirmed — your plan is active.",
      provider: result.provider,
    });
  } catch (error) {
    return NextResponse.json(
      { status: "error", message: error instanceof Error ? error.message : "Verification failed." },
      { status: 500 }
    );
  }
}
