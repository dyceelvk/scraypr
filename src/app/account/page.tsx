import type { Metadata } from "next";
import { ScrayprApp } from "@/components/ScrayprApp";

/**
 * /account — the same app, opened on the account screen. Real routes (not a
 * rewrite) so the address bar, a refresh and the back button all keep the
 * person inside Scraypr.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account · Scraypr",
};

export default function Page() {
  return <ScrayprApp initialScreen="account" />;
}
