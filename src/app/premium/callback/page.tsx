import Link from "next/link";
import { verifyReference, PLANS } from "@/lib/premium";

export const dynamic = "force-dynamic";

/**
 * The processor sends the buyer back here. The reference in the URL is only a claim —
 * we verify it against the processor before showing a success screen, and the same
 * server call is what activates the plan. A forged `?reference=` renders the
 * failure state and unlocks nothing.
 */
export default async function PremiumCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string; trxref?: string; provider?: string }>;
}) {
  const params = await searchParams;
  const reference = params.reference ?? params.trxref ?? "";
  const provider =
    params.provider === "crypto" || params.provider === "korapay"
      ? (params.provider as "crypto" | "korapay")
      : reference.includes("-c-")
      ? ("crypto" as const)
      : ("korapay" as const);

  let ok = false;
  let message = "We could not find that payment.";
  let planName = "";

  if (reference) {
    try {
      const result = await verifyReference(reference, provider);
      ok = result.paid;
      message = result.message;
      if (result.paid) {
        const { activateSubscription } = await import("@/lib/premium");
        const activated = await activateSubscription(reference, {
          plan: result.plan,
          amountNgn: result.amountNgn,
          provider: result.provider,
        });
        const plan = PLANS[(activated.plan ?? result.plan ?? "premium") as keyof typeof PLANS];
        planName = plan?.name ?? "Premium";
        message = `${planName} is now active.`;
      }
    } catch (error) {
      message = error instanceof Error ? error.message : "Verification failed.";
    }
  }

  return (
    <main className="min-h-[100dvh] bg-[var(--sf-shell)] text-white flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-[24px] p-6 border border-white/10 bg-[linear-gradient(150deg,var(--sf-raise),var(--sf-panel))] text-center">
        <div
          className={`mx-auto w-14 h-14 rounded-full flex items-center justify-center text-2xl font-extrabold ${
            ok ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"
          }`}
        >
          {ok ? "✓" : "!"}
        </div>
        <h1 className="mt-4 text-xl font-extrabold">
          {ok ? "Payment confirmed" : "Payment not completed"}
        </h1>
        <p className="mt-2 text-[13px] text-slate-300">{message}</p>
        {reference && (
          <p className="mt-2 text-[10px] text-slate-500 break-all">Ref: {reference}</p>
        )}
        <Link
          href="/"
          className="mt-5 inline-flex w-full items-center justify-center py-3 rounded-2xl bg-[linear-gradient(135deg,var(--sf-accent),var(--sf-accent))] text-white text-sm font-extrabold"
        >
          Back to Sportykit
        </Link>
      </div>
    </main>
  );
}
