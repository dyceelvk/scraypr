import { db } from "@/db";
import { messages, users, communities } from "@/db/schema";
import { eq, and, asc } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";
import { analyze } from "@/lib/analysis";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureSeeded();
  const sp = new URL(req.url).searchParams;
  const scope = sp.get("scope") ?? "community";
  const channel = sp.get("channel") ?? "";
  if (!channel) return Response.json([]);
  const rows = await db
    .select()
    .from(messages)
    .where(and(eq(messages.scope, scope), eq(messages.channel, channel)))
    .orderBy(asc(messages.createdAt))
    .limit(200);
  return Response.json(rows);
}

export async function POST(req: Request) {
  await ensureSeeded();
  const body = (await req.json().catch(() => ({}))) as { scope?: string; channel?: string; body?: string };
  const text = body.body?.trim();
  if (!text || !body.channel) return Response.json({ error: "Empty message" }, { status: 400 });
  const scope = body.scope ?? "community";
  const [me] = await db.select().from(users).where(eq(users.handle, "you")).limit(1);
  const [msg] = await db
    .insert(messages)
    .values({ scope, channel: body.channel, authorId: me?.id ?? null, authorName: me?.name ?? "You", authorColor: me?.color ?? "#c9f24f", kind: "text", body: text })
    .returning();

  let bot = null;
  if (scope === "community" && (/^\/predict/i.test(text) || /@bot/i.test(text))) {
    const [c] = await db.select().from(communities).where(eq(communities.id, Number(body.channel))).limit(1);
    const a = analyze(c?.fixtureId ? [c.fixtureId] : [], { nonce: Math.floor(Date.now() / 60000) % 97 });
    const leg = a.legs[0];
    const reply = leg
      ? `Room prediction: ${leg.match} → ${leg.pick} @ ${leg.odds.toFixed(2)} · confidence ${leg.confidence}%. Code ${a.code} if you want the full build. Recheck before kickoff.`
      : `No fixture linked to this room yet — try /predict in a match community. General read: ${a.summary} Code ${a.code}.`;
    const [b] = await db
      .insert(messages)
      .values({ scope, channel: body.channel, authorId: null, authorName: "Tactico", authorColor: "#5fd4e0", kind: "bot", body: reply })
      .returning();
    bot = b;
  }
  return Response.json({ message: msg, bot });
}