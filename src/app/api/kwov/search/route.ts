import { NextRequest, NextResponse } from "next/server";
import { searchEverything, type SearchTab } from "@/lib/kwov-search";
import { getHomeFeed } from "@/lib/kwov-feed";

/** Kwov answers anyone: it is a browser tab, not an account feature. */
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status });

export const dynamic = "force-dynamic";

const TABS: SearchTab[] = ["all", "images", "news", "videos"];

/**
 * Kwov's search. One request fills every tab — web, images, news and video —
 * so switching category is instant instead of another round trip.
 */
export async function GET(request: NextRequest) {

  const params = request.nextUrl.searchParams;
  const query = (params.get("q") ?? "").trim().slice(0, 220);
  const requested = (params.get("tab") ?? "all") as SearchTab;
  const tab = TABS.includes(requested) ? requested : "all";

  if (!query) return reply({ query, tab, results: [], images: [], news: [], videos: [], facets: [], cached: false });

  const [bundle, feed] = await Promise.all([
    searchEverything(query, tab),
    getHomeFeed().catch(() => []),
  ]);

  // Google News gives no pictures. The home feed does, so: borrow a thumbnail
  // when the headline matches, and put feed stories that mention the query at
  // the top of the news list so the tab always has some pictures in it.
  const pictures = new Map(feed.filter((story) => story.image).map((story) => [story.title.toLowerCase(), story.image]));
  const tokens = query.toLowerCase().split(/\s+/).filter((token) => token.length > 2);
  const matches = (headline: string) => tokens.length > 0 && tokens.some((token) => headline.toLowerCase().includes(token));
  const fromFeed = feed
    .filter((story) => story.image && matches(story.title))
    .slice(0, 4)
    .map((story) => ({
      title: story.title,
      url: story.url,
      source: story.source,
      published: story.published ? new Date(story.published).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "",
      image: story.image,
    }));
  const seenTitles = new Set(fromFeed.map((item) => item.title.toLowerCase()));
  const news = [
    ...fromFeed,
    ...bundle.news
      .filter((item) => !seenTitles.has(item.title.toLowerCase()))
      .map((item) => ({ ...item, image: item.image ?? pictures.get(item.title.toLowerCase()) ?? "" })),
  ];
  const withPictures = { ...bundle, news };
  const empty = !withPictures.results.length && !withPictures.images.length && !withPictures.news.length && !withPictures.videos.length;
  return reply(empty ? { ...withPictures, error: "Nothing on the web matches that yet. Try fewer or different words." } : withPictures);
}
