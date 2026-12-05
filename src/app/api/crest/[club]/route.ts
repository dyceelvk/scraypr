import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/media/scraypr/wiki/<club>?src=<upload.wikimedia.org url>
 *
 * Crest proxy for clubs the bundled library has no file for. The browser only
 * ever talks to Sportykit; this route fetches the club's own badge image from
 * Wikimedia once and hands the bytes back with a long cache header.
 *
 * Only the Wikimedia upload host is accepted, so the endpoint can never be
 * turned into an open proxy.
 */
const ALLOWED =
  /^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\//i;
// Commons file paths redirect to the CDN and are just as safe to follow.
const ALLOWED_COMMONS = /^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\//i;
const memory = new Map<string, { at: number; body: Buffer; type: string }>();
const TTL = 1000 * 60 * 60 * 24 * 7;

/** Lead image of a club's English Wikipedia article, resolved on demand. */
async function resolveFromWikipedia(name: string): Promise<string | null> {
  try {
    const title = encodeURIComponent(name.replace(/ /g, "_"));
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${title}?redirect=true`,
      {
        headers: { "User-Agent": "SportykitBot/1.0 (+https://sportykit.vercel.app)" },
        signal: AbortSignal.timeout(4000),
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      type?: string;
      originalimage?: { source?: string };
      thumbnail?: { source?: string };
    };
    if (data.type === "disambiguation") return null;
    return data.thumbnail?.source ?? data.originalimage?.source ?? null;
  } catch {
    return null;
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ club: string }> }
) {
  const { club } = await params;
  // Without an explicit source, look the club's badge up by name — the crest
  // fallback the UI calls with just a club name.
  const src = req.nextUrl.searchParams.get("src") ?? (await resolveFromWikipedia(club)) ?? "";
  if (!ALLOWED.test(src) && !ALLOWED_COMMONS.test(src)) {
    return new NextResponse("Not allowed", { status: 400 });
  }

  const hit = memory.get(src);
  if (hit && Date.now() - hit.at < TTL) {
    return new NextResponse(new Uint8Array(hit.body) as unknown as BodyInit, {
      status: 200,
      headers: {
        "Content-Type": hit.type,
        "Cache-Control": "public, max-age=604800, immutable",
      },
    });
  }

  try {
    // Uploads sometimes carry tracking params that break the CDN's signature.
    const thumb = src.split("?")[0];
    const res = await fetch(thumb, {
      headers: { "User-Agent": "SportykitBot/1.0 (+https://sportykit.vercel.app)" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return new NextResponse("Not found", { status: 404 });
    const body = Buffer.from(await res.arrayBuffer());
    const type = res.headers.get("content-type") ?? "image/png";
    if (memory.size > 4000) memory.clear();
    memory.set(src, { at: Date.now(), body, type });
    return new NextResponse(new Uint8Array(body) as unknown as BodyInit, {
      status: 200,
      headers: { "Content-Type": type, "Cache-Control": "public, max-age=604800, immutable" },
    });
  } catch (err) {
    console.error("[wiki-crest] failed", err);
    return new NextResponse("Not found", { status: 404 });
  }
}
