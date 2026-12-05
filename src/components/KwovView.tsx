"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Clock, Globe, Home, Image as ImageIcon, Loader2,
  Newspaper, Play, Plus, RotateCw, Search, Trash2, X,
} from "lucide-react";
import Link from "next/link";
import { KwovitTile, KwovEntry, KwovitLoading } from "./KwovMark";
import { KWOV_HOME, hostOf, normaliseUrl, shorten, titleOf, type KwovTab } from "@/lib/kwov";


/** YouTube's id, so a preview can be loaded without an API key. */
function youtubeId(url: string) {
  const match = url.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/);
  return match ? match[1] : "";
}


/** Feeds hand back HTML entities; a browser tab should show the real character. */
function decodeEntities(text: string) {
  return text
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

/** The grey path under a result, the way Chrome shows it. */
function pathOf(url: string) {
  try {
    const parsed = new URL(url);
    const path = decodeURIComponent(parsed.pathname).replace(/\/$/, "");
    return path.length > 42 ? `${path.slice(0, 42)}…` : path;
  } catch { return ""; }
}

/** The category strip: All, Images, News, Videos — Chrome's row, with counts. */
function SearchTabs({ category, setCategory, counts }: {
  category: Category;
  setCategory: (next: Category) => void;
  counts: Record<Category, number>;
}) {
  const tabs: { id: Category; label: string; Icon: typeof Search }[] = [
    { id: "all", label: "All", Icon: Search },
    { id: "images", label: "Images", Icon: ImageIcon },
    { id: "news", label: "News", Icon: Newspaper },
    { id: "videos", label: "Videos", Icon: Play },
  ];
  return (
    <div className="kwov-cats" role="tablist" aria-label="Search categories">
      {tabs.map(({ id, label, Icon }) => (
        <button key={id} type="button" role="tab" aria-selected={category === id} className={`kwov-cat ${category === id ? "on" : ""}`} onClick={() => setCategory(id)}>
          <Icon size={13} />{label}
          {counts[id] > 0 && <em>{counts[id]}</em>}
        </button>
      ))}
    </div>
  );
}

type SearchResult = { title: string; url: string; snippet: string; source: string };
type ImageHit = { title: string; url: string; page: string; source: string };
type NewsHit = { title: string; url: string; source: string; published: string; image?: string };
type VideoHit = { title: string; url: string; source: string; snippet: string };
type Facet = { label: string; count: number };
type Category = "all" | "images" | "news" | "videos";
type FeedStory = { title: string; url: string; source: string; published: string; image: string; section: string };
type FeedVideo = { title: string; url: string; source: string; snippet: string };
type ReadPage = { url: string; title: string; description: string; headings: string[]; text: string };
type HistoryRow = { id: string; title: string; url: string; read_at: string };

/**
 * Kwov — the browser inside Sportykit. Real tabs, real history, a reader view,
 * and a search that the agent borrows when it needs to read the web.
 */
const HISTORY_KEY = "scraypr:kwov-history";

/** Reading history, kept in the browser so Kwov needs no account or database. */
function readHistory(): HistoryRow[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as HistoryRow[]) : [];
  } catch {
    return [];
  }
}

function recordHistory(url: string, title: string) {
  try {
    const rows = readHistory();
    const row = { id: `h${rows.length}-${url}`, url, title } as HistoryRow;
    window.localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify([row, ...rows.filter((r) => r.url !== url)].slice(0, 60))
    );
  } catch {
    /* history is best effort */
  }
}

export function KwovView({ onExit }: { onExit?: () => void }) {
  const [tabs, setTabs] = useState<KwovTab[]>([{ id: "local", title: "New tab", url: KWOV_HOME }]);
  const [activeId, setActiveId] = useState("local");
  const [address, setAddress] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [images, setImages] = useState<ImageHit[]>([]);
  const [news, setNews] = useState<NewsHit[]>([]);
  const [videos, setVideos] = useState<VideoHit[]>([]);
  const [facets, setFacets] = useState<Facet[]>([]);
  const [category, setCategory] = useState<Category>("all");
  // The query that produced what is on screen, so the tabs can re-ask.
  const [liveQuery, setLiveQuery] = useState("");
  const [page, setPage] = useState<ReadPage | null>(null);
  // Pt. 14: everything opens inside Kwov — a video plays in a stage here, a
  // picture opens in a viewer here. Nothing sends the user out of the app.
  const [video, setVideo] = useState<VideoHit | null>(null);
  const [shot, setShot] = useState<ImageHit | null>(null);
  // The entry animation runs on every mount, i.e. every time Kwov is opened.
  const [entering, setEntering] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [back, setBack] = useState<string[]>([]);
  const [forward, setForward] = useState<string[]>([]);
  const addressRef = useRef<HTMLInputElement>(null);
  // Today's stories for the home page: real pages with real pictures.
  const [feed, setFeed] = useState<{ stories: FeedStory[]; sections: { section: string; items: FeedStory[] }[]; lead: FeedStory | null; videos: FeedVideo[]; trending: string[] } | null>(null);
  // Shown only if the boot somehow never finishes, so Kwov can never trap you.

  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];


  const loadTabs = useCallback(async () => {
    setHistory(readHistory().slice(0, 60));
  }, []);

  useEffect(() => {
    void (async () => {
      await Promise.resolve();
      await loadTabs();
    })();
  }, [loadTabs]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await Promise.resolve();
      if (cancelled || feed) return;
      try {
        const res = await fetch("/api/kwov/feed", { cache: "no-store" });
        const data = res.ok ? await res.json() : null;
        if (!cancelled && data) setFeed(data);
      } catch {
        /* the home page still searches without a feed */
      }
    })();
    return () => { cancelled = true; };
  }, [feed]);


  async function record(url: string, title: string) {
    recordHistory(url, title);
  }

  /** The single navigation path: search a query, or read a URL. */
  async function go(input: string, opts: { push?: boolean } = {}) {
    const url = normaliseUrl(input);
    setError("");
    setVideo(null);
    setShot(null);
    setResults([]);
    setImages([]); setNews([]); setVideos([]); setFacets([]);
    setPage(null);
    setBusy(true);

    if (opts.push !== false && active.url !== KWOV_HOME) {
      setBack((stack) => [...stack, active.url].slice(-40));
      setForward([]);
    }

    const label = url === KWOV_HOME ? "New tab" : url.startsWith(KWOV_HOME) ? "Search" : titleOf(url);
    setTabs((items) => items.map((tab) => tab.id === activeId ? { ...tab, url, title: label, loading: true } : tab));
    setAddress(url.startsWith(KWOV_HOME) ? decodeURIComponent(url.split("q=")[1] ?? "") : url);

    try {
      if (url === KWOV_HOME) {
        setTabs((items) => items.map((tab) => tab.id === activeId ? { ...tab, loading: false, title: "New tab" } : tab));
        return;
      }
      if (url.startsWith(KWOV_HOME)) {
        const query = decodeURIComponent(url.split("q=")[1] ?? "");
        const res = await fetch(`/api/kwov/search?q=${encodeURIComponent(query)}`, { cache: "no-store" });
        const data = (await res.json()) as {
          results?: SearchResult[]; images?: ImageHit[]; news?: NewsHit[]; videos?: VideoHit[]; facets?: Facet[]; error?: string;
        };
        if (!res.ok) throw new Error(data.error ?? "Search failed.");
        setResults(data.results ?? []);
        setImages(data.images ?? []);
        setNews(data.news ?? []);
        setVideos(data.videos ?? []);
        setFacets(data.facets ?? []);
        setLiveQuery(query);
        setCategory("all");
        if (!data.results?.length) setError(`Nothing on the web matches “${shorten(query, 40)}” yet. Try fewer or different words.`);
        setTabs((items) => items.map((tab) => tab.id === activeId ? { ...tab, loading: false, title: shorten(query, 26) } : tab));
      } else {
        const res = await fetch(`/api/kwov/read?url=${encodeURIComponent(url)}`, { cache: "no-store" });
        const data = (await res.json()) as ReadPage & { error?: string };
        if (!res.ok) throw new Error(data.error ?? "Couldn’t read that page.");
        setPage(data);
        setTabs((items) => items.map((tab) => tab.id === activeId ? { ...tab, loading: false, title: shorten(data.title || hostOf(url), 26) } : tab));
        void record(url, data.title || hostOf(url));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong.";
      setError(message);
      setTabs((items) => items.map((tab) => tab.id === activeId ? { ...tab, loading: false, error: message } : tab));
    } finally {
      setBusy(false);
      void loadTabs();
    }
  }

  function newTab() {
    setVideo(null);
    setShot(null);
    const id = `t${Date.now()}`;
    setTabs((items) => [...items, { id, title: "New tab", url: KWOV_HOME }]);
    setActiveId(id);
    setResults([]); setImages([]); setNews([]); setVideos([]); setFacets([]);
    setPage(null); setError(""); setAddress("");
    setBack([]); setForward([]);
    requestAnimationFrame(() => addressRef.current?.focus());
  }

  function closeTab(id: string) {
    setTabs((items) => {
      if (items.length === 1) return items;
      const next = items.filter((tab) => tab.id !== id);
      if (id === activeId) setActiveId(next[next.length - 1].id);
      return next;
    });
  }

  function stepBack() {
    const previous = back[back.length - 1];
    if (!previous) return;
    setForward((stack) => [active.url, ...stack].slice(0, 40));
    setBack((stack) => stack.slice(0, -1));
    void go(previous, { push: false });
  }

  function stepForward() {
    const next = forward[0];
    if (!next) return;
    setBack((stack) => [...stack, active.url].slice(-40));
    setForward((stack) => stack.slice(1));
    void go(next, { push: false });
  }

  const showingHome = active.url === KWOV_HOME;
  const showingSearch = active.url.startsWith(KWOV_HOME) && active.url !== KWOV_HOME;

  return (
    <div className="kwov kwov-full">
      {entering && <KwovEntry onDone={() => setEntering(false)} />}
      <div className="kwov-tabs" role="tablist" aria-label="Kwov tabs">
        <button type="button" className="kwov-exit" onClick={() => onExit?.()} title="Back to Sportykit" aria-label="Back to Sportykit"><ArrowLeft size={14} /></button>
        <div className="kwov-tab-strip">
          {tabs.map((tab) => (
            <div key={tab.id} className={`kwov-tab ${tab.id === activeId ? "on" : ""}`}>
              <button type="button" role="tab" aria-selected={tab.id === activeId} onClick={() => { setActiveId(tab.id); void go(tab.url, { push: false }); }}>
                {tab.loading ? <Loader2 className="spin" size={11} /> : tab.url === KWOV_HOME ? <Home size={11} /> : <Globe size={11} />}
                <span>{tab.title}</span>
              </button>
              {tabs.length > 1 && <button type="button" className="kwov-tab-x" onClick={() => closeTab(tab.id)} aria-label={`Close ${tab.title}`}><X size={10} /></button>}
            </div>
          ))}
        </div>
        <button type="button" className="kwov-newtab" onClick={newTab} title="New tab" aria-label="New tab"><Plus size={14} /></button>
      </div>

      <div className="kwov-bar">
        <button type="button" className="icon-button" onClick={stepBack} disabled={!back.length} title="Back" aria-label="Back"><ArrowLeft size={15} /></button>
        <button type="button" className="icon-button" onClick={stepForward} disabled={!forward.length} title="Forward" aria-label="Forward"><ArrowRight size={15} /></button>
        <form className="kwov-address" onSubmit={(event) => { event.preventDefault(); void go(address); }}>
          <Search size={13} />
          <input
            ref={addressRef}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="Search the web or enter an address"
            aria-label="Search or address"
            spellCheck={false}
          />
          {busy && <Loader2 className="spin" size={12} />}
        </form>
        <button type="button" className="icon-button" onClick={() => void go(active.url, { push: false })} title="Reload" aria-label="Reload"><RotateCw size={14} /></button>
        <button type="button" className={`icon-button ${showHistory ? "on" : ""}`} onClick={() => setShowHistory((value) => !value)} title="History" aria-label="History"><Clock size={14} /></button>
      </div>

      <div className="kwov-view">
        {showHistory && (
          <aside className="kwov-history" aria-label="Reading history">
            <header><span>History</span><button type="button" onClick={() => { setHistory([]); try { window.localStorage.removeItem("scraypr:kwov-history"); } catch { /* nothing to clear */ } }}><Trash2 size={11} />Clear</button></header>
            {history.length === 0 ? <p className="kwov-empty-note">Nothing read yet.</p> : (
              <ul>{history.map((row) => (
                <li key={row.id}>
                  <button type="button" onClick={() => { setShowHistory(false); void go(row.url); }}>
                    <strong>{row.title}</strong><small>{hostOf(row.url)}</small>
                  </button>
                </li>
              ))}</ul>
            )}
          </aside>
        )}

        <div className="kwov-page">
          {error && <p className="kwov-error" role="alert">{error}</p>}


          {/* A video plays here, inside Kwov. */}
          {video && (
            <div className="kwov-stage">
              <div className="kwov-stage-bar">
                <button type="button" className="icon-button" onClick={() => setVideo(null)} aria-label="Close the video"><ArrowLeft size={14} /></button>
                <span className="kwov-stage-title">{video.title}</span>
                <button type="button" className="kwov-stage-read" onClick={() => { const open = video; setVideo(null); void go(open.url); }}>Read the page</button>
              </div>
              <div className="kwov-stage-frame">
                {youtubeId(video.url) ? (
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${youtubeId(video.url)}?autoplay=1&rel=0&modestbranding=1`}
                    title={video.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <div className="kwov-stage-fallback">
                    <Play size={22} />
                    <p>{video.source} does not allow its video to be embedded, so Kwov cannot show it here without sending you away — which it will not do.</p>
                    <button type="button" onClick={() => { const open = video; setVideo(null); void go(open.url); }}>Read about it in Kwov instead</button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* A picture opens here, at size, with the page it came from one tap away. */}
          {shot && (
            <div className="kwov-shot">
              <div className="kwov-stage-bar">
                <button type="button" className="icon-button" onClick={() => setShot(null)} aria-label="Close the picture"><ArrowLeft size={14} /></button>
                <span className="kwov-stage-title">{shot.title}</span>
                <button type="button" className="kwov-stage-read" onClick={() => { const open = shot; setShot(null); void go(open.page); }}>Read the page</button>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shot.url} alt={shot.title} />
              <p className="kwov-shot-note">{shot.title} — {shot.source}, shown inside Kwov.</p>
            </div>
          )}

          {!video && !shot && showingHome && (
            <div className="kwov-home">
              <div className="kwov-home-top">
                <div className="kwov-home-title">
                  <KwovitTile size={26} />
                  <h1>Kwov</h1>
                </div>
                <p>The web, inside Sportykit — search, read, and open any page without leaving the app.</p>
                <form className="kwov-home-search" onSubmit={(event) => { event.preventDefault(); void go(address); }}>
                  <Search size={16} />
                  <input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Search the web or enter an address" aria-label="Search the web" />
                </form>
                <div className="kwov-shortcuts">
                  {[...new Set((feed?.trending ?? ["what AI agents shipped this week", "trending developer tools", "new in web development", "AI news"]).map(decodeEntities))]
                    .slice(0, 4)
                    .map((topic) => (
                      <button key={topic} type="button" onClick={() => { setAddress(topic); void go(topic); }} title={topic}>
                        {shorten(topic, 52)}
                      </button>
                    ))}
                </div>
              </div>

              {!feed && <KwovitLoading label="Gathering today’s stories…" mark={false} />}

              {feed?.lead && (
                <section className="kwov-feed-lead">
                  <button type="button" className="feed-lead-card" onClick={() => { setAddress(feed.lead!.url); void go(feed.lead!.url); }}>
                    {feed.lead.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={feed.lead.image} alt="" />
                    )}
                    <span className="feed-lead-body">
                      <small>{feed.lead.source} · {feed.lead.section}</small>
                      <strong>{decodeEntities(feed.lead.title)}</strong>
                      <em>Read it in Kwov</em>
                    </span>
                  </button>
                  {feed.videos.length > 0 && (
                    <div className="feed-lead-videos">
                      <h2>Watch</h2>
                      {feed.videos.slice(0, 3).map((video) => (
                        <button key={video.url} type="button" className="feed-video" onClick={() => setVideo(video)}>
                          <span className="feed-video-thumb">{youtubeId(video.url) && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={`https://i.ytimg.com/vi/${youtubeId(video.url)}/mqdefault.jpg`} alt="" loading="lazy" />
                          )}</span>
                          <span className="feed-video-body">
                            <strong>{decodeEntities(video.title)}</strong>
                            <small>{video.source}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {(feed?.sections ?? []).map(({ section, items }) => (
                <section key={section} className="kwov-feed-row">
                  <h2>{section}</h2>
                  <div className="feed-cards">
                    {items.map((story) => (
                      <button key={story.url} type="button" className="feed-card" onClick={() => { setAddress(story.url); void go(story.url); }}>
                        <span className="feed-card-media">
                          {story.image
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={story.image} alt="" loading="lazy" />
                            : <span className="feed-card-blank">{story.source.slice(0, 1)}</span>}
                        </span>
                        <small>{story.source}</small>
                        <strong>{story.title}</strong>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {!video && !shot && showingSearch && (
            <div className="kwov-search-page">
              <SearchTabs
                category={category}
                setCategory={setCategory}
                counts={{ all: results.length, images: images.length, news: news.length, videos: videos.length }}
              />

              {facets.length > 0 && category === "all" && (
                <div className="kwov-refine" aria-label="Refine">
                  <span className="kwov-refine-label">Refine</span>
                  {facets.map((facet) => (
                    <button key={facet.label} type="button" className="kwov-chip" onClick={() => { setAddress(facet.label); void go(facet.label); }}>
                      {facet.label}{facet.count ? <em>{facet.count}</em> : null}
                    </button>
                  ))}
                </div>
              )}

              <div className="kwov-search-body">
                <div className="kwov-search-main">
                  {category === "all" && (
                    results.length === 0 && !busy
                      ? <p className="kwov-empty-note">No web pages matched. Try the other tabs.</p>
                      : <ol className="serp">
                          {results.map((result, index) => (
                            <li key={result.url} className="serp-item">
                              <div className="serp-head">
                                <span className="serp-favicon" aria-hidden="true">{result.source.slice(0, 1).toUpperCase()}</span>
                                <span className="serp-crumb">
                                  <span className="serp-site">{result.source}</span>
                                  <span className="serp-path">{pathOf(result.url)}</span>
                                </span>
                              </div>
                              <button type="button" className="serp-title" onClick={() => void go(result.url)}>{result.title}</button>
                              {result.snippet && <p className="serp-snippet">{result.snippet}</p>}

                              {/* Chrome drops an image pack and a video into the main list;
                                  so does this, so the All tab is not text-only. */}
                              {index === 2 && images.length > 0 && (
                                <div className="serp-pack">
                                  <div className="serp-pack-head">
                                    <span>Images for “{shorten(liveQuery, 32)}”</span>
                                    <button type="button" onClick={() => setCategory("images")}>See all <ArrowRight size={11} /></button>
                                  </div>
                                  <div className="serp-pack-grid">
                                    {images.slice(0, 6).map((image) => (
                                      <button key={image.url} type="button" onClick={() => setCategory("images")} aria-label={image.title}>
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={image.url} alt={image.title} loading="lazy" />
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {index === 5 && videos.length > 0 && (
                                <button type="button" className="serp-video-link serp-pack-video" onClick={() => setVideo(videos[0])}>
                                  <span className="serp-video-thumb">
                                    {youtubeId(videos[0].url) && (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img src={`https://i.ytimg.com/vi/${youtubeId(videos[0].url)}/mqdefault.jpg`} alt="" loading="lazy" />
                                    )}
                                    <span className="serp-video-play" aria-hidden="true">▶</span>
                                  </span>
                                  <span className="serp-video-body">
                                    <span className="serp-video-title">{videos[0].title}</span>
                                    <span className="serp-video-meta">{videos[0].source} · plays in Kwov</span>
                                  </span>
                                </button>
                              )}
                            </li>
                          ))}
                        </ol>
                  )}

                  {category === "images" && (
                    images.length === 0 && !busy
                      ? <p className="kwov-empty-note">No pictures for that. Try a plainer word.</p>
                      : <div className="img-grid">
                          {images.map((image) => (
                            <button key={image.url} type="button" className="img-card" title={image.title} onClick={() => setShot(image)}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={image.url} alt={image.title} loading="lazy" />
                              <span>{image.title}</span>
                            </button>
                          ))}
                        </div>
                  )}

                  {category === "news" && (
                    news.length === 0 && !busy
                      ? <p className="kwov-empty-note">No news for that yet.</p>
                      : <ol className="serp serp-news">
                          {news.map((item) => (
                            <li key={item.url} className={`serp-item serp-news-item ${item.image ? "has-thumb" : ""}`}>
                              {item.image && (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img className="serp-thumb" src={item.image} alt="" loading="lazy" />
                              )}
                              <div className="serp-news-text">
                                <div className="serp-head">
                                  <span className="serp-favicon" aria-hidden="true">{item.source.slice(0, 1).toUpperCase()}</span>
                                  <span className="serp-crumb"><span className="serp-site">{item.source}</span>{item.published && <span className="serp-path">· {item.published}</span>}</span>
                                </div>
                                <button type="button" className="serp-title" onClick={() => void go(item.url)}>{item.title}</button>
                              </div>
                            </li>
                          ))}
                        </ol>
                  )}

                  {category === "videos" && (
                    videos.length === 0 && !busy
                      ? <p className="kwov-empty-note">No videos for that.</p>
                      : <ol className="serp">
                          {videos.map((item) => (
                            <li key={item.url} className="serp-item serp-video">
                              <button type="button" className="serp-video-link" onClick={() => setVideo(item)}>
                                <span className="serp-video-thumb">
                                  {youtubeId(item.url) && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={`https://i.ytimg.com/vi/${youtubeId(item.url)}/mqdefault.jpg`} alt="" loading="lazy" />
                                  )}
                                  <span className="serp-video-play" aria-hidden="true">▶</span>
                                </span>
                                <span className="serp-video-body">
                                  <span className="serp-video-title">{item.title}</span>
                                  <span className="serp-video-meta">{item.source} · plays in Kwov</span>
                                </span>
                              </button>
                            </li>
                          ))}
                        </ol>
                  )}
                </div>

                <aside className="kwov-search-aside">
                  {news.length > 0 && (
                    <section>
                      <h2>In the news</h2>
                      {news.slice(0, 4).map((item) => (
                        <button key={item.url} type="button" onClick={() => { setCategory("news"); }}>
                          <strong>{item.title}</strong>
                          <small>{item.source}{item.published ? ` · ${item.published}` : ""}</small>
                        </button>
                      ))}
                    </section>
                  )}
                  {images.length > 0 && (
                    <section>
                      <h2>Pictures</h2>
                      <div className="aside-thumbs">
                        {images.slice(0, 6).map((image) => (
                          <button key={image.url} type="button" onClick={() => setCategory("images")} aria-label={image.title}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={image.url} alt={image.title} loading="lazy" />
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                  <section>
                    <h2>Search shortcuts</h2>
                    <p className="aside-hint">Press <kbd>/</kbd> to jump to the address bar, <kbd>Esc</kbd> to close a menu.</p>
                  </section>
                </aside>
              </div>
            </div>
          )}

          {!video && !shot && page && !showingHome && !showingSearch && (
            <article className="kwov-reader">
              <header>
                <p className="kwov-reader-host"><BookOpen size={12} />{hostOf(page.url)}</p>
                <h1>{page.title || hostOf(page.url)}</h1>
                {page.description && <p className="kwov-reader-desc">{page.description}</p>}
                <span className="kwov-reader-open">Read in Kwov <BookOpen size={12} /></span>
              </header>
              {page.headings.length > 0 && (
                <nav className="kwov-reader-toc" aria-label="On this page">
                  {page.headings.map((heading) => <span key={heading}>{heading}</span>)}
                </nav>
              )}
              <div className="kwov-reader-text">{page.text}</div>
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
