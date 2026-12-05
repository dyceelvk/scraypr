"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  Newspaper,
  ArrowRightLeft,
  Activity,
  Search,
  Shield,
  Globe2,
  ExternalLink,
  RefreshCw,
  Trophy,
  CalendarDays,
  MapPin,
  Link2,
  Users,
  Play,
  Image as ImageIcon,
  Film,
  X,
  Volume2,
  VolumeX,
} from "lucide-react";

/**
 * Explore — the discovery half of Sportykit.
 *
 * Five panes, all fed by real sources:
 *   • News     → /api/news   (public RSS from BBC / Sky / ESPN / Guardian / BBC Africa)
 *   • Videos   → /api/media  (public upload feeds from Sky, talkSPORT, ESPN, PL, SuperSport, CAF, GOAL)
 *   • Pictures → the same news feeds, image-first
 *   • Clubs    → /api/clubs  (1,934 clubs, 126 countries, crests from Wikidata)
 *   • Countries→ /api/clubs, grouped
 *
 * There is no embedded browser view: a Chromium panel inside a native app is a
 * policy problem and a memory problem, so articles open in the system browser
 * where the publisher gets the visit and the ad revenue.
 */

interface Article {
  id: string;
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
  summary: string;
  image: string | null;
}

interface Video {
  id: string;
  title: string;
  channel: string;
  url: string;
  thumbnail: string | null;
  publishedAt: string | null;
  description: string;
}

interface Club {
  id: string;
  name: string;
  country: string;
  league: string | null;
  logo: string | null;
  founded: string | null;
  stadium: string | null;
  city: string | null;
  site: string | null;
}

const SECTIONS = [
  { id: "news", label: "News", icon: Newspaper },
  { id: "videos", label: "Videos", icon: Film },
  { id: "pictures", label: "Pictures", icon: ImageIcon },
  { id: "clubs", label: "Clubs", icon: Shield },
  { id: "countries", label: "Countries", icon: Globe2 },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

interface ResearchStory {
  id: string;
  title: string;
  link: string;
  source: string;
  publishedAt: string | null;
  kind: "transfer" | "injury" | "team" | "general";
}

const ago = (iso: string | null) => {
  if (!iso) return "";
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
};

/**
 * Club mark: the club's own crest when the directory has one we can serve, and a
 * neutral shield with its initials when it does not. A missing file falls back
 * to the shield instead of leaving a broken-image frame.
 */
function ClubMark({
  logo,
  size = 36,
  name,
}: {
  logo: string | null;
  size?: number;
  name: string;
}) {
  const [broken, setBroken] = useState(false);
  /**
   * Hotlinked file-page URLs (the old directory format) are rewritten through
   * our own proxy; every crest the library owns is already served locally and
   * is left alone.
   */
  const src =
    logo && !logo.startsWith("/api/") && /wikimedia\.org$|wikimedia\.org\//i.test(logo)
      ? `/api/crest/${encodeURIComponent(name)}?src=${encodeURIComponent(logo)}`
      : logo;

  if (src && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={`${name} crest`}
        loading="lazy"
        onError={() => setBroken(true)}
        className="shrink-0 object-contain"
        style={{ width: size, height: size }}
      />
    );
  }
  const initials = name
    .replace(/\b(F\.C\.|FC|CF|SC|AC|AFC|Club)\b/gi, "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <div
      className="shrink-0 rounded-full bg-[var(--sf-raise)] border border-white/10 flex items-center justify-center"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span
        className="font-extrabold text-cyan-300/80"
        style={{ fontSize: Math.max(9, Math.round(size / 3.2)) }}
      >
        {initials || <Shield className="w-4 h-4 text-slate-500" />}
      </span>
    </div>
  );
}

export function ExploreView({ onOpenClub }: { onOpenClub?: (club: Club) => void }) {
  const [section, setSection] = useState<SectionId>("news");
  const [loading, setLoading] = useState(true);
  const [articles, setArticles] = useState<Article[]>([]);
  const [newsError, setNewsError] = useState<string | null>(null);
  const [feed, setFeed] = useState<string>("all");

  const [clubs, setClubs] = useState<Club[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [totalClubs, setTotalClubs] = useState(0);
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState<string | null>(null);
  const [selected, setSelected] = useState<Club | null>(null);
  const [clubsLoading, setClubsLoading] = useState(false);

  // Videos + pictures are the "browse the internet" half of Explore.
  const [videos, setVideos] = useState<Video[]>([]);
  const [videosLoading, setVideosLoading] = useState(true);
  const [videosError, setVideosError] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  /** The clip the user actually pressed play on, and whether it has sound. */
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [embeddable, setEmbeddable] = useState<Record<string, boolean>>({});
  const [lightbox, setLightbox] = useState<Article | null>(null);
  const [webQuery, setWebQuery] = useState("");
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const loadNews = useCallback(async (which: string) => {
    setLoading(true);
    setNewsError(null);
    try {
      const res = await fetch(`/api/news?feed=${encodeURIComponent(which)}`, { cache: "no-store" });
      const data = await res.json();
      if (data.status === "ok") {
        setArticles(data.articles as Article[]);
        if (data.articles.length === 0) {
          setNewsError("The feeds returned nothing just now. Try refresh in a minute.");
        }
      } else {
        setNewsError("Couldn't reach the news feeds.");
      }
    } catch {
      setNewsError("Couldn't reach the news feeds.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // setState lands after the fetch resolves (async IIFE), never synchronously.
    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch(`/api/news?feed=${encodeURIComponent(feed)}`, { cache: "no-store" });
        const data = await res.json();
        if (cancelled) return;
        if (data.status === "ok") {
          setArticles(data.articles as Article[]);
          if (data.articles.length === 0) {
            setNewsError("The feeds returned nothing just now. Try refresh in a minute.");
          }
        } else {
          setNewsError("Couldn't reach the news feeds.");
        }
      } catch {
        if (!cancelled) setNewsError("Couldn't reach the news feeds.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [feed]);

  const loadVideos = useCallback(async () => {
    setVideosLoading(true);
    setVideosError(null);
    try {
      const res = await fetch("/api/media", { cache: "no-store" });
      const data = await res.json();
      if (data.status === "ok") {
        setVideos(data.videos as Video[]);
        if (data.videos.length === 0) {
          setVideosError("No clips came back just now. Try again in a minute.");
        }
      } else {
        setVideosError("Couldn't reach the video feeds.");
      }
    } catch {
      setVideosError("Couldn't reach the video feeds.");
    } finally {
      setVideosLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load on first visit to the tab. setState lands after the fetch resolves,
    // never synchronously in the effect body.
    if (section !== "videos" || videos.length > 0) return;
    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch("/api/media", { cache: "no-store" });
        const data = await res.json();
        if (cancelled) return;
        if (data.status === "ok") {
          setVideos(data.videos as Video[]);
          if (data.videos.length === 0) {
            setVideosError("No clips came back just now. Try again in a minute.");
          }
        } else {
          setVideosError("Couldn't reach the video feeds.");
        }
      } catch {
        if (!cancelled) setVideosError("Couldn't reach the video feeds.");
      } finally {
        if (!cancelled) setVideosLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [section, videos.length]);

  /** Ask once per clip whether it can be embedded here at all. */
  const ensureEmbeddable = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/media/oembed?id=${encodeURIComponent(id)}`, { cache: "force-cache" });
        const data = await res.json();
        setEmbeddable((prev) => ({ ...prev, [id]: !!data.embeddable }));
      } catch {
        setEmbeddable((prev) => ({ ...prev, [id]: false }));
      }
    },
    []
  );

  // Some uploads forbid embedding. Ask once per clip before showing a player,
  // so nobody gets a dead "video unavailable" frame mid-scroll.
  useEffect(() => {
    if (!previewId || embeddable[previewId] !== undefined) return;
    let cancelled = false;
    const run = async () => {
      try {
        const res = await fetch(`/api/media/oembed?id=${encodeURIComponent(previewId)}`, { cache: "force-cache" });
        const data = await res.json();
        if (!cancelled) setEmbeddable((prev) => ({ ...prev, [previewId]: !!data.embeddable }));
      } catch {
        if (!cancelled) setEmbeddable((prev) => ({ ...prev, [previewId]: false }));
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [previewId, embeddable]);

  // One clip previews at a time: whichever card is most of the way into view.
  // Everything else stays a still poster, so scrolling 30 clips costs one stream.
  useEffect(() => {
    if (section !== "videos") return;
    const nodes = Object.values(cardRefs.current).filter((n): n is HTMLDivElement => !!n);
    if (!nodes.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const shown = entries.filter((e) => e.isIntersecting);
        const best = shown.sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (best && best.intersectionRatio > 0.55) {
          setPreviewId((best.target as HTMLElement).dataset.videoId ?? null);
        } else if (shown.length === 0) {
          setPreviewId(null);
        }
      },
      { threshold: [0, 0.55, 0.9] }
    );
    nodes.forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [section, videos]);

  const loadClubs = useCallback(async (q: string, c: string | null) => {
    setClubsLoading(true);
    try {
      const params = new URLSearchParams({ limit: "60" });
      if (q.trim()) params.set("q", q.trim());
      if (c) params.set("country", c);
      const res = await fetch(`/api/clubs?${params.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (data.status === "ok") {
        setClubs(data.results as Club[]);
        setCountries(data.countries as string[]);
        setTotalClubs(data.total as number);
      }
    } catch {
      /* keep whatever is on screen */
    } finally {
      setClubsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (section !== "clubs" && section !== "countries") return;
    const t = setTimeout(() => void loadClubs(query, country), 250);
    return () => clearTimeout(t);
  }, [section, query, country, loadClubs]);

  // Nigeria, Ghana, Kenya, South Africa and the other African leagues are a big
  // part of the audience, so they are pinned to the front of the chip row.
  const HOME_COUNTRIES = [
    "Nigeria", "Ghana", "Kenya", "South Africa", "Egypt", "Cameroon",
    "Ivory Coast", "Morocco", "Algeria", "Tunisia", "Senegal", "Uganda",
    "Tanzania", "Zambia", "Zimbabwe", "England", "Spain", "Italy",
    "Germany", "France", "Brazil", "Argentina", "United States",
  ];

  // Feeds repeat the same photo across related stories; the picture desk should
  // show the photo once.
  const pictureArticles = useMemo(() => {
    const seen = new Set<string>();
    return articles.filter((a) => {
      if (!a.image || seen.has(a.image)) return false;
      seen.add(a.image);
      return true;
    });
  }, [articles]);

  const countryList = useMemo(() => {
    const pinned = HOME_COUNTRIES.filter((c) => countries.includes(c));
    return [...pinned, ...countries.filter((c) => !pinned.includes(c))];
  }, [countries]);

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Section switcher — static, never scrolls with the content. */}
      <div className="shrink-0 px-3 pt-2.5 pb-2 bg-[var(--sf-shell)]">
        <h1 className="text-lg font-extrabold text-white tracking-tight mb-2 px-0.5">Discover</h1>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            const active = section === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSection(s.id)}
                aria-pressed={active}
                className={`shrink-0 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold cursor-pointer transition-all ${
                  active
                    ? "bg-gradient-to-r from-cyan-500/90 to-blue-600/90 text-white shadow-[0_0_14px_rgba(34,211,238,0.3)]"
                    : "bg-[var(--sf-panel)] text-slate-400 border border-white/10"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-4 space-y-2.5">
        {/* ------------------------------- NEWS ------------------------------ */}
        {section === "news" && (
          <>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {[
                { id: "all", label: "Everything" },
                { id: "football", label: "BBC" },
                { id: "premier", label: "Sky" },
                { id: "world", label: "ESPN" },
                { id: "transfer", label: "Transfers" },
                { id: "africa", label: "Africa" },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFeed(f.id)}
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                    feed === f.id
                      ? "bg-cyan-400 text-[var(--sf-shell)]"
                      : "bg-[var(--sf-panel)] text-slate-300 border border-white/10"
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => void loadNews(feed)}
                className="shrink-0 w-7 h-7 rounded-full bg-[var(--sf-panel)] border border-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
                aria-label="Refresh news"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>

            {/* The feeds are a starting point, not a fence: anything else goes
                to the open web in a new tab, where the publisher keeps the visit. */}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const q = webQuery.trim();
                if (!q) return;
                window.open(
                  `https://duckduckgo.com/?q=${encodeURIComponent(q)}`,
                  "_blank",
                  "noopener,noreferrer"
                );
              }}
              className="flex items-center gap-2 rounded-2xl bg-[var(--sf-panel)] border border-white/10 px-3 py-2"
            >
              <Globe2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                value={webQuery}
                onChange={(event) => setWebQuery(event.target.value)}
                placeholder="Search the whole web — club, player, story…"
                aria-label="Search the web"
                className="flex-1 bg-transparent text-[11.5px] text-white placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Open the search"
                className="shrink-0 flex items-center gap-1 rounded-full bg-cyan-500/15 border border-cyan-400/30 px-2 py-0.5 text-[9.5px] font-bold text-cyan-200 cursor-pointer"
              >
                Go <ExternalLink className="w-2.5 h-2.5" />
              </button>
            </form>

            {loading && (
              <div className="flex items-center gap-2 justify-center py-10 text-cyan-300 text-[11px]">
                <Loader2 className="w-4 h-4 animate-spin" /> Pulling the latest…
              </div>
            )}

            {!loading && newsError && (
              <div className="rounded-2xl bg-[var(--sf-panel)] border border-amber-400/25 p-3 text-[11px] text-amber-300">
                {newsError}
              </div>
            )}

            {!loading &&
              articles.map((a) => (
                <a
                  key={a.id}
                  href={a.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block rounded-2xl bg-[var(--sf-panel)] border border-white/10 overflow-hidden hover:border-cyan-400/40 transition-colors"
                >
                  {a.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.image} alt="" className="w-full h-32 object-cover" />
                  )}
                  <div className="p-3">
                    <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wide text-cyan-300">
                      <span>{a.source}</span>
                      <span className="text-slate-600">•</span>
                      <span className="text-slate-500 normal-case font-semibold">{ago(a.publishedAt)}</span>
                    </div>
                    <p className="mt-1 text-[13px] font-extrabold text-white leading-snug">{a.title}</p>
                    {a.summary && (
                      <p className="mt-1 text-[10.5px] text-slate-400 leading-snug line-clamp-3">
                        {a.summary}
                      </p>
                    )}
                    <div className="mt-1.5 flex items-center gap-1 text-[9.5px] text-slate-500">
                      Read on {a.source} <ExternalLink className="w-2.5 h-2.5" />
                    </div>
                  </div>
                </a>
              ))}
          </>
        )}

        {/* ------------------------------ VIDEOS ----------------------------- */}
        {section === "videos" && (
          <>
            <div className="rounded-2xl bg-[var(--sf-panel)] border border-white/10 px-3 py-2">
              <p className="text-[11px] font-bold text-white flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5 text-cyan-300" />
                Football video, straight from the channels
              </p>
              <p className="mt-0.5 text-[9.5px] leading-snug text-slate-500">
                Clips preview quietly as you scroll. Tap play to watch here with sound — the channel keeps the view.
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void loadVideos()}
                className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--sf-panel)] border border-white/10 text-[10px] font-bold text-slate-300 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${videosLoading ? "animate-spin" : ""}`} /> Refresh
              </button>
              <span className="text-[9.5px] text-slate-500">
                {videos.length ? `${videos.length} clips` : ""}
              </span>
            </div>

            {videosLoading && (
              <div className="flex items-center gap-2 justify-center py-10 text-cyan-300 text-[11px]">
                <Loader2 className="w-4 h-4 animate-spin" /> Pulling today&apos;s clips…
              </div>
            )}

            {!videosLoading && videosError && (
              <div className="rounded-2xl bg-[var(--sf-panel)] border border-amber-400/25 p-3 text-[11px] text-amber-300">
                {videosError}
              </div>
            )}

            {!videosLoading &&
              videos.map((v) => {
                const live = previewId === v.id && embeddable[v.id] === true;
                return (
                  <div
                    key={v.id}
                    ref={(node) => {
                      cardRefs.current[v.id] = node;
                    }}
                    data-video-id={v.id}
                    className="rounded-2xl bg-[var(--sf-panel)] border border-white/10 overflow-hidden"
                  >
                    <div className="relative aspect-video bg-black">
                      {playingId === v.id && embeddable[v.id] === true ? (
                        <>
                          <iframe
                            src={`https://www.youtube.com/embed/${v.id}?autoplay=1&mute=${
                              soundOn ? 0 : 1
                            }&controls=1&modestbranding=1&playsinline=1&rel=0`}
                            title={v.title}
                            allow="autoplay; encrypted-media; picture-in-picture"
                            allowFullScreen
                            referrerPolicy="origin"
                            className="absolute inset-0 h-full w-full"
                          />
                          <button
                            type="button"
                            onClick={() => setSoundOn((on) => !on)}
                            aria-pressed={soundOn}
                            aria-label={soundOn ? "Mute this video" : "Unmute this video"}
                            className="absolute bottom-2 right-2 z-10 flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1.5 text-[10px] font-bold text-white ring-1 ring-white/25 backdrop-blur-sm cursor-pointer"
                          >
                            {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                            {soundOn ? "Sound on" : "Muted"}
                          </button>
                        </>
                      ) : live ? (
                        <iframe
                          src={`https://www.youtube.com/embed/${v.id}?autoplay=1&mute=1&controls=0&modestbranding=1&playsinline=1&rel=0`}
                          title={v.title}
                          allow="autoplay; encrypted-media; picture-in-picture"
                          referrerPolicy="origin"
                          className="absolute inset-0 h-full w-full pointer-events-none"
                        />
                      ) : v.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={v.thumbnail} alt="" className="absolute inset-0 h-full w-full object-cover" />
                      ) : null}
                      {playingId !== v.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlayingId(v.id);
                            setSoundOn(true);
                            void ensureEmbeddable(v.id);
                          }}
                          className="absolute inset-0 flex items-center justify-center cursor-pointer"
                          aria-label={`Play ${v.title} with sound`}
                        >
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55 ring-1 ring-white/25 backdrop-blur-sm">
                            <Play className="ml-0.5 h-5 w-5 text-white" />
                          </span>
                        </button>
                      )}
                    </div>
                    <div className="p-3">
                      <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wide text-cyan-300">
                        <span>{v.channel}</span>
                        <span className="text-slate-600">•</span>
                        <span className="text-slate-500 normal-case font-semibold">{ago(v.publishedAt)}</span>
                      </div>
                      <p className="mt-1 text-[12.5px] font-extrabold text-white leading-snug line-clamp-2">
                        {v.title}
                      </p>
                      <a
                        href={v.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1.5 inline-flex items-center gap-1 text-[9.5px] text-slate-500 hover:text-cyan-300"
                      >
                        Watch on {v.channel} <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
          </>
        )}

        {/* ----------------------------- PICTURES ---------------------------- */}
        {section === "pictures" && (
          <>
            {loading && (
              <div className="flex items-center gap-2 justify-center py-10 text-cyan-300 text-[11px]">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading the picture desk…
              </div>
            )}

            {!loading && (
              <div className="grid grid-cols-2 gap-1.5">
                {pictureArticles.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setLightbox(a)}
                      className="relative overflow-hidden rounded-xl border border-white/10 bg-[var(--sf-panel)] cursor-pointer group"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={a.image as string}
                        alt=""
                        className="h-32 w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-1.5 pt-6 text-left">
                        <span className="block text-[9px] font-bold uppercase tracking-wide text-cyan-300">
                          {a.source}
                        </span>
                        <span className="mt-0.5 block text-[10px] font-semibold leading-tight text-white line-clamp-2">
                          {a.title}
                        </span>
                      </span>
                    </button>
                  ))}
              </div>
            )}

            {!loading && articles.filter((a) => a.image).length === 0 && (
              <div className="rounded-2xl bg-[var(--sf-panel)] border border-white/10 p-4 text-center text-[11px] text-slate-400">
                No pictures in the feeds right now — try the Videos tab.
              </div>
            )}
          </>
        )}

        {/* ------------------------------- CLUBS ----------------------------- */}
        {(section === "clubs" || section === "countries") && (
          <>
            <div className="flex items-center gap-2 rounded-2xl bg-[var(--sf-panel)] border border-white/10 px-3 py-2">
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any club, league or country…"
                className="flex-1 bg-transparent text-[12px] text-white placeholder:text-slate-500 focus:outline-none"
              />
              {clubsLoading && <Loader2 className="w-3 h-3 animate-spin text-cyan-300" />}
            </div>

            <p className="px-1 text-[9.5px] text-slate-500">
              {totalClubs.toLocaleString("en-NG")} clubs · {countries.length} countries · crests via
              Wikidata
            </p>

            {section === "countries" && (
              <div className="flex flex-wrap gap-1.5 pb-1">
                <button
                  type="button"
                  onClick={() => setCountry(null)}
                  className={`px-2 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                    country === null ? "bg-cyan-400 text-[var(--sf-shell)]" : "bg-[var(--sf-panel)] text-slate-300 border border-white/10"
                  }`}
                >
                  All
                </button>
                {countryList.slice(0, 40).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCountry(c === country ? null : c)}
                    className={`px-2 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                      country === c
                        ? "bg-cyan-400 text-[var(--sf-shell)]"
                        : "bg-[var(--sf-panel)] text-slate-300 border border-white/10"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}

            {clubs.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelected(c);
                  onOpenClub?.(c);
                }}
                className="w-full flex items-center gap-3 rounded-2xl bg-[var(--sf-panel)] border border-white/10 px-3 py-2.5 text-left cursor-pointer hover:border-cyan-400/40"
              >
                <ClubMark logo={c.logo} size={36} name={c.name} />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-extrabold text-white truncate">{c.name}</p>
                  <p className="text-[10px] text-slate-400 truncate">
                    {c.league ?? "—"} · {c.country}
                  </p>
                </div>
              </button>
            ))}

            {!clubsLoading && clubs.length === 0 && (
              <div className="rounded-2xl bg-[var(--sf-panel)] border border-white/10 p-4 text-center">
                <p className="text-[11.5px] text-slate-400">
                  No club matches “{query}”. Try the club&apos;s full name or its country.
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Picture lightbox — the picture big, the story one tap away. */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-[var(--sf-panel)] border border-white/15"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Close picture"
              className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightbox.image as string}
              alt=""
              className="max-h-[58vh] w-full bg-black object-contain"
            />
            <div className="space-y-2 p-3">
              <p className="text-[9px] font-bold uppercase tracking-wide text-cyan-300">
                {lightbox.source}
                {lightbox.publishedAt ? ` · ${ago(lightbox.publishedAt)}` : ""}
              </p>
              <p className="text-[13px] font-extrabold leading-snug text-white">{lightbox.title}</p>
              <div className="flex items-center gap-2">
                <a
                  href={lightbox.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-3 py-2 text-center text-[11.5px] font-bold text-white"
                >
                  Read on {lightbox.source}
                </a>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  className="rounded-xl border border-white/10 bg-[var(--sf-raise)] px-3 py-2 text-[11.5px] font-bold text-slate-300 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Club sheet */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[var(--sf-panel)] border border-cyan-400/25 p-4 space-y-3 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <ClubMark logo={selected.logo} size={56} name={selected.name} />
              <div className="min-w-0">
                <p className="text-[15px] font-extrabold text-white leading-tight">{selected.name}</p>
                <p className="text-[10.5px] text-cyan-300">{selected.league ?? selected.country}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {selected.country && (
                <Fact icon={Globe2} label="Country" value={selected.country} />
              )}
              {selected.city && <Fact icon={MapPin} label="City" value={selected.city} />}
              {selected.founded && (
                <Fact icon={CalendarDays} label="Founded" value={selected.founded} />
              )}
              {selected.stadium && (
                <Fact icon={Trophy} label="Stadium" value={selected.stadium} />
              )}
            </div>

            {selected.site && (
              <a
                href={selected.site}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-xl bg-[var(--sf-raise)] border border-white/10 px-3 py-2 text-[10.5px] font-semibold text-cyan-200"
              >
                <span className="flex items-center gap-1.5">
                  <Link2 className="w-3 h-3" /> Official site
                </span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}

            <ClubResearch club={selected} />

            <button
              type="button"
              onClick={() => setSelected(null)}
              className="w-full py-2 rounded-xl bg-white/10 text-[11px] font-bold text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}


/**
 * Club research — Sportykit's own desk.
 *
 * Instead of printing a disclaimer about licensed feeds, it walks the open news
 * index for this club and shows what was actually written in the last month:
 * signings, contract news, injuries, team news. Every line is a dated article
 * from a real newsroom, linked back to the publisher.
 */
function ClubResearch({ club }: { club: Club }) {
  const [stories, setStories] = useState<ResearchStory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "transfer" | "injury">("all");
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/club-research?name=${encodeURIComponent(club.name)}&country=${encodeURIComponent(club.country ?? "")}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (cancelled) return;
        setStories((data.stories ?? []) as ResearchStory[]);
        if (data.message) setError(data.message as string);
        else if (!data.stories?.length) setError("No fresh reporting for this club in the last month.");
      } catch {
        if (!cancelled) setError("Couldn't reach the news index just now.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [club.name, club.country, nonce]);

  const shown = stories.filter((s) => filter === "all" || s.kind === filter);
  const transfers = stories.filter((s) => s.kind === "transfer").length;
  const injuries = stories.filter((s) => s.kind === "injury").length;

  return (
    <div className="rounded-2xl bg-[var(--sf-shell)] border border-white/10 px-3 py-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
          <Newspaper className="w-3 h-3 text-cyan-300" /> Squad &amp; transfers · live desk
        </p>
        <button
          type="button"
          onClick={() => setNonce((n) => n + 1)}
          className="text-slate-400 hover:text-cyan-300 cursor-pointer"
          aria-label="Refresh club research"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {!loading && stories.length > 0 && (
        <div className="flex gap-1.5">
          {([
            { id: "all" as const, label: `All ${stories.length}` },
            { id: "transfer" as const, label: `Moves ${transfers}` },
            { id: "injury" as const, label: `Team news ${injuries}` },
          ]).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-2 py-0.5 rounded-full text-[9px] font-bold cursor-pointer ${
                filter === f.id
                  ? "bg-cyan-400 text-[var(--sf-shell)]"
                  : "bg-[var(--sf-panel)] text-slate-300 border border-white/10"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {loading && (
        <p className="flex items-center gap-1.5 text-[10px] text-cyan-300 py-1">
          <Loader2 className="w-3 h-3 animate-spin" /> Reading the wires for {club.name}…
        </p>
      )}

      {!loading && error && <p className="text-[10px] text-slate-400 leading-snug">{error}</p>}

      <div className="space-y-1.5">
        {shown.slice(0, 8).map((s) => {
          const Icon = s.kind === "transfer" ? ArrowRightLeft : s.kind === "injury" ? Activity : Newspaper;
          return (
            <a
              key={s.id}
              href={s.link}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-2 rounded-xl bg-[var(--sf-panel)] border border-white/5 px-2 py-1.5 hover:border-cyan-400/40"
            >
              <Icon
                className={`w-3 h-3 mt-0.5 shrink-0 ${
                  s.kind === "transfer" ? "text-emerald-300" : s.kind === "injury" ? "text-rose-300" : "text-cyan-300"
                }`}
              />
              <span className="min-w-0">
                <span className="block text-[10.5px] font-semibold text-white leading-snug line-clamp-2">
                  {s.title}
                </span>
                <span className="block text-[9px] text-slate-500">
                  {s.source}
                  {s.publishedAt ? ` · ${ago(s.publishedAt)}` : ""}
                </span>
              </span>
            </a>
          );
        })}
      </div>

      {!loading && stories.length > 0 && (
        <p className="text-[8.5px] text-slate-600 leading-snug">
          Gathered by Sportykit from public news indexes. Every headline links back to the outlet.
        </p>
      )}
    </div>
  );
}

function Fact({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl bg-[var(--sf-shell)] border border-white/10 px-2.5 py-1.5">
      <p className="flex items-center gap-1 text-[8.5px] font-bold uppercase tracking-wide text-slate-500">
        <Icon className="w-2.5 h-2.5" /> {label}
      </p>
      <p className="text-[11px] font-semibold text-white truncate">{value}</p>
    </div>
  );
}
