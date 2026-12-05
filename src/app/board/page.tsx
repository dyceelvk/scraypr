import type { Metadata } from "next";
import { SportykitApp } from "@/components/SportykitApp";

/**
 * /board — the same app, opened on the booking screen. Real routes (not a
 * rewrite) so the address bar, a refresh and the back button all keep the
 * person inside Sportykit.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Board · Sportykit",
};

export default function Page() {
  return <SportykitApp initialScreen="booking" />;
}
