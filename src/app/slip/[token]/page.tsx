import type { Metadata } from "next";
import { SharedSlipView } from "@/components/SharedSlipView";

export const dynamic = "force-dynamic";

/**
 * Public, read-only rendering of a shared booking slip.
 *
 * Uses the same Scraypr card language as the in-app slip so a forwarded link
 * looks like the app rather than a generic web page. Branding comes from the
 * real `ScrayprLogo` component — nothing is re-drawn here.
 */
export const metadata: Metadata = {
  title: "Shared Booking Slip — Scraypr",
  description:
    "A booking slip shared from Scraypr. Predict • Win • Enjoy.",
};

export default async function SharedSlipPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <SharedSlipView token={token} />;
}
