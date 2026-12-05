import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const revalidate = 600;

/**
 * GET /api/media
 *
 * The video half of Explore. Every channel below publishes a public Atom feed
 * for its uploads (no key, no scraping of watch pages), so we read the feed,
 * keep the id / title / thumbnail / publish time, and send the reader to the
 * channel to watch. We never rehost a clip.
 *
 * Channels are picked for this audience: world football news (Sky Sports,
 * talkSPORT, ESPN, GOAL), the competitions themselves (Premier League, CAF) and
 * the African broadcaster most of our users already watch (SuperSport).
 */
const CHANNELS: { id: string; name: string }[] = [
  { id: "UCZ7wY7MRDSygp63HIEfdQZA", name: "Sky Sports Football" },
  { id: "UCNAf1k0yIjyGu3k9BwAg3lg", name: "Sky Sports Premier League" },
  { id: "UCWw6scNyopJ0yjMu1SyOEyw", name: "talkSPORT" },
  { id: "UC6c1z7bA__85CIWZ_jpCK-Q", name: "ESPN FC" },
  { id: "UCG5qGWdu8nIRZqJ_GgDwQ-w", name: "Premier League" },
  { id: "UCgTZ0uSy3rQRWl9eJM8z4pQ", name: "SuperSport" },
  { id: "UCxHhmPOEt4Gv5yRnCJCv2IQ", name: "CAF" },
  { id: "UCjVd6vTuoAYLFYvX5TSK1aA", name: "GOAL" },
  { id: "UCjXIw1GlwaY1IzpW_jN9iCQ", name: "The Overlap" },
];

interface Video {
  id: string;
  title: string;
  channel: string;
  url: string;
  thumbnail: string | null;
  publishedAt: string | null;
  description: string;
}

function decodeEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pick(block: string, tag: string): string | null {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i");
  const m = block.match(re);
  return m ? decodeEntities(m[1]) : null;
}

function parseFeed(xml: string, channel: string): Video[] {
  const entries = xml.match(/<entry[\s\S]*?<\/entry>/gi) ?? [];

  return entries
    .map((block) => {
      const videoId = pick(block, "yt:videoId") ?? block.match(/<yt:videoId>([^<]+)</i)?.[1];
      const title = pick(block, "title");
      if (!videoId || !title) return null;

      const thumb =
        block.match(/<media:thumbnail[^>]*url="([^"]+)"/i)?.[1] ??
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      return {
        id: videoId,
        title,
        channel,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        thumbnail: thumb,
        publishedAt: pick(block, "published"),
        description: (pick(block, "media:description") ?? "").slice(0, 220),
      } as Video;
    })
    .filter((v): v is Video => !!v);
}

async function fetchChannel(channel: { id: string; name: string }): Promise<Video[]> {
  try {
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channel.id}`, {
      headers: {
        "User-Agent": "SportykitBot/1.0 (+https://sportykit.vercel.app)",
        Accept: "application/atom+xml, application/xml, text/xml;q=0.9,*/*;q=0.8",
      },
      next: { revalidate: 600 },
    });
    if (!res.ok) return [];
    return parseFeed(await res.text(), channel.name);
  } catch {
    return [];
  }
}

export async function GET() {
  const batches = await Promise.all(CHANNELS.map((c) => fetchChannel(c)));
  const videos = batches
    .flat()
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
    .slice(0, 40);

  return NextResponse.json(
    {
      status: "ok",
      count: videos.length,
      channels: CHANNELS.map((c) => ({ id: c.id, name: c.name })),
      videos,
    },
    { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200" } }
  );
}
