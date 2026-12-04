import { db } from "@/db";
import { botJobs } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { analyze, fixturesForCode } from "@/lib/analysis";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { fixtureIds?: string[]; code?: string; nonce?: number };
  const ids = body.fixtureIds?.length ? body.fixtureIds : body.code ? fixturesForCode(body.code) : [];
  const result = analyze(ids, { nonce: body.nonce ?? 0, seedCode: body.code });
  try {
    await ensureSeeded();
    await db.insert(botJobs).values([
      { agent: "scout", kind: "crawl", label: `Crawled ${result.sourcesScanned} sources for ${result.legs.length} fixture(s)${body.code ? ` · code ${body.code.toUpperCase()}` : ""}`, status: "done" },
      { agent: "tactico", kind: "analysis", label: `Model refresh — confidence ${result.confidence}% · risk ${result.risk}${result.nonce > 0 ? " · RECHECK" : ""}`, status: "done" },
      { agent: "closer", kind: "code", label: `Booking code ${result.code} locked at ${result.combinedOdds.toFixed(2)} combined odds`, status: "done" },
    ]);
  } catch {
    /* analysis still returns if DB is unavailable */
  }
  return Response.json(result);
}