import type { Metadata } from "next";
import { isAdmin } from "@/lib/admin";
import { getSession } from "@/lib/session";
import { AdminDashboard } from "@/components/AdminDashboard";

/**
 * /admin — the RielOS console: the operator board for Sportykit. Not linked
 * anywhere in the app's navigation and
 * marked noindex. Access is granted only to an admin session (ADMIN_EMAILS env or
 * is_admin in the database); everyone else gets the same page-not-found treatment.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "RielOS Console",
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminPage() {
  const allowed = await isAdmin().catch(() => false);
  if (!allowed) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-[var(--sf-shell)] px-6 text-center text-slate-300">
        <div>
          <h1 className="text-lg font-extrabold text-white">Not found</h1>
          <p className="mt-2 text-sm">This page does not exist.</p>
        </div>
      </main>
    );
  }
  const session = await getSession().catch(() => null);
  return <AdminDashboard viewer={session ? `signed in as user ${session.userId}` : "token access"} />;
}
