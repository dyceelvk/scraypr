import { db } from "@/db";
import { users, telemetry, botJobs, slips, slipLegs, communities } from "@/db/schema";
import { desc } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { isAdminRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!isAdminRequest(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  await ensureSeeded();
  const [allUsers, tele, jobs, allSlips, legs, comms] = await Promise.all([
    db.select().from(users).orderBy(desc(users.lastSeen)),
    db.select().from(telemetry).orderBy(desc(telemetry.createdAt)).limit(60),
    db.select().from(botJobs).orderBy(desc(botJobs.createdAt)).limit(40),
    db.select().from(slips).orderBy(desc(slips.createdAt)),
    db.select().from(slipLegs),
    db.select().from(communities),
  ]);
  const regions = new Map<string, number>();
  for (const u of allUsers) {
    const key = u.country || "Unknown";
    regions.set(key, (regions.get(key) ?? 0) + 1);
  }
  return Response.json({
    stats: {
      totalUsers: allUsers.length,
      onlineNow: allUsers.filter((u) => u.online).length,
      countries: regions.size,
      communities: comms.length,
      slipsTraced: allSlips.length,
      slipsWon: allSlips.filter((s) => s.status === "won").length,
      slipsCut: allSlips.filter((s) => s.status === "cut").length,
      slipsLost: allSlips.filter((s) => s.status === "lost").length,
      pageViews: tele.length,
    },
    regions: [...regions.entries()].map(([country, count]) => ({ country, count })).sort((a, b) => b.count - a.count),
    users: allUsers,
    telemetry: tele,
    jobs,
    slips: allSlips.map((s) => ({ ...s, legs: legs.filter((l) => l.slipId === s.id) })),
  });
}