import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/club-research?name=Arsenal&country=England
 *
 * Sportykit does its own research here. Instead of waiting for a data vendor to
 * license a squad feed, the route walks the open web: it queries the Google News
 * index for the club's *current* reporting — transfers, signings, injuries,
 * suspensions, contract news — and returns the headlines with the publisher's
 * name, the date and the link.
 *
 * Why this is honest: every line is a real, dated article written by a newsroom
 * (BBC, Sky, Guardian, ESPN, Standard, FootballTransfers…). Nothing is guessed,
 * nothing is scraped out of a paywall, and the reader is always sent to the
 * publisher. When a story moves (a signing that collapses), the next refresh
 * shows the newer report instead of a stale database row.
 */

interface Story {
  id: string;
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
  kind: "transfer" | "injury" | "team" | "general";
  summary: string;
}

const TRANSFER = /transfer|sign|signing|signs|deal|fee|bid|loan|move|joins|exit|contract|release clause|swap|target/i;
const INJURY = /injur|suspend|suspension|fitness|ruled out|doubt|surgery|hamstring|knee|ankle|red card|ban\b/i;

function decode(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : null;
}

function classify(title: string): Story["kind"] {
  if (INJURY.test(title)) return "injury";
  if (TRANSFER.test(title)) return "transfer";
  return "general";
}

async function search(query: string): Promise<Story[]> {
  const url =
    "https://news.google.com/rss/search?q=" +
    encodeURIComponent(query) +
    "&hl=en-NG&gl=NG&ceid=NG:en";
  const res = await fetch(url, {
    cache: "no-store",
    headers: { "User-Agent": "SportykitBot/1.0 (+https://sportykit.vercel.app)" },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) return [];
  const xml = await res.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const cutoff = Date.now() - 1000 * 60 * 60 * 24 * 30;
  return items
    .map((block, i) => {
      const title = tag(block, "title") ?? "";
      const link = tag(block, "link") ?? "";
      const pub = tag(block, "pubDate");
      const source = tag(block, "source") ?? "News";
      const when = pub ? new Date(pub).getTime() : null;
      return {
        id: `${i}-${link.slice(-24)}`,
        title,
        link,
        source,
        publishedAt: pub ? new Date(pub).toISOString() : null,
        kind: classify(title),
        summary: tag(block, "description")?.slice(0, 240) ?? "",
        _when: when,
      };
    })
    .filter((s) => {
      if (!s.title || !s.link) return false;
      if (s._when && s._when < cutoff) return false;
      // Google News appends " - Publisher" to titles; strip the duplicate source.
      s.title = s.title.replace(/\s+-\s+[^-]{2,40}$/, "").trim();
      return true;
    })
    .map(({ _when, ...rest }) => {
      void _when;
      return rest as Story;
    });
}

const cache = new Map<string, { at: number; stories: Story[] }>();
const TTL = 10 * 60 * 1000;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const name = (params.get("name") ?? "").trim();
  if (name.length < 2) {
    return NextResponse.json({ status: "error", message: "Which club?" }, { status: 400 });
  }

  const key = name.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) {
    return NextResponse.json({ status: "ok", club: name, cached: true, stories: hit.stories });
  }

  try {
    const [transfers, bulletin] = await Promise.all([
      search(`"${name}" transfer OR signing OR contract`),
      search(`"${name}" team news OR injury OR squad`),
    ]);

    const seen = new Set<string>();
    const stories = [...transfers, ...bulletin]
      .filter((s) => {
        const k = s.title.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
      .slice(0, 14);

    cache.set(key, { at: Date.now(), stories });
    return NextResponse.json({
      status: "ok",
      club: name,
      updatedAt: new Date().toISOString(),
      counts: {
        transfers: stories.filter((s) => s.kind === "transfer").length,
        injuries: stories.filter((s) => s.kind === "injury").length,
        total: stories.length,
      },
      stories,
    });
  } catch {
    return NextResponse.json({
      status: "ok",
      club: name,
      stories: [],
      message: "Couldn't reach the news index just now — try again in a moment.",
    });
  }
}
