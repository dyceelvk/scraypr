import type { Metadata } from "next";
import { ScrayprApp } from "@/components/ScrayprApp";

/**
 * /board — the same app, opened on the booking screen. Real routes (not a
 * rewrite) so the address bar, a refresh and the back button all keep the
 * person inside Scraypr.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Board · Scraypr",
};

export default function Page() {
  return <ScrayprApp initialScreen="booking" />;
}
