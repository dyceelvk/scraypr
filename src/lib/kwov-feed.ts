
/**
 * The Kwov home feed, and the raw material for the start-chat suggestions.
 *
 * Google News' API gives headlines but no pictures. These feeds carry real
 * media:thumbnails, so the home page looks like a news site rather than a list
 * of text. Everything here is keyless and normalised, and the whole bundle is
 * cached so opening a chat does not hammer six publishers.
 */
export type FeedStory = {
  title: string;
  url: string;
  source: string;
  published: string;
  image: string;
  section: string;
};

type SourceFeed = { url: string; source: string; section: string };

const FEEDS: SourceFeed[] = [
  { url: "https://feeds.bbci.co.uk/news/world/rss.xml", source: "BBC News", section: "World" },
  { url: "https://feeds.bbci.co.uk/news/technology/rss.xml", source: "BBC News", section: "Technology" },
  { url: "https://feeds.bbci.co.uk/news/business/rss.xml", source: "BBC News", section: "Business" },
  { url: "https://www.engadget.com/rss.xml", source: "Engadget", section: "Technology" },
  { url: "https://feeds.arstechnica.com/arstechnica/index", source: "Ars Technica", section: "Technology" },
  { url: "https://www.aljazeera.com/xml/rss/all.xml", source: "Al Jazeera", section: "World" },
  { url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", source: "BBC News", section: "Science" },
  { url: "https://feeds.bbci.co.uk/news/health/rss.xml", source: "BBC News", section: "Health" },
  { url: "https://feeds.bbci.co.uk/sport/rss.xml", source: "BBC News", section: "Sport" },
  { url: "https://moxie.foxnews.com/google-publisher/latest.xml", source: "Fox News", section: "US" },
];

const TTL_MS = 12 * 60 * 1000;
let memory: { at: number; stories: FeedStory[] } | null = null;

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

/** Every story from every feed, newest first, with its picture if the feed has one. */
export async function getHomeFeed(): Promise<FeedStory[]> {
  if (memory && Date.now() - memory.at < TTL_MS) return memory.stories;

  const cached = await readCache();
  if (cached) { memory = { at: Date.now(), stories: cached }; return cached; }

  const groups = await Promise.all(FEEDS.map((feed) => readFeed(feed).catch(() => [] as FeedStory[])));
  const stories = groups.flat().sort((a, b) => Date.parse(b.published || "") - Date.parse(a.published || ""));
  if (stories.length) {
    memory = { at: Date.now(), stories };
    void writeCache(stories);
  }
  return stories;
}

async function readFeed(feed: SourceFeed): Promise<FeedStory[]> {
  const res = await fetch(feed.url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const xml = await res.text();
  const out: FeedStory[] = [];
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = match[1];
    const title = text(block, "title");
    const url = clean(text(block, "link"));
    if (!title || !url) continue;
    out.push({
      title,
      url,
      source: feed.source,
      section: feed.section,
      published: text(block, "pubDate"),
      image: imageOf(block),
    });
    if (out.length >= 16) break;
  }
  return out;
}

/** Feeds put the picture in media:thumbnail, media:content or an enclosure. */
function imageOf(block: string) {
  const media = block.match(/<media:(?:thumbnail|content)[^>]*url="([^"]+)"/i);
  if (media) return media[1].replace(/&amp;/g, "&");
  const enclosure = block.match(/<enclosure[^>]*url="([^"]+)"[^>]*type="image\/[^"]*"/i);
  if (enclosure) return enclosure[1].replace(/&amp;/g, "&");
  const inline = block.match(/<img[^>]+src="([^"]+)"/i);
  return inline ? inline[1].replace(/&amp;/g, "&") : "";
}

function text(block: string, tag: string) {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`));
  if (!match) return "";
  return match[1]
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim();
}

function clean(value: string) {
  const url = value.replace(/&amp;/g, "&").trim();
  return /^https?:\/\//i.test(url) ? url : "";
}

let diskLike: { at: number; stories: FeedStory[] } | null = null;

async function readCache(): Promise<FeedStory[] | null> {
  if (!diskLike) return null;
  if (Date.now() - diskLike.at > TTL_MS) return null;
  return diskLike.stories;
}

async function writeCache(stories: FeedStory[]) {
  diskLike = { at: Date.now(), stories };
}

/** The sections worth a row on the home page, in the order they should appear. */
export function groupBySection(stories: FeedStory[]) {
  const sections = new Map<string, FeedStory[]>();
  for (const story of stories) {
    const list = sections.get(story.section) ?? [];
    if (list.length < 8) list.push(story);
    sections.set(story.section, list);
  }
  return [...sections.entries()].map(([section, items]) => ({ section, items }));
}

/**
 * What people are actually asking about right now, read from the web rather
 * than invented. Used for the Kwov "Trending" strip and — shaped into prompts —
 * for the start-chat suggestions, so those move with the world instead of
 * sitting on a fixed list.
 */
export async function getTrending(): Promise<string[]> {
  const stories = await getHomeFeed();
  const seen = new Set<string>();
  const topics: string[] = [];
  for (const story of stories) {
    // A headline is "Publisher - Subject" often enough to be worth peeling.
    const subject = story.title.split(" - ").slice(0, -1).join(" - ") || story.title;
    const key = subject.toLowerCase().slice(0, 40);
    if (seen.has(key) || subject.length < 18) continue;
    seen.add(key);
    topics.push(subject);
    if (topics.length >= 14) break;
  }
  return topics;
}
