"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
} from "lucide-react";

/**
 * Explore — the discovery half of Scraypr.
 *
 * Two panes, both fed by real sources:
 *   • News   → /api/news      (public RSS from BBC / Sky / ESPN / Guardian / BBC Africa)
 *   • Clubs  → /api/clubs     (1,934 clubs, 126 countries, crests from Wikidata)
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
  { id: "news", label: "Top stories", icon: Newspaper },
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
      className="shrink-0 rounded-full bg-[#141C3E] border border-white/10 flex items-center justify-center"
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

  const countryList = useMemo(() => {
    const pinned = HOME_COUNTRIES.filter((c) => countries.includes(c));
    return [...pinned, ...countries.filter((c) => !pinned.includes(c))];
  }, [countries]);

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      {/* Section switcher — static, never scrolls with the content. */}
      <div className="shrink-0 px-3 pt-2.5 pb-2 bg-[#060A1C]">
        <h1 className="text-lg font-extrabold text-white tracking-tight mb-2 px-0.5">Discover</h1>
        <div className="flex gap-1.5">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            const active = section === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSection(s.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-[10.5px] font-bold cursor-pointer transition-all ${
                  active
                    ? "bg-gradient-to-r from-cyan-500/90 to-blue-600/90 text-white shadow-[0_0_14px_rgba(34,211,238,0.3)]"
                    : "bg-[#111936] text-slate-400 border border-white/10"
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
                      ? "bg-cyan-400 text-[#050816]"
                      : "bg-[#111936] text-slate-300 border border-white/10"
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => void loadNews(feed)}
                className="shrink-0 w-7 h-7 rounded-full bg-[#111936] border border-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
                aria-label="Refresh news"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>

            {loading && (
              <div className="flex items-center gap-2 justify-center py-10 text-cyan-300 text-[11px]">
                <Loader2 className="w-4 h-4 animate-spin" /> Pulling the latest…
              </div>
            )}

            {!loading && newsError && (
              <div className="rounded-2xl bg-[#0B1230] border border-amber-400/25 p-3 text-[11px] text-amber-300">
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
                  className="block rounded-2xl bg-[#0B1230] border border-white/10 overflow-hidden hover:border-cyan-400/40 transition-colors"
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

        {/* ------------------------------- CLUBS ----------------------------- */}
        {(section === "clubs" || section === "countries") && (
          <>
            <div className="flex items-center gap-2 rounded-2xl bg-[#111938] border border-white/10 px-3 py-2">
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
                    country === null ? "bg-cyan-400 text-[#050816]" : "bg-[#111936] text-slate-300 border border-white/10"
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
                        ? "bg-cyan-400 text-[#050816]"
                        : "bg-[#111936] text-slate-300 border border-white/10"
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
                className="w-full flex items-center gap-3 rounded-2xl bg-[#0B1230] border border-white/10 px-3 py-2.5 text-left cursor-pointer hover:border-cyan-400/40"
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
              <div className="rounded-2xl bg-[#0B1230] border border-white/10 p-4 text-center">
                <p className="text-[11.5px] text-slate-400">
                  No club matches “{query}”. Try the club&apos;s full name or its country.
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Club sheet */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#0B1230] border border-cyan-400/25 p-4 space-y-3 max-h-[85vh] overflow-y-auto"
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
                className="flex items-center justify-between gap-2 rounded-xl bg-[#141C3E] border border-white/10 px-3 py-2 text-[10.5px] font-semibold text-cyan-200"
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
 * Club research — Scraypr's own desk.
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
    setLoading(true);
    setError(null);
    (async () => {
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
    <div className="rounded-2xl bg-[#060B22] border border-white/10 px-3 py-2.5 space-y-2">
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
                  ? "bg-cyan-400 text-[#050816]"
                  : "bg-[#111936] text-slate-300 border border-white/10"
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
              className="flex items-start gap-2 rounded-xl bg-[#0B1230] border border-white/5 px-2 py-1.5 hover:border-cyan-400/40"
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
          Gathered by Scraypr from public news indexes. Every headline links back to the outlet.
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
    <div className="rounded-xl bg-[#060B22] border border-white/10 px-2.5 py-1.5">
      <p className="flex items-center gap-1 text-[8.5px] font-bold uppercase tracking-wide text-slate-500">
        <Icon className="w-2.5 h-2.5" /> {label}
      </p>
      <p className="text-[11px] font-semibold text-white truncate">{value}</p>
    </div>
  );
}
