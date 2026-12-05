import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const revalidate = 3600;

/**
 * GET /api/media/oembed?id=<youtubeId>
 *
 * Not every upload allows embedding — leagues and broadcasters often switch it
 * off. Rather than show a dead "Video unavailable" frame, Explore asks first:
 * if oEmbed answers, the clip can be previewed in place; otherwise the card
 * stays a poster and the tap goes to the channel.
 */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) {
    return NextResponse.json({ status: "error", embeddable: false }, { status: 400 });
  }

  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}&format=json`,
      {
        headers: { "User-Agent": "SportykitBot/1.0 (+https://sportykit.vercel.app)" },
        next: { revalidate: 3600 },
      }
    );
    return NextResponse.json(
      { status: "ok", embeddable: res.ok },
      { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } }
    );
  } catch {
    return NextResponse.json({ status: "ok", embeddable: false });
  }
}
