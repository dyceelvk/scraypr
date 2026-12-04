import { db } from "@/db";
import { slips, slipLegs, botJobs } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { fixtureById } from "@/lib/data";

export const dynamic = "force-dynamic";

async function listAll() {
  const all = await db.select().from(slips).orderBy(desc(slips.createdAt));
  const legs = await db.select().from(slipLegs);
  return all.map((s) => ({ ...s, legs: legs.filter((l) => l.slipId === s.id) }));
}

export async function GET() {
  await ensureSeeded();
  return Response.json(await listAll());
}

export async function POST(req: Request) {
  await ensureSeeded();
  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    code?: string;
    stake?: number;
    confidence?: number;
    legs?: { fixtureId: string; market: string; pick: string; odds: number }[];
  };

  if (body.action === "sync") {
    const open = await db.select().from(slips).where(eq(slips.owner, "you"));
    let advanced = 0;
    for (const s of open) {
      if (s.status === "tracking") {
        await db.update(slips).set({ status: "live", updatedAt: new Date() }).where(eq(slips.id, s.id));
        await db.update(slipLegs).set({ status: "live" }).where(eq(slipLegs.slipId, s.id));
        advanced++;
      } else if (s.status === "live") {
        const seed = s.code.split("").reduce((a, c) => a + c.charCodeAt(0), s.id);
        const roll = (seed % 100) / 100;
        const outcome = roll < 0.52 ? "won" : roll < 0.76 ? "cut" : "lost";
        const legs = await db.select().from(slipLegs).where(eq(slipLegs.slipId, s.id));
        const loseIdx = seed % Math.max(1, legs.length);
        for (let i = 0; i < legs.length; i++) {
          const lost = outcome === "won" ? false : outcome === "cut" ? i === loseIdx : i === loseIdx || (legs.length > 2 && i === (loseIdx + 1) % legs.length);
          await db.update(slipLegs).set({ status: lost ? "lost" : "won" }).where(eq(slipLegs.id, legs[i].id));
        }
        await db.update(slips).set({ status: outcome, updatedAt: new Date() }).where(eq(slips.id, s.id));
        advanced++;
        await db.insert(botJobs).values({ agent: "tracer", kind: "trace", label: `Slip ${s.code} settled ${outcome.toUpperCase()} — ${legs.length} legs traced to full time`, status: "done" });
      }
    }
    await db.insert(botJobs).values({ agent: "tracer", kind: "trace", label: `Trace sync complete — ${advanced} slip(s) advanced`, status: "done" });
    return Response.json({ advanced, slips: await listAll() });
  }

  if (!body.code || !body.legs?.length) return Response.json({ error: "code and legs required" }, { status: 400 });
  const totalOdds = +body.legs.reduce((a, l) => a * l.odds, 1).toFixed(2);
  const [row] = await db
    .insert(slips)
    .values({ code: body.code, owner: "you", stake: body.stake ?? 0, totalOdds, confidence: body.confidence ?? 0, status: "tracking" })
    .returning();
  for (const l of body.legs) {
    const f = fixtureById(l.fixtureId);
    await db.insert(slipLegs).values({ slipId: row.id, fixtureId: l.fixtureId, match: f ? `${f.home} vs ${f.away}` : l.fixtureId, market: l.market, pick: l.pick, odds: l.odds, status: "pending" });
  }
  await db.insert(botJobs).values({ agent: "tracer", kind: "trace", label: `Code ${body.code} registered — trace armed, watching for kickoff`, status: "running" });
  return Response.json({ ...row, legs: await db.select().from(slipLegs).where(eq(slipLegs.slipId, row.id)) });
}