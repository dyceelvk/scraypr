import { db } from "@/db";
import { dmThreads, messages, users } from "@/db/schema";
import { eq, or, and, desc } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

async function meId() {
  const [me] = await db.select({ id: users.id }).from(users).where(eq(users.handle, "you")).limit(1);
  return me?.id ?? 0;
}

export async function GET() {
  await ensureSeeded();
  const myId = await meId();
  const threads = await db.select().from(dmThreads).where(or(eq(dmThreads.aId, myId), eq(dmThreads.bId, myId)));
  const allUsers = await db.select().from(users);
  const out = [];
  for (const t of threads) {
    const otherId = t.aId === myId ? t.bId : t.aId;
    const other = allUsers.find((u) => u.id === otherId);
    const [last] = await db
      .select()
      .from(messages)
      .where(and(eq(messages.scope, "dm"), eq(messages.channel, String(t.id))))
      .orderBy(desc(messages.createdAt))
      .limit(1);
    out.push({ id: t.id, other: other ? { id: other.id, handle: other.handle, name: other.name, code: other.code, color: other.color, online: other.online } : null, last: last ?? null });
  }
  out.sort((a, b) => (b.last?.createdAt?.getTime() ?? 0) - (a.last?.createdAt?.getTime() ?? 0));
  return Response.json(out);
}

export async function POST(req: Request) {
  await ensureSeeded();
  const body = (await req.json().catch(() => ({}))) as { otherId?: number };
  if (!body.otherId) return Response.json({ error: "otherId required" }, { status: 400 });
  const myId = await meId();
  const [existing] = await db
    .select()
    .from(dmThreads)
    .where(or(and(eq(dmThreads.aId, myId), eq(dmThreads.bId, body.otherId)), and(eq(dmThreads.aId, body.otherId), eq(dmThreads.bId, myId))))
    .limit(1);
  if (existing) return Response.json({ id: existing.id });
  const [t] = await db.insert(dmThreads).values({ aId: myId, bId: body.otherId }).returning();
  return Response.json({ id: t.id });
}