import { db } from "@/db";
import { communities, communityMembers, users } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeeded();
  const [comms, members, me] = await Promise.all([
    db.select().from(communities).orderBy(desc(communities.live), desc(communities.createdAt)),
    db.select().from(communityMembers),
    db.select({ id: users.id }).from(users).where(eq(users.handle, "you")).limit(1),
  ]);
  const myId = me[0]?.id ?? 0;
  return Response.json(
    comms.map((c) => {
      const ms = members.filter((m) => m.communityId === c.id);
      return { ...c, memberCount: ms.length, joined: ms.some((m) => m.userId === myId) };
    })
  );
}

export async function POST(req: Request) {
  await ensureSeeded();
  const body = (await req.json().catch(() => ({}))) as { name?: string; topic?: string; description?: string; fixtureId?: string };
  if (!body.name?.trim()) return Response.json({ error: "Name required" }, { status: 400 });
  const me = await db.select({ id: users.id }).from(users).where(eq(users.handle, "you")).limit(1);
  const myId = me[0]?.id ?? null;
  const [row] = await db
    .insert(communities)
    .values({ name: body.name.trim(), topic: body.topic?.trim() ?? "", description: body.description?.trim() ?? "", fixtureId: body.fixtureId ?? null, createdBy: myId })
    .returning();
  if (myId) await db.insert(communityMembers).values({ communityId: row.id, userId: myId });
  return Response.json({ ...row, memberCount: 1, joined: true });
}