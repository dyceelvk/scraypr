import { db } from "@/db";
import { sql } from "drizzle-orm";
import { SportykitApp } from "@/components/SportykitApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  try {
    // Warm the pooler with a short cap: a slow cold start here used to leave the
    // first paint waiting long enough that the client effect had not even run.
    await Promise.race([
      db.execute(sql`select 1`),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch (err) {
    console.error("Database warmup notice:", err);
  }

  return <SportykitApp />;
}
