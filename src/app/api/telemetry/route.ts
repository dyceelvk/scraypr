import { db } from "@/db";
import { telemetry, users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

/* Standard server-side request analytics: IP + coarse geo from proxy headers.
   Admin-only visibility via /api/admin/overview. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { path?: string };
  const h = req.headers;
  const fwd = h.get("x-forwarded-for");
  const ip = (fwd ? fwd.split(",")[0].trim() : null) ?? h.get("x-real-ip") ?? h.get("cf-connecting-ip") ?? "127.0.0.1";
  const isLocal = ip === "127.0.0.1" || ip === "::1" || ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("172.");
  const city = h.get("x-vercel-ip-city") ?? h.get("cf-ipcity") ?? (isLocal ? "Local network" : "");
  const country = h.get("x-vercel-ip-country") ?? h.get("cf-ipcountry") ?? (isLocal ? "DEV" : "");
  const region = h.get("x-vercel-ip-country-region") ?? (isLocal ? "Sandbox" : "");
  const path = body.path ?? "/";
  const ua = h.get("user-agent") ?? "";
  try {
    await ensureSeeded();
    await db.insert(telemetry).values({ handle: "you", ip, city, country, region, path, ua });
    await db
      .update(users)
      .set({ online: true, lastSeen: new Date(), ip: isLocal ? undefined : ip, city: city || undefined, country: country || undefined, region: region || undefined })
      .where(eq(users.handle, "you"));
  } catch {
    /* never block navigation on analytics */
  }
  return Response.json({ ok: true });
}