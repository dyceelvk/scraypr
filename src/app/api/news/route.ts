import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const revalidate = 300;

/**
 * GET /api/news?feed=football
 *
 * Pulls public football RSS feeds server-side and normalises them into one
 * list. Only headline, link, source, timestamp and image are kept — the reader
 * always sends people to the publisher, and the publisher keeps the traffic.
 *
 * No scraping, no paywall bypass: these are the feeds each outlet publishes for
 * syndication (BBC, ESPN, Sky, Guardian, Goal).
 */
const FEEDS: Record<string, { name: string; url: string }> = {
  football: { name: "BBC Sport", url: "https://feeds.bbci.co.uk/sport/football/rss.xml" },
  premier: { name: "Sky Sports", url: "https://www.skysports.com/rss/12040" },
  world: { name: "ESPN", url: "https://www.espn.com/espn/rss/soccer/news" },
  transfer: { name: "Guardian", url: "https://www.theguardian.com/football/transfer-window/rss" },
  africa: { name: "BBC Africa", url: "https://feeds.bbci.co.uk/sport/africa/rss.xml" },
};

interface Article {
  id: string;
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
  summary: string;
  image: string | null;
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

function parseFeed(xml: string, source: string): Article[] {
  const items = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
  const entries = items.length
    ? items
    : (xml.match(/<entry[\s\S]*?<\/entry>/gi) ?? []);

  return entries
    .map((block, index) => {
      const title = pick(block, "title");
      let link = pick(block, "link");
      if (!link) {
        const href = block.match(/<link[^>]*href="([^"]+)"/i);
        link = href ? href[1] : null;
      }
      const description =
        pick(block, "description") || pick(block, "summary") || pick(block, "content");
      const pub =
        pick(block, "pubDate") || pick(block, "published") || pick(block, "updated");

      // media:content / media:thumbnail / enclosure carry the picture.
      const imageMatch =
        block.match(/<media:(?:content|thumbnail)[^>]*url="([^"]+)"/i) ||
        block.match(/<enclosure[^>]*url="([^"]+\.(?:jpe?g|png|webp))"/i);

      if (!title || !link) return null;

      return {
        id: `${source}-${index}-${link.slice(-24)}`,
        title,
        link,
        source,
        publishedAt: pub ? new Date(pub).toISOString() : null,
        summary: (description ?? "").slice(0, 260),
        image: imageMatch ? imageMatch[1] : null,
      } as Article;
    })
    .filter((a): a is Article => !!a);
}

async function fetchFeed(name: string, url: string): Promise<Article[]> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "SportykitBot/1.0 (+https://sportykit.vercel.app)",
        Accept: "application/rss+xml, application/xml, text/xml;q=0.9,*/*;q=0.8",
      },
      next: { revalidate: 300 },
    });
    if (!res.ok) return [];
    return parseFeed(await res.text(), name);
  } catch {
    return [];
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const wanted = url.searchParams.get("feed") ?? "all";

  const chosen =
    wanted === "all" || !FEEDS[wanted]
      ? Object.entries(FEEDS)
      : ([[wanted, FEEDS[wanted]]] as [string, { name: string; url: string }][]);

  const batches = await Promise.all(chosen.map(([, f]) => fetchFeed(f.name, f.url)));
  const articles = batches
    .flat()
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
    .slice(0, 60);

  return NextResponse.json(
    {
      status: "ok",
      feed: wanted,
      feeds: Object.entries(FEEDS).map(([id, f]) => ({ id, name: f.name })),
      count: articles.length,
      articles,
    },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } }
  );
}
