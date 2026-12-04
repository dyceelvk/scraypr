import { db } from "@/db";
import { users, communities, communityMembers, messages, dmThreads, slips, slipLegs, botJobs, telemetry } from "@/db/schema";
import { AGENTS, DEMO_USERS, DEMO_COMMUNITIES, SEED_MESSAGES, SEED_SLIPS, SEED_JOBS, SEED_TELEMETRY, fixtureById } from "./data";

let seedPromise: Promise<void> | null = null;

export function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = doSeed().catch((e) => {
      seedPromise = null;
      throw e;
    });
  }
  return seedPromise;
}

const ago = (mins: number) => new Date(Date.now() - mins * 60000);

async function doSeed() {
  const existing = await db.select({ id: users.id }).from(users).limit(1);
  if (existing.length > 0) return;

  const inserted = await db
    .insert(users)
    .values(
      DEMO_USERS.map((u) => ({
        handle: u.handle,
        name: u.name,
        code: u.code,
        color: u.color,
        city: u.city,
        country: u.country,
        region: u.region,
        ip: u.ip,
        online: u.online,
        lastSeen: ago(u.lastSeenMin),
      }))
    )
    .returning();
  const byHandle = new Map(inserted.map((u) => [u.handle, u]));
  const agentColor = (name: string) => AGENTS.find((a) => a.id === name)?.color ?? "#5fd4e0";

  const communityIds = new Map<string, number>();
  for (const c of DEMO_COMMUNITIES) {
    const [row] = await db
      .insert(communities)
      .values({
        name: c.name,
        topic: c.topic,
        fixtureId: c.fixtureId,
        description: c.description,
        live: c.live,
        streamSrc: c.streamSrc,
        createdBy: byHandle.get("rielinos")?.id ?? null,
      })
      .returning();
    communityIds.set(c.name, row.id);
    for (const h of c.members) {
      const u = byHandle.get(h);
      if (u) await db.insert(communityMembers).values({ communityId: row.id, userId: u.id });
    }
  }

  const threadIds = new Map<string, number>();
  for (const key of ["dm:you:kwame_b", "dm:you:adaeze"]) {
    const [, , other] = key.split(":");
    const a = byHandle.get("you");
    const b = byHandle.get(other);
    if (a && b) {
      const [t] = await db.insert(dmThreads).values({ aId: a.id, bId: b.id }).returning();
      threadIds.set(key, t.id);
    }
  }

  for (const m of SEED_MESSAGES) {
    let channel = "";
    if (m.scope === "community") channel = String(communityIds.get(m.channel) ?? 0);
    else channel = String(threadIds.get(m.channel) ?? 0);
    if (channel === "0") continue;
    const u = byHandle.get(m.author);
    const isBot = m.kind === "bot";
    await db.insert(messages).values({
      scope: m.scope,
      channel,
      authorId: u?.id ?? null,
      authorName: isBot ? AGENTS.find((a) => a.id === m.author)?.name ?? "Tactico" : u?.name ?? m.author,
      authorColor: isBot ? agentColor(m.author) : u?.color ?? "#c9f24f",
      kind: m.kind,
      body: m.body,
      createdAt: ago(m.minsAgo),
    });
  }

  for (const s of SEED_SLIPS) {
    const totalOdds = +s.legs.reduce((acc, l) => acc * l.odds, 1).toFixed(2);
    const [row] = await db
      .insert(slips)
      .values({ code: s.code, owner: s.owner, stake: s.stake, totalOdds, confidence: s.confidence, status: s.status, createdAt: ago(s.minsAgo), updatedAt: ago(Math.max(0, s.minsAgo - 90)) })
      .returning();
    for (const l of s.legs) {
      const f = fixtureById(l.fixtureId);
      await db.insert(slipLegs).values({ slipId: row.id, fixtureId: l.fixtureId, match: f ? `${f.home} vs ${f.away}` : l.fixtureId, market: l.market, pick: l.pick, odds: l.odds, status: l.status });
    }
  }

  for (const j of SEED_JOBS) {
    await db.insert(botJobs).values({ agent: j.agent, kind: j.kind, label: j.label, status: j.status, createdAt: ago(j.minsAgo) });
  }

  for (const t of SEED_TELEMETRY) {
    const u = DEMO_USERS.find((x) => x.handle === t.handle);
    if (!u) continue;
    await db.insert(telemetry).values({ handle: t.handle, ip: u.ip, city: u.city, country: u.country, region: u.region, path: t.path, ua: "Scraypr/1.0 (demo session)", createdAt: ago(t.minsAgo) });
  }
}