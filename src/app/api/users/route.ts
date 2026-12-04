import { db } from "@/db";
import { users } from "@/db/schema";
import { ilike, or, ne, and } from "drizzle-orm";
import { ensureSeeded } from "@/lib/seed";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await ensureSeeded();
  const q = new URL(req.url).searchParams.get("q")?.trim();
  const rows = q
    ? await db
        .select()
        .from(users)
        .where(and(or(ilike(users.handle, `%${q}%`), ilike(users.name, `%${q}%`), ilike(users.code, `%${q}%`)), ne(users.handle, "you")))
        .limit(8)
    : await db.select().from(users).limit(50);
  return Response.json(
    rows.map((u) => ({ id: u.id, handle: u.handle, name: u.name, code: u.code, color: u.color, city: u.city, country: u.country, online: u.online }))
  );
}