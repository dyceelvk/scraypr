
export type WebResult = { title: string; url: string; snippet: string; source: string };
export type SearchTab = "all" | "images" | "news" | "videos";
export type ImageHit = { title: string; url: string; page: string; source: string };
export type NewsHit = { title: string; url: string; source: string; published: string; image?: string };
export type VideoHit = { title: string; url: string; source: string; snippet: string };
export type Facet = { label: string; count: number };
export type SearchBundle = {
  tab: SearchTab;
  results: WebResult[];
  images: ImageHit[];
  news: NewsHit[];
  videos: VideoHit[];
  facets: Facet[];
  cached: boolean;
};

/**
 * Kwov's search, built to survive rate limits and to be worth reading.
 *
 * A single keyless engine is not dependable: Mojeek 403s, Startpage and Brave
 * 429 or challenge datacenter IPs, and Bing's keyless RSS feed
 * quietly drops modifiers. So this federates several real indexes in parallel
 * and then reranks everything by how well it actually matches the query:
 *
 *   Bing HTML    — world-scale index, keyless, the primary result set
 *   Bing RSS     — the same index in a smaller format, as a fallback
 *   Google       — same query, desktop Chromium identity, parses when it answers
 *   Startpage    — Google's index behind a proxy; a second look at the same pages
 *   Brave        — a genuine independent index, used when BRAVE_SEARCH_KEY is set
 *   StackExchange— the exact answer for anything technical
 *   Hacker News  — what developers are actually discussing
 *   Wikipedia    — definitions and facts
 *
 * Nothing here calls DuckDuckGo any more: the instant-answer endpoint was the
 * last piece of it, and Wikipedia already answers "what is X" with a citation.
 *
 * A shared Postgres cache sits in front of all of it: one lookup serves every
 * person asking the same thing, which is what makes this viable at scale.
 */
const TTL_MS = 45 * 60 * 1000;

type Sourced = WebResult & { trust: number };

export async function searchWeb(query: string): Promise<{ results: WebResult[]; cached: boolean }> {
  const key = normalise(query);
  const cached = await readCache(key);
  if (cached) return { results: cached, cached: true };

  const fresh = await fetchFresh(query);
  if (fresh.length) await writeCache(key, fresh);
  return { results: fresh, cached: false };
}

function normalise(query: string) {
  return query.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 140);
}

/**
 * A process-local cache. Sportykit does not run a Postgres cache for Kwov — the
 * answer is one Map, which keeps search keyless and dependency-free.
 */
const cache = new Map<string, { at: number; results: WebResult[] }>();

async function readCache(key: string): Promise<WebResult[] | null> {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.results;
}

async function writeCache(key: string, results: WebResult[]) {
  if (cache.size > 400) cache.clear();
  cache.set(key, { at: Date.now(), results });
}

/** Queries that look like programming questions get the developer sources. */
function looksTechnical(query: string) {
  return /\b(api|sdk|npm|yarn|react|next\.?js|vue|svelte|css|html|js|javascript|typescript|python|rust|go|sql|postgres|supabase|error|exception|stack ?trace|function|component|compile|build|deploy|docker|git|regex|array|object|async|await|http|json|how (do|to)\b|why (is|does)|difference between)\b/i.test(query);
}

/**
 * Google, as the index behind the results.
 *
 * Google refuses its own results page to anything that is not a browser (a
 * server gets a 302 to /sorry), so scraping it is not an option and pretending
 * otherwise would just produce a dead engine. What Google does serve openly is
 * the shelf: its live suggestions, and Google News — which is the Google index
 * for anything new. This reads both, and every result keeps the publisher and
 * the link Google pointed at, so nothing here is invented.
 */
/**
 * One browser identity for every outbound fetch: desktop Chromium on Linux.
 *
 * Kwov used to identify as DuckDuckGo and sprinkle half a dozen stale Edge/Safari
 * strings across the file. Real Chromium, with the client hints a real Chrome
 * sends, is the identity that survives the most places without a warm-up.
 */
const CHROMIUM_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const CHROMIUM_HEADERS: Record<string, string> = {
  "User-Agent": CHROMIUM_UA,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "sec-ch-ua": '"Chromium";v="131", "Not_A Brand";v="24"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"Linux"',
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
  "Upgrade-Insecure-Requests": "1",
};

const UA = CHROMIUM_UA;

export function parseGoogleNews(xml: string): WebResult[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items.map((item) => {
    const pick = (tag: string) => {
      const hit = item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
      return (hit?.[1] ?? "").replace(/<!\[CDATA\[|\]\]>|<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
    };
    const title = pick("title");
    const link = pick("link");
    const source = pick("source");
    const date = pick("pubDate");
    return {
      title: source && title.endsWith(` - ${source}`) ? title.slice(0, -(source.length + 3)) : title,
      url: link,
      snippet: [source, date ? new Date(date).toUTCString().slice(0, 16) : ""].filter(Boolean).join(" · "),
      source: source || "Google News",
    };
  }).filter((item) => item.title && item.url);
}

async function googleNewsFeed(query: string): Promise<WebResult[]> {
  try {
    const res = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`, {
      headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml" },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return [];
    return parseGoogleNews(await res.text()).slice(0, 10);
  } catch {
    return [];
  }
}

/** Google's own live suggestions — the completions you see under the box. */
export async function googleSuggest(query: string): Promise<string[]> {
  try {
    const res = await fetch(`https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(query)}`, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = JSON.parse(await res.text()) as [string, string[]];
    return Array.isArray(data?.[1]) ? data[1].slice(0, 10) : [];
  } catch {
    return [];
  }
}

async function fetchFresh(query: string): Promise<WebResult[]> {
  const jobs: Promise<Sourced[]>[] = [
    // Three real indexes race; the ranker merges whatever comes back.
    googleNewsFeed(query).then((r) => r.map((x) => ({ ...x, trust: 0.97 }))),
    bingPage(query).then((page) => page.results.map((x) => ({ ...x, trust: 1 }))),
    bingSearch(query).then((r) => r.map((x) => ({ ...x, trust: 0.9 }))),
    braveSearch(query).then((r) => r.map((x) => ({ ...x, trust: 0.88 }))),
    googleWeb(query).then((r) => r.map((x) => ({ ...x, trust: 1 }))),
    startpageWeb(query).then((r) => r.map((x) => ({ ...x, trust: 1 }))),
    wikipedia(query).then((r) => r.map((x) => ({ ...x, trust: 0.62 }))),
  ];
  if (looksTechnical(query)) {
    jobs.push(stackExchange(query).then((r) => r.map((x) => ({ ...x, trust: 0.94 }))));
    jobs.push(hackerNews(query).then((r) => r.map((x) => ({ ...x, trust: 0.5 }))));
  }
  // A slow source must never hold the whole search hostage.
  const groups = await Promise.all(jobs.map((job) => job.catch(() => [] as Sourced[])));
  return rank(query, groups.flat());
}

/**
 * One index can answer with something irrelevant but highly ranked — Bing
 * returns LAGOS the jeweller for "lagos", and Seattle Center for "how to center
 * a div". Scoring results across *all* sources by how much of the query they
 * actually contain is what keeps the first hits honest.
 */
function rank(query: string, all: Sourced[]): WebResult[] {
  const tokens = normalise(query).split(" ").filter((token) => token.length > 1);
  const phrase = normalise(query);
  const seen = new Set<string>();

  const scored = all
    .map((item) => {
      const title = item.title.toLowerCase();
      const snippet = item.snippet.toLowerCase();
      const url = item.url.toLowerCase();
      const hits = tokens.reduce((total, token) =>
        total + (title.includes(token) ? 1 : 0) * 2.2
              + (snippet.includes(token) ? 0.7 : 0)
              + (url.includes(token) ? 0.4 : 0), 0);
      // Nothing in this result mentions anything the person asked for. An index
      // will still return it (ask for "kwovit" and Bing offers Wells Fargo), but
      // showing it is worse than admitting there is nothing.
      if (tokens.length > 0 && hits === 0) return { item, score: -1 };
      const coverage = tokens.length ? Math.min(hits / (tokens.length * 2.2), 1.6) : 0;
      const exact = title.includes(phrase) ? 0.8 : snippet.includes(phrase) ? 0.3 : 0;
      return { item, score: coverage * 2 + exact + item.trust * 1.1 };
    })
    .sort((a, b) => b.score - a.score);

  const out: WebResult[] = [];
  for (const { item, score } of scored) {
    if (out.length >= 12) break;
    if (score < 0) continue;
    const key = item.url.replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const { trust: _trust, ...clean } = item;
    void _trust;
    out.push(clean);
  }
  return out;
}

/** Used only when BRAVE_SEARCH_KEY is set; a paid tier is not required. */
async function braveSearch(query: string): Promise<WebResult[]> {
  const key = process.env.BRAVE_SEARCH_KEY;
  if (!key) return [];
  try {
    const res = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=10`, {
      headers: { "X-Subscription-Token": key, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { web?: { results?: { title: string; url: string; description: string }[] } };
    return (data.web?.results ?? []).map((item) => ({
      title: item.title, url: item.url, snippet: item.description ?? "", source: host(item.url),
    }));
  } catch {
    return [];
  }
}

const BING_UA = CHROMIUM_UA;

/**
 * The primary index: Bing's real results page, parsed.
 *
 * DuckDuckGo's HTML endpoint answered this server with 202 and nothing else, and
 * the RSS format gives Bing's organic hits only. The HTML page carries the whole
 * result — title, live URL, snippet, sitename — which is what makes Kwov's All
 * tab read like a search engine instead of a link list. Links arrive wrapped in
 * `bing.com/ck/a?…&u=a1<base64>`; unwrapping them is what keeps `host()` honest.
 */
export type BingPage = { results: WebResult[]; related: string[] };

const BING_TTL = 3 * 60 * 1000;
const BING_PAGES = new Map<string, { at: number; page: Promise<BingPage> }>();

/** One fetch per query per few minutes: results and related searches share it. */
function bingPage(query: string): Promise<BingPage> {
  const key = normalise(query);
  const hit = BING_PAGES.get(key);
  if (hit && Date.now() - hit.at < BING_TTL) return hit.page;
  const page = fetchBingPage(query);
  BING_PAGES.set(key, { at: Date.now(), page });
  if (BING_PAGES.size > 120) {
    const oldest = [...BING_PAGES.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) BING_PAGES.delete(oldest[0]);
  }
  return page;
}

async function fetchBingPage(query: string): Promise<BingPage> {
  try {
    // Deliberately no `count=`: the slim layout drops snippets and related searches.
    const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=en&cc=us`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": BING_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1",
        "Upgrade-Insecure-Requests": "1",
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return { results: [], related: [] };
    const html = await res.text();
    return { results: parseBingHtml(html).slice(0, 14), related: parseBingRelated(html) };
  } catch {
    return { results: [], related: [] };
  }
}

/**
 * Bing's own "related searches" for the query — real refinement, drawn from what
 * people actually type next, rather than the invented "«query» tutorial" chips
 * this used to show.
 */
/**
 * Bing's type-ahead endpoint: what people actually type next. Keyless, ~60 ms,
 * and always populated, which is what keeps the "Refine" row real even when the
 * results page ships without its related-searches rail.
 */
async function bingSuggest(query: string): Promise<string[]> {
  try {
    const res = await fetch(`https://www.bing.com/osjson.aspx?query=${encodeURIComponent(query)}`, {
      headers: { "User-Agent": BING_UA, Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as [string, string[]];
    return (data[1] ?? []).filter((text) => typeof text === "string" && text.length > 2).slice(0, 10);
  } catch {
    return [];
  }
}

export function parseBingRelated(html: string): string[] {
  const out: string[] = [];
  const blocks = html.match(/<div class="b_rs[\s\S]{0,6000}?<\/h2>[\s\S]*?<\/ul>/g) ?? [];
  for (const block of blocks) {
    for (const hit of block.matchAll(/<div class="b_suggestionText">([\s\S]*?)<\/div>/g)) {
      const text = strip(hit[1]);
      if (text.length < 3 || text.length > 60) continue;
      if (normalise(text) === normalise(out[0] ?? "")) continue;
      out.push(text);
    }
  }
  if (out.length === 0) {
    // The rail variant carries the same text in a different class.
    for (const hit of html.matchAll(/<div class="richrsrailsuggestion_text">([\s\S]*?)<\/div>/g)) {
      const text = strip(hit[1]);
      if (text.length >= 3 && text.length <= 60) out.push(text);
    }
  }
  return [...new Set(out)].slice(0, 10);
}

/** `…/ck/a?…&u=a1<base64url>` → the page the person actually wants. */
function unwrapBing(href: string): string {
  const clean = decodeEntities(href);
  const hit = clean.match(/[?&]u=a1([A-Za-z0-9_-]+)/);
  if (!hit) return clean;
  try {
    const decoded = Buffer.from(hit[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    return /^https?:\/\//.test(decoded) ? decoded : clean;
  } catch {
    return clean;
  }
}

export function parseBingHtml(html: string): WebResult[] {
  const blocks = html.match(/<li class="b_algo"[\s\S]*?<\/li>/g) ?? [];
  const out: WebResult[] = [];
  for (const block of blocks) {
    const anchor = block.match(/<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!anchor) continue;
    const url = unwrapBing(anchor[1]);
    if (!/^https?:\/\//.test(url)) continue;
    const title = strip(anchor[2]);
    if (!title) continue;
    // Snippets sit in <p class="b_lineclamp…">; the caption line is a fallback.
    const snippetRaw =
      block.match(/<p class="b_lineclamp[^"]*"[^>]*>([\s\S]*?)<\/p>/)?.[1] ??
      block.match(/<div class="b_caption"[^>]*>([\s\S]*?)<\/div>/)?.[1] ??
      "";
    const snippet = strip(snippetRaw).slice(0, 260);
    out.push({ title, url, snippet, source: host(url) });
  }
  return out;
}

/**
 * Bing with the RSS format: the fallback when the HTML page is unavailable.
 * Keyless and world-scale, but organic hits only.
 */
async function bingSearch(query: string): Promise<WebResult[]> {
  try {
    const res = await fetch(`https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss&count=15`, {
      headers: {
        "User-Agent": CHROMIUM_UA,
        Accept: "application/rss+xml, application/xml;q=0.9, */*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return [];
    return parseBingRss(await res.text()).slice(0, 12);
  } catch {
    return [];
  }
}

/**
 * StackExchange's API is keyless, generous, and returns the exact page that
 * answers a programming question — far better than any general web index for
 * "how do I…" phrasing.
 */
async function stackExchange(query: string): Promise<WebResult[]> {
  try {
    const url = `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encodeURIComponent(query)}&site=stackoverflow&pagesize=6&filter=default`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: { title: string; link: string; tags?: string[] }[] };
    return (data.items ?? []).map((item) => ({
      title: decodeEntities(item.title),
      url: item.link,
      snippet: (item.tags ?? []).length ? `Stack Overflow · ${(item.tags ?? []).join(", ")}` : "Stack Overflow answer",
      source: "stackoverflow.com",
    }));
  } catch {
    return [];
  }
}

/** Hacker News: what the developer world is actually talking about. */
async function hackerNews(query: string): Promise<WebResult[]> {
  try {
    const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=5`;
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { hits?: { title?: string; url?: string; objectID: string; points?: number; num_comments?: number }[] };
    return (data.hits ?? [])
      .filter((hit) => Boolean(hit.title))
      .map((hit) => ({
        title: decodeEntities(hit.title ?? ""),
        url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
        snippet: `Hacker News · ${hit.points ?? 0} points · ${hit.num_comments ?? 0} comments`,
        source: "news.ycombinator.com",
      }));
  } catch {
    return [];
  }
}

function decodeEntities(text: string) {
  return text.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

/**
 * Google's result page, read the way a Chromium browser sees it.
 *
 * Kwov no longer asks DuckDuckGo anything. The web tab is a merge of three real
 * indexes — Bing, Google, Startpage (which serves Google's results) — fetched in
 * parallel with one Chromium identity. Google and Startpage answer datacenter IPs
 * with an anti-bot interstitial often enough that neither can be the load-bearing
 * source: they contribute when they answer, and the ranker merges whatever
 * arrives. Bing is the index that is always there.
 */
async function googleWeb(query: string): Promise<WebResult[]> {
  try {
    const res = await fetch(
      `https://www.google.com/search?q=${encodeURIComponent(query)}&num=20&hl=en&gl=us&pws=0`,
      { headers: CHROMIUM_HEADERS, signal: AbortSignal.timeout(9000) },
    );
    if (!res.ok) return [];
    const html = await res.text();
    // The interstitial ships "/url?q=" links too, so check for it explicitly.
    if (/id="captcha-form"|unusual traffic|enablejs\?sei/i.test(html) && !/<h3[^>]*>/.test(html)) return [];

    const out: WebResult[] = [];
    const blocks = html.split(/<a href="\/url\?q=/).slice(1);
    for (const block of blocks) {
      const link = block.match(/^([^"&]+)/);
      if (!link) continue;
      let url = "";
      try { url = decodeURIComponent(link[1]); } catch { continue; }
      if (!/^https?:\/\//.test(url)) continue;
      const title = block.match(/<h3[^>]*>([\s\S]{1,300}?)<\/h3>/);
      if (!title) continue;
      const text = strip(title[1]);
      if (!text) continue;
      // The snippet lives in the first text-bearing div after the heading.
      const tail = block.slice(block.indexOf(title[0]) + title[0].length, block.indexOf(title[0]) + title[0].length + 2200);
      const snippet = strip((tail.match(/<div[^>]*>([\s\S]{40,600}?)<\/div>/) || ["", ""])[1]).slice(0, 240);
      out.push({ title: text.slice(0, 140), url, snippet, source: host(url) });
      if (out.length >= 12) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Startpage: Google's index behind a proxy, so it ranks like Google does. */
async function startpageWeb(query: string): Promise<WebResult[]> {
  try {
    const res = await fetch(
      `https://www.startpage.com/sp/search?query=${encodeURIComponent(query)}&language=english`,
      { headers: CHROMIUM_HEADERS, signal: AbortSignal.timeout(9000) },
    );
    if (!res.ok) return [];
    const html = await res.text();
    // Startpage fronts the page with a proof-of-work challenge when it dislikes
    // the caller; that is not an error, it just means this source has nothing.
    if (!/w-gl__result|class="result/.test(html)) return [];

    const out: WebResult[] = [];
    for (const block of html.split(/class="w-gl__result(?:\s|")/).slice(1)) {
      const link = block.match(/<a[^>]+href="(https?:\/\/[^"]+)"/);
      const title = block.match(/class="w-gl__result-title[^"]*"[^>]*>([\s\S]{1,300}?)<\/a>/)
        || block.match(/<h3[^>]*>([\s\S]{1,300}?)<\/h3>/);
      if (!link || !title) continue;
      const text = strip(title[1]);
      if (!text) continue;
      const snippet = strip((block.match(/class="w-gl__description[^"]*"[^>]*>([\s\S]{1,600}?)<\/p>/) || ["", ""])[1]).slice(0, 240);
      out.push({ title: text.slice(0, 140), url: link[1], snippet, source: host(link[1]) });
      if (out.length >= 10) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Last resort: always reachable, never keyed, still useful for facts. */
async function wikipedia(query: string): Promise<WebResult[]> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=6&prop=extracts&exintro=1&explaintext=1&format=json&origin=*`;
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { query?: { pages?: Record<string, { title: string; extract?: string }> } };
    return Object.values(data.query?.pages ?? {}).map((page) => ({
      title: page.title,
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/\s/g, "_"))}`,
      snippet: (page.extract ?? "").slice(0, 200),
      source: "en.wikipedia.org",
    }));
  } catch {
    return [];
  }
}

/** Parses Bing's RSS feed. Items look like <item><title/><link/><description/></item>. */
export function parseBingRss(xml: string): WebResult[] {
  const out: WebResult[] = [];
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = match[1];
    const title = strip(pick(block, "title"));
    const url = cleanUrl(pick(block, "link"));
    if (!title || !url || !/^https?:/i.test(url) || out.length >= 12) continue;
    // The channel itself is echoed as an item on some responses; skip it.
    if (out.some((item) => item.url === url)) continue;
    out.push({ title, url, snippet: strip(pick(block, "description")).slice(0, 240), source: host(url) });
  }
  return out;
}

function pick(block: string, tag: string) {
  // Tags carry attributes in RSS — <source url="...">Forbes</source> — so the
  // opening tag has to allow them or every publisher goes missing.
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`));
  if (!match) return "";
  const value = match[1];
  // RSS wraps text in CDATA often enough that stripping it here is simplest.
  return value.replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, "");
}

function cleanUrl(raw: string) {
  const value = raw.replace(/&amp;/g, "&");
  const wrapped = value.match(/[?&]uddg=([^&]+)/);
  if (wrapped) { try { return decodeURIComponent(wrapped[1]); } catch { return ""; } }
  return value.startsWith("//") ? `https:${value}` : value;
}

function strip(html: string) {
  return html
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, (block) => block.slice(9, -3))
    .replace(/<[^>]*>/g, "")
    // Bing and the news feeds ship entities inside snippets; left alone they
    // print as "Aug 16, 2026&nbsp;; All Arsenal fixtures" in the result row.
    .replace(/&nbsp;|&ensp;|&emsp;|&thinsp;|&#160;|&#xa0;/gi, " ")
    .replace(/&mdash;|&#8212;|&#x2014;/gi, "—")
    .replace(/&ndash;|&#8211;|&#x2013;/gi, "–")
    .replace(/&hellip;|&#8230;|&#x2026;/gi, "…")
    .replace(/&rsquo;|&lsquo;|&#8216;|&#8217;|&#x2018;|&#x2019;/gi, "'")
    .replace(/&ldquo;|&rdquo;|&#8220;|&#8221;|&#x201c;|&#x201d;/gi, '"')
    .replace(/&[a-z]+;/gi, " ")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ").trim();
}

function host(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

/* ------------------------------------------------------------------ *
 * Categories. A search engine without them is one column of links; Chrome
 * and Brave both give you somewhere else to go, and so does this.
 * ------------------------------------------------------------------ */

/** Real photographs from Wikimedia Commons — free, keyless, and on topic. */
async function commonsImages(query: string): Promise<ImageHit[]> {
  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=18&prop=imageinfo&iiprop=url&iiurlwidth=420&format=json&origin=*`;
    const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { pages?: Record<string, { title: string; imageinfo?: { thumburl?: string; descriptionurl?: string }[] }> };
    };
    return Object.values(data.query?.pages ?? {})
      .flatMap((page) => {
        const info = page.imageinfo?.[0];
        if (!info?.thumburl) return [];
        return [{
          title: page.title.replace(/^File:/, "").replace(/\.[a-z]+$/i, "").slice(0, 90),
          url: info.thumburl,
          page: info.descriptionurl ?? `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
          source: "commons.wikimedia.org",
        }];
      })
      .slice(0, 18);
  } catch {
    return [];
  }
}

/** Openverse as a second image source when Commons is thin. */
async function openverseImages(query: string): Promise<ImageHit[]> {
  try {
    const res = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=12&license_type=all`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: { title?: string; url?: string; thumbnail?: string; foreign_landing_url?: string; source?: string }[] };
    return (data.results ?? []).flatMap((item) => {
      const src = item.thumbnail || item.url;
      if (!src) return [];
      return [{ title: (item.title || "Image").slice(0, 90), url: src, page: item.foreign_landing_url || src, source: item.source || "openverse" }];
    });
  } catch {
    return [];
  }
}

/** Google News' RSS endpoint: a real, world-scale news index, keyless. */
async function googleNews(query: string): Promise<NewsHit[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
    const res = await fetch(url, {
      headers: { "User-Agent": CHROMIUM_UA },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return [];
    return parseRssItems(await res.text())
      .filter((item) => item.title && item.link)
      .slice(0, 20)
      .map((item) => ({
        title: item.title,
        url: item.link,
        source: item.publisher || host(item.link) || "news",
        published: item.pubDate ? relative(item.pubDate) : "",
      }));
  } catch {
    return [];
  }
}

/** Bing's news feed, as a second source for the News tab. */
async function bingNews(query: string): Promise<NewsHit[]> {
  try {
    const res = await fetch(`https://www.bing.com/news/search?q=${encodeURIComponent(query)}&format=rss`, {
      headers: { "User-Agent": CHROMIUM_UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    return parseRssItems(await res.text())
      .filter((item) => item.title && item.link)
      .slice(0, 12)
      .map((item) => ({ title: item.title, url: item.link, source: item.publisher || host(item.link), published: item.pubDate ? relative(item.pubDate) : "" }));
  } catch {
    return [];
  }
}

/**
 * Videos, read from YouTube's own results page. Bing's feed ignores a site:
 * filter, so it was returning articles and calling them videos. This picks the
 * videoRenderer blocks out of the page instead.
 */
async function youtubeVideos(query: string): Promise<VideoHit[]> {
  try {
    const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, {
      headers: {
        "User-Agent": CHROMIUM_UA,
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const out: VideoHit[] = [];
    const seen = new Set<string>();
    for (const match of html.matchAll(/"videoRenderer":\{"videoId":"([\w-]{11})"/g)) {
      if (out.length >= 14) break;
      const id = match[1];
      if (seen.has(id)) continue;
      const window = html.slice(match.index ?? 0, (match.index ?? 0) + 3200);
      const title = window.match(/"title":\{"runs":\[\{"text":"(.*?)"\}\]/);
      if (!title) continue;
      const channel = window.match(/"ownerText":\{"runs":\[\{"text":"(.*?)"/);
      seen.add(id);
      out.push({
        title: unescapeJson(title[1]).slice(0, 120),
        url: `https://www.youtube.com/watch?v=${id}`,
        source: channel ? unescapeJson(channel[1]).slice(0, 60) : "YouTube",
        snippet: "YouTube",
      });
    }
    return out;
  } catch {
    return [];
  }
}

/** YouTube escapes quotes and accents inside its JSON; put them back. */
function unescapeJson(text: string) {
  try { return JSON.parse(`"${text.replace(/"/g, '\\"')}"`) as string; }
  catch { return text.replace(/\\u([\da-f]{4})/gi, (_, code) => String.fromCharCode(parseInt(code, 16))); }
}

type RawRssItem = { title: string; link: string; description: string; pubDate: string; publisher: string };

function parseRssItems(xml: string): RawRssItem[] {
  const out: RawRssItem[] = [];
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = match[1];
    // Google News puts the publisher in <source url="...">Forbes</source>,
    // but the description's <font> also names it — fall back to that.
    let publisher = strip(pick(block, "source"));
    if (!publisher) {
      const named = strip(pick(block, "description")).match(/\s([A-Z][\w&.\- ]{2,28})$/);
      if (named) publisher = named[1].trim();
    }
    let title = strip(pick(block, "title"));
    // Google News appends " - Publisher" to every headline; the byline below
    // already says who it was, so strip the duplicate.
    if (publisher && title.endsWith(` - ${publisher}`)) title = title.slice(0, -(publisher.length + 3)).trim();
    out.push({
      title,
      link: cleanUrl(pick(block, "link")),
      description: strip(pick(block, "description")),
      pubDate: pick(block, "pubDate").trim(),
      publisher,
    });
  }
  return out;
}

/** "3 hours ago", so a news list reads like news rather than a database. */
function relative(date: string) {
  const then = Date.parse(date);
  if (Number.isNaN(then)) return "";
  const minutes = Math.round((Date.now() - then) / 60000);
  if (minutes < 60) return `${Math.max(minutes, 1)}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(then).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * The "Refine" row under the tabs. Counted from the results themselves, so it
 * is a real summary of what came back rather than a suggestion service.
 */
function buildFacets(results: WebResult[], news: NewsHit[], query: string, relatedQueries: string[] = []): Facet[] {
  const counts = new Map<string, number>();
  for (const item of [...results, ...news]) {
    const site = item.source.replace(/^www\./, "");
    if (!site) continue;
    counts.set(site, (counts.get(site) ?? 0) + 1);
  }
  const sites = [...counts.entries()]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, count]) => ({ label, count }));

  // Real next searches when the engine offered them; otherwise sites that
  // actually showed up more than once. Never invented phrases.
  const related = (relatedQueries ?? [])
    .filter((text) => normalise(text) !== normalise(query))
    .slice(0, 6)
    .map((label) => ({ label, count: 0 }));
  return [...related, ...sites].slice(0, 8);
}

const CATEGORY_CACHE = new Map<string, { at: number; images: ImageHit[]; news: NewsHit[]; videos: VideoHit[] }>();
const CATEGORY_TTL = 15 * 60 * 1000;

/** Images, news and video for one query, cached per instance for 15 minutes. */
export async function searchCategories(query: string): Promise<{ images: ImageHit[]; news: NewsHit[]; videos: VideoHit[] }> {
  const key = normalise(query);
  const hit = CATEGORY_CACHE.get(key);
  if (hit && Date.now() - hit.at < CATEGORY_TTL) return hit;

  const [commons, openverse, google, bingFeed, videos] = await Promise.all([
    commonsImages(query).catch(() => []),
    openverseImages(query).catch(() => []),
    googleNews(query).catch(() => []),
    bingNews(query).catch(() => []),
    youtubeVideos(query).catch(() => []),
  ]);

  const seenImage = new Set<string>();
  const images = [...commons, ...openverse].filter((image) => {
    if (seenImage.has(image.url)) return false;
    seenImage.add(image.url);
    return true;
  }).slice(0, 24);

  // A news search for "how to center a div" once returned a high-school
  // basketball score. Keep only headlines that actually mention the query.
  const STOP = new Set(["the", "and", "for", "with", "how", "what", "why", "does", "did", "can", "you", "your", "from", "into", "center", "centre"]);
  const tokens = normalise(query).split(" ").filter((token) => token.length > 3 && !STOP.has(token));
  const relevant = (headline: string) => {
    if (!tokens.length) return false;
    const text = headline.toLowerCase();
    // At least half the meaningful words, not merely one of them.
    const hits = tokens.filter((token) => text.includes(token)).length;
    return hits >= Math.ceil(tokens.length / 2);
  };
  const seenNews = new Set<string>();
  const news = [...google, ...bingFeed].filter((item) => {
    const link = item.url.replace(/#.*$/, "");
    if (seenNews.has(link) || !relevant(item.title)) return false;
    seenNews.add(link);
    return true;
  }).slice(0, 18);

  const value = { images, news, videos };
  if (images.length || news.length || videos.length) CATEGORY_CACHE.set(key, { at: Date.now(), ...value });
  return value;
}

/** One call that fills every tab, so switching tabs is instant. */
export async function searchEverything(query: string, tab: SearchTab): Promise<SearchBundle> {
  const key = normalise(query);
  const [web, categories, related, typed, google] = await Promise.all([
    searchWeb(query),
    searchCategories(query),
    bingPage(query).then((page) => page.related).catch(() => [] as string[]),
    bingSuggest(query).catch(() => [] as string[]),
    // Google's own completions lead the refinements, the way they lead the box.
    googleSuggest(query).catch(() => [] as string[]),
  ]);
  // Skip the query echoing itself back; keep the order the engine offered.
  const refinements = [...new Set([...google, ...related, ...typed])]
    .filter((text) => normalise(text) !== key)
    .slice(0, 10);
  return {
    tab,
    results: web.results,
    images: categories.images,
    news: categories.news,
    videos: categories.videos,
    facets: buildFacets(web.results, categories.news, query, refinements),
    cached: web.cached,
  };
}
