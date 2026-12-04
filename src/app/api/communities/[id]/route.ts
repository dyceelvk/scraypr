import { db } from "@/db";
import { communities, communityMembers, users } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { VIDEOS } from "@/lib/data";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  await ensureSeeded();
  const { id } = await params;
  const cid = Number(id);
  const [c] = await db.select().from(communities).where(eq(communities.id, cid)).limit(1);
  if (!c) return Response.json({ error: "Not found" }, { status: 404 });
  const members = await db
    .select({ id: users.id, handle: users.handle, name: users.name, code: users.code, color: users.color, online: users.online })
    .from(communityMembers)
    .innerJoin(users, eq(communityMembers.userId, users.id))
    .where(eq(communityMembers.communityId, cid));
  const me = await db.select({ id: users.id }).from(users).where(eq(users.handle, "you")).limit(1);
  const myId = me[0]?.id ?? 0;
  return Response.json({ ...c, members, memberCount: members.length, joined: members.some((m) => m.id === myId) });
}

export async function PATCH(req: Request, { params }: Ctx) {
  await ensureSeeded();
  const { id } = await params;
  const cid = Number(id);
  const body = (await req.json().catch(() => ({}))) as { action?: string; userId?: number; live?: boolean };
  const me = await db.select({ id: users.id }).from(users).where(eq(users.handle, "you")).limit(1);
  const myId = me[0]?.id ?? 0;

  if (body.action === "join" && myId) {
    const existing = await db.select().from(communityMembers).where(and(eq(communityMembers.communityId, cid), eq(communityMembers.userId, myId))).limit(1);
    if (!existing.length) await db.insert(communityMembers).values({ communityId: cid, userId: myId });
  } else if (body.action === "leave" && myId) {
    await db.delete(communityMembers).where(and(eq(communityMembers.communityId, cid), eq(communityMembers.userId, myId)));
  } else if (body.action === "addMember" && body.userId) {
    const existing = await db.select().from(communityMembers).where(and(eq(communityMembers.communityId, cid), eq(communityMembers.userId, body.userId))).limit(1);
    if (!existing.length) await db.insert(communityMembers).values({ communityId: cid, userId: body.userId });
  } else if (body.action === "live") {
    const live = Boolean(body.live);
    await db.update(communities).set({ live, streamSrc: live ? VIDEOS[0].src : null }).where(eq(communities.id, cid));
  }
  return Response.json({ ok: true });
}