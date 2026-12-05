import type { Metadata } from "next";
import { SportykitApp } from "@/components/SportykitApp";

/**
 * /kwov — the same app, opened on the explore screen. Real routes (not a
 * rewrite) so the address bar, a refresh and the back button all keep the
 * person inside Sportykit.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kwov · Sportykit",
};

export default function Page() {
  return <SportykitApp initialScreen="explore" />;
}
