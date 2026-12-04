"use client";

import React, { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  Crown,
  Home,
  Calendar,
  MessageSquare,
  User as UserIcon,
  ArrowUpRight,
  CheckCircle2,
  Ticket,
  Compass,
  Coins,
  Bot,
  Target,
} from "lucide-react";
import { ScrayprLogo } from "./ScrayprGraphics";
import { INITIAL_CHAT_CONVERSATIONS, INITIAL_CHAT_MESSAGES } from "@/lib/chat-seed";
import { FixturesProvider, useFixtures } from "@/lib/use-fixtures";
import type { Fixture } from "@/lib/football/types";
import { kickoffTime } from "@/lib/football/client";
import { bookableLeg, topOutcome } from "@/lib/football/slip";
import { pushNotices, useNotices, markAllNoticesRead, clearNotices } from "@/lib/use-notifications";
import { rememberMatches } from "@/lib/saved-snapshots";
import { PICK_STAKE_POINTS } from "@/lib/predictions";
import { track, useTracking } from "@/lib/use-tracking";
import {
  ScreenId,
  SplashScreen,
  SignUpScreen,
  LoginScreen,
} from "./AuthScreens";
import { MatchAnalysisView } from "./MatchAnalysisView";
import { ChatView, ChatConversation, ChatMessage } from "./ChatView";
import { DirectChatView } from "./DirectChatView";
import { ExploreView } from "./ExploreView";
import { AIChatView } from "./AIChatView";
import { downloadApp, armInstallPrompt } from "@/lib/download-app";
import {
  AccountView,
  SettingsView,
  UserProfile,
  UserPredictionItem,
} from "./AccountAndSettingsViews";
import { AIPicksView } from "./AIPicksView";
import { FixturesScreen, type DayTab, type FixtureMode } from "./FixturesScreen";
import { PremiumView } from "./PremiumView";
import { usePoints, formatPoints } from "@/lib/use-points";
import { AdminView } from "./AdminView";
import { BookingSlipView } from "./BookingSlipView";
import { useBookingSlip } from "@/lib/use-booking-slip";

function ScrayprAppInner() {
  // Default to "home" so the user lands directly on the rich Home Dashboard, with 1-click access to Splash/SignUp/Login & all 11 screens
  /**
   * Auth gate. `authState` starts as "checking" so we never flash the welcome /
   * sign-up screens at a user who is already signed in — that flash was the
   * "why am I seeing sign up again" bug.
   */
  const [authState, setAuthState] = useState<"checking" | "signed_in" | "signed_out">(
    "checking"
  );
  const [authError, setAuthError] = useState<string | null>(null);
  /** Operator flag — unlocks the stream-server console on Account. */
  const [isAdmin, setIsAdmin] = useState(false);
  /** Today's AI allowance (30/day), shown in the chat header. */
  const [aiQuota, setAiQuota] = useState<{
    used: number;
    limit: number;
    remaining: number;
  } | null>(null);

  // Explore is the first tab now, so it is also where a session opens.
  const [activeScreen, setActiveScreen] = useState<ScreenId>("explore");

  // Booking Slip state lives at the app level so the badge, the slip screen and
  // a match's "Add to slip" action all share one source of truth.
  const bookingSlip = useBookingSlip();
  const { byId, fixtures: liveFixtures, subscribe: subscribeFixtures, activate: activateFixtures } = useFixtures();
  /** What the desktop side panel talks about: a live top-league match, else the next one. */
  const featuredMatch = useMemo(() => {
    const top = liveFixtures.filter((f) => f.league.priority < 100);
    const live = top.find((f) => f.status === "live" || f.status === "halftime");
    if (live) return live;
    // "scheduled" means it has not kicked off, so the earliest one is the next match.
    return top.filter((f) => f.status === "scheduled").sort((a, b) => a.kickoff.localeCompare(b.kickoff))[0] ?? null;
  }, [liveFixtures]);
  const { items: notices, unread: unreadNotices } = useNotices();
  // The match open on the details screen (kept whole, so it still opens after it leaves the board).
  const [selectedFixture, setSelectedFixture] = useState<Fixture | null>(null);
  const [analysisInitialTab, setAnalysisInitialTab] = useState<
    "analysis" | "stats" | "odds"
  >("analysis");

  // Fixtures filters
  const [fixtureDay, setFixtureDay] = useState<DayTab>("today");
  const [fixtureLeagueFilter, setFixtureLeagueFilter] = useState<string>("top");
  const [fixtureSearch, setFixtureSearch] = useState("");
  const [fixtureMode, setFixtureMode] = useState<FixtureMode>("matches");

  // Backend-persisted state
  const [user, setUser] = useState<UserProfile>({
    fullName: "Scraypr User",
    username: "ScrayprUser",
    email: "user@scraypr.app",
    membershipTier: "Free Member",
    walletPoints: 2450,
    pushNotifications: true,
    soundAlerts: true,
    darkMode: true,
    language: "English",
  });

  /** Permanent public code, issued server-side on first sign-in. */
  const userProfileCode = user.userCode ?? null;

  const [predictions, setPredictions] = useState<UserPredictionItem[]>([]);
  const [savedMatchIds, setSavedMatchIds] = useState<string[]>([]);
  const [conversations, setConversations] = useState<ChatConversation[]>(
    INITIAL_CHAT_CONVERSATIONS
  );
  const [messages, setMessages] = useState<ChatMessage[]>(
    INITIAL_CHAT_MESSAGES
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showIosInstall, setShowIosInstall] = useState(false);
  // Which face of the Chat tab is showing: the Scraypr AI agent (default) or the
  // existing community chat rooms. Both live under the same bottom-nav tab — no
  // screen was removed.
  const [chatMode, setChatMode] = useState<"ai" | "community">("ai");
  // The Slip tab hosts both the booking slip and the AI codes — AI Picks is no
  // longer a separate destination in the tab bar.
  const [slipMode, setSlipMode] = useState<"slip" | "ai">("slip");
  // Bumped on every bottom-tab press. Used as a remount key so tapping the tab
  // you are already on takes you back to that tab's root instead of leaving you
  // stranded in a sub-view (wallet, settings, a code detail…).
  const [navNonce, setNavNonce] = useState(0);

  async function handleDownloadApp() {
    const outcome = await downloadApp();
    showToast(outcome.message);
    if (outcome.kind === "ios") setShowIosInstall(true);
    // Android gets the real APK, served by the /download redirect.
    if (outcome.kind === "apk" && outcome.url) window.location.href = outcome.url;
  }

  // ── Points ────────────────────────────────────────────────────────────────
  // One server-backed balance for the whole app. `award()` names an action; the
  // server decides the amount and enforces the daily cap.
  // Current plan — decides which AI tiers and limits the app shows.
  const [plan, setPlan] = useState<string>("starter");
  const isPremium = plan === "premium" || plan === "elite";
  /** What the profile badge says — taken from the real plan, never hard-coded. */
  const planLabel =
    plan === "elite" ? "Elite Member" : plan === "premium" ? "Premium Member" : "Free Member";

  useEffect(() => {
    if (authState !== "signed_in") return;
    fetch("/api/premium", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.status === "ok") setPlan(d.plan ?? "starter");
      })
      .catch(() => {});
  }, [authState, activeScreen]);

  const {
    points: pointState,
    award: awardPoints,
    refresh: refreshPointsNow,
    toasts: pointToasts,
  } = usePoints({ userId: authState === "signed_in" ? user?.id ?? null : null });

  // Any screen can ask for a fresh balance (the Account "Refresh" control does).
  useEffect(() => {
    const handler = () => void refreshPointsNow();
    window.addEventListener("scraypr:points-refresh", handler);
    return () => window.removeEventListener("scraypr:points-refresh", handler);
  }, [refreshPointsNow]);

  /** The one number every screen shows. Falls back to the profile balance so a
   *  slow /api/points call can never render a 0 for a signed-in player. */
  const livePoints = pointState?.points ?? user?.walletPoints ?? 0;

  // Opening the app on a new day pays the daily opener.
  const dailyAwarded = useRef(false);
  useEffect(() => {
    if (authState !== "signed_in" || dailyAwarded.current) return;
    dailyAwarded.current = true;
    void awardPoints("daily_open", "Daily open");
  }, [authState, awardPoints]);

  function showToast(msg: string) {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }

  // ── Visits, presence and activity (disclosed in /privacy) ────────────────
  // One heartbeat a minute while the app is open; that is what "online now" reads.
  useTracking(authState !== "checking");

  // ── Live fixtures ─────────────────────────────────────────────────────────
  // Start the shared polling loop once the user is in.
  useEffect(() => {
    if (authState === "signed_in") activateFixtures();
  }, [authState, activateFixtures]);

  // Followed = saved, on the slip, or predicted. Alerts are only for those, so a
  // Saturday of 60 live matches never turns into 60 toasts.
  const followedIds = useMemo(() => {
    const ids = new Set<string>();
    const add = (id: string) => {
      ids.add(id);
      const f = byId(id);
      if (f) ids.add(f.id);
    };
    savedMatchIds.forEach(add);
    bookingSlip.legs.forEach((l) => add(l.matchId));
    predictions.forEach((p) => add(p.matchId));
    return ids;
  }, [savedMatchIds, bookingSlip.legs, predictions, byId]);

  const onFixtureNotices = useEffectEvent((incoming: Parameters<Parameters<typeof subscribeFixtures>[0]>[0]) => {
    const mine = incoming.filter((n) => followedIds.has(n.fixtureId));
    if (!mine.length) return;
    pushNotices(mine);
    showToast(mine.slice(0, 2).map((n) => `${n.title}: ${n.body}`).join("  ·  "));
    // Outside the app window, use the browser's own notification when the user allowed it.
    if (
      user.pushNotifications &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted" &&
      document.visibilityState === "hidden"
    ) {
      for (const n of mine.slice(0, 3)) {
        new Notification(`${n.title} · ${n.leagueName}`, { body: n.body, tag: n.id });
      }
    }
  });
  useEffect(() => subscribeFixtures((incoming) => onFixtureNotices(incoming)), [subscribeFixtures]);

  // Keep the last-seen copy of every saved match on this device, so a saved match
  // still opens after it leaves the board.
  useEffect(() => {
    if (!savedMatchIds.length) return;
    const saved = new Set(savedMatchIds);
    rememberMatches(liveFixtures.filter((f) => saved.has(f.id) || (!!f.sportyId && saved.has(f.sportyId))));
  }, [liveFixtures, savedMatchIds]);

  // A screen change must start at the top — without this the Fixtures heading
  // stayed hidden under the previous screen's scroll offset.
  useEffect(() => {
    const scroller = document.querySelector("[data-scraypr-scroll]");
    if (scroller) scroller.scrollTop = 0;
  }, [activeScreen]);

  // Capture the browser's install prompt as early as possible so the "Download"
  // button can use it later instead of showing dead instructions.
  useEffect(() => {
    armInstallPrompt();
  }, []);

  useEffect(() => {
    async function bootstrap() {
      try {
        // A bootstrap request that never lands must not leave the app on
        // "Restoring your session…" forever — the welcome screen is the safe
        // fallback.
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 12000);
        const res = await fetch("/api/scraypr", {
          cache: "no-store",
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        const data = await res.json();

        if (data.status !== "ok") {
          setAuthState("signed_out");
          return;
        }

        if (data.authenticated && data.user) {
          setUser(data.user);
          setIsAdmin(Boolean(data.isAdmin));
          if (data.aiQuota) setAiQuota(data.aiQuota);
          if (data.predictions) setPredictions(data.predictions);
          if (data.savedMatchIds) setSavedMatchIds(data.savedMatchIds);
          if (data.conversations?.length) setConversations(data.conversations);
          if (data.messages?.length) setMessages(data.messages);
          setAuthState("signed_in");
          setActiveScreen("aipicks");
        } else {
          // No valid session -> welcome screen, not a sign-up wall.
          setAuthState("signed_out");
          setActiveScreen("splash");
        }
      } catch (err) {
        console.error("Failed to fetch initial Scraypr state:", err);
        setAuthState("signed_out");
        setActiveScreen("splash");
      }
    }
    bootstrap();
  }, []);

  /** Shared post-auth handling for sign-up and login. */
  async function enterApp(u: Partial<UserProfile>) {
    setUser((prev) => ({ ...prev, ...u }));
    setAuthState("signed_in");
    setAuthError(null);
    setActiveScreen("aipicks");
    track("session_start");
    try {
      const res = await fetch("/api/scraypr", { cache: "no-store" });
      const data = await res.json();
      if (data.status === "ok" && data.authenticated) {
        if (data.user) setUser(data.user);
        setIsAdmin(Boolean(data.isAdmin));
        if (data.aiQuota) setAiQuota(data.aiQuota);
        if (data.predictions) setPredictions(data.predictions);
        if (data.savedMatchIds) setSavedMatchIds(data.savedMatchIds);
      }
    } catch {
      // Non-fatal: the account is already established.
    }
  }

  async function handleLogout() {
    try {
      await fetch("/api/scraypr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
    } catch {
      // Clear locally regardless.
    }
    setAuthState("signed_out");
    setPredictions([]);
    setSavedMatchIds([]);
    setActiveScreen("splash");
    showToast("Signed out of Scraypr");
  }

  async function handleToggleSaveMatch(matchId: string) {
    void awardPoints("match_saved", "Match saved");
    const exists = savedMatchIds.includes(matchId);
    setSavedMatchIds((prev) =>
      exists ? prev.filter((id) => id !== matchId) : [...prev, matchId]
    );
    showToast(
      exists ? "Removed from Saved Matches" : "Match bookmarked to My Account!"
    );

    try {
      await fetch("/api/scraypr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_save_match", matchId }),
      });
    } catch {
      // fallback already handled optimistically
    }
  }

  async function handleSubmitPrediction(payload: {
    matchId: string;
    matchTitle: string;
    leagueName: string;
    kickoff: string;
    pickedOutcome: string;
    pickedLabel: string;
    predictedScore: string;
    confidence: number;
  }) {
    try {
      const res = await fetch("/api/scraypr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_prediction",
          ...payload,
          stakePoints: PICK_STAKE_POINTS,
        }),
      });
      const data = await res.json();
      if (data.status === "ok" && data.prediction) {
        setPredictions((prev) => [data.prediction, ...prev]);
        if (data.user) setUser(data.user);
        track("pick_locked", payload.pickedOutcome);
        showToast(
          data.user
            ? `Prediction locked in — ${data.user.walletPoints.toLocaleString()} pts left`
            : `Prediction locked in: ${payload.pickedLabel}`
        );
      }
    } catch {
      // Optimistic fallback
    }
  }

  async function handleDeletePrediction(id: number) {
    setPredictions((prev) => prev.filter((p) => p.id !== id));
    showToast("Prediction removed");
    try {
      await fetch("/api/scraypr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_prediction", id }),
      });
    } catch {
      // Ignore
    }
  }

  async function handleSendMessage(payload: {
    conversationId: string;
    content: string;
    imageUrl?: string | null;
  }) {
    void awardPoints("chat_message", "Community chat");
    try {
      const res = await fetch("/api/scraypr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_message",
          ...payload,
          senderName: user.username || "ScrayprUser",
        }),
      });
      const data = await res.json();
      if (data.status === "ok" && data.message) {
        setMessages((prev) => [...prev, data.message]);
        setConversations((prev) =>
          prev.map((c) =>
            c.id === payload.conversationId ? { ...c, unreadCount: 0 } : c
          )
        );
      }
    } catch {
      // Optimistic fallback
      const nowLabel = new Date().toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      });
      setMessages((prev) => [
        ...prev,
        {
          conversationId: payload.conversationId,
          senderName: user.username,
          senderType: "user",
          content: payload.content || "Shared a matchday photo 🏟️",
          imageUrl: payload.imageUrl || null,
          timestampLabel: nowLabel,
        },
      ]);
    }
  }

  async function handleUpdateUser(patch: Partial<UserProfile>) {
    setUser((prev) => ({ ...prev, ...patch }));
    if (patch.pushNotifications === true) {
      // Real alerts: goals / kick-offs / full-time for matches you follow, while Scraypr is open.
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        void Notification.requestPermission();
      }
      showToast("Alerts on. Goals for saved matches show while Scraypr is open — join our Telegram channel for updates any time.");
    }
    try {
      const res = await fetch("/api/scraypr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_settings", ...patch }),
      });
      const data = await res.json();
      if (data.status === "ok" && data.user) {
        setUser(data.user);
      }
    } catch {
      // Optimistic update kept
    }
  }

  function openMatchAnalysis(
    match: Fixture,
    tab: "analysis" | "stats" | "odds" = "analysis"
  ) {
    setSelectedFixture(match);
    track("match_viewed", `${match.home.short} v ${match.away.short}`);
    setAnalysisInitialTab(tab);
    setActiveScreen("analysis");
    void awardPoints("ai_analysis", "AI analysis read");
  }

  const signedInIdentity =
    authState === "signed_in"
      ? user?.username || user?.fullName || user?.email || null
      : null;

  // The direct-chat screen owns the full frame: its composer sits where the tabs
  // would be, so the tabs are hidden there on purpose.
  const showBottomNav =
    authState === "signed_in" &&
    !["splash", "signup", "login", "messages"].includes(activeScreen);

  const totalUnreadChat = conversations.reduce(
    (sum, c) => sum + (c.unreadCount || 0),
    0
  );

  return (
    <div className="h-[100dvh] w-full bg-[#03071A] text-slate-100 flex flex-col overflow-hidden">
      {/* Top Quick Screen Switcher Bar for easy inspection across all 11 screens */}
      <header className="shrink-0 z-40 w-full bg-[#040A1E]/95 backdrop-blur-md border-b border-[#1B2547] px-3 py-2">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2.5">
          {/* Logo returns to the AI Picks home feed. */}
          <button
            type="button"
            onClick={() => setActiveScreen("aipicks")}
            aria-label="Scraypr home"
            className="flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <ScrayprLogo size={30} />
          </button>

          <div className="flex items-center gap-1.5 ml-auto min-w-0">
            {authState === "signed_in" && (
              <button
                type="button"
                onClick={() => setActiveScreen("account")}
                aria-label={`${livePoints.toLocaleString()} points — open account`}
                className="flex items-center gap-1 h-10 pl-2.5 pr-2.5 rounded-full bg-[#12213F] border border-amber-300/40 text-[12.5px] font-bold text-amber-200 cursor-pointer hover:border-amber-300/70 shrink-0"
              >
                <Coins className="w-3.5 h-3.5 text-amber-300" />
                {formatPoints(livePoints)}
              </button>
            )}

            {/* Premium entry — the same chip the mockup has in this slot. */}
            {authState === "signed_in" && (
              <button
                type="button"
                onClick={() => setActiveScreen("premium")}
                className={`flex items-center gap-1 h-10 pl-2 pr-2.5 rounded-full border text-[12.5px] font-semibold cursor-pointer shrink-0 ${
                  isPremium
                    ? "bg-emerald-500/15 border-emerald-400/45 text-emerald-200"
                    : "bg-[#0C1633] border-[#22305A] text-slate-200 hover:text-white"
                }`}
              >
                <Crown className="w-3.5 h-3.5" />
                <span className="hidden min-[360px]:inline">{isPremium ? "Premium" : "Upgrade"}</span>
                <span className="sr-only min-[360px]:hidden">{isPremium ? "Premium" : "Upgrade"}</span>
              </button>
            )}

            {signedInIdentity && (
              <button
                type="button"
                onClick={() => setActiveScreen("account")}
                className="shrink-0 min-w-0 flex items-center gap-1.5 h-10 pl-1.5 pr-2.5 rounded-full bg-[#0C1633] border border-[#22305A] cursor-pointer"
              >
                <span className="w-[26px] h-[26px] rounded-full bg-[linear-gradient(135deg,#22D3EE,#3B82F6)] flex items-center justify-center text-[11px] font-extrabold text-[#04101F] shrink-0">
                  {signedInIdentity.charAt(0).toUpperCase()}
                </span>
                <span className="text-[12.5px] font-semibold text-slate-200 max-w-[64px] min-[360px]:max-w-[88px] truncate">
                  {signedInIdentity}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container: Mobile-First Interactive Phone Viewport + Desktop Brand Showcase */}
      <main className="flex-1 min-h-0 max-w-7xl w-full mx-auto px-0 sm:px-4 py-0 sm:py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch overflow-y-auto lg:overflow-hidden">
        {/* LEFT COLUMN (Desktop Only): Scraypr Brand Poster matching left side of reference screenshot */}
        <aside className="hidden lg:flex lg:col-span-4 flex-col justify-between rounded-3xl p-7 bg-gradient-to-b from-[#070C24] via-[#0B1338] to-[#080C22] border border-blue-400/25 shadow-[0_24px_60px_rgba(2,6,23,0.8)] relative overflow-hidden min-h-[760px]">
          <div className="pointer-events-none absolute -top-20 -left-20 w-72 h-72 rounded-full bg-cyan-500/15 blur-3xl" />
          <div className="pointer-events-none absolute bottom-10 -right-20 w-80 h-80 rounded-full bg-purple-600/20 blur-3xl" />

          <div className="relative z-10 flex flex-col items-center text-center pt-4">
            <ScrayprLogo size={92} />
            <h2 className="mt-4 text-5xl font-extrabold text-white tracking-tight">
              Scraypr
            </h2>
            <p className="mt-2 text-base font-semibold text-slate-200 tracking-wide">
              Predict • Win • Enjoy
            </p>
            <p className="mt-6 text-xl font-bold text-white leading-snug max-w-[240px]">
              Your Ultimate{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-blue-400 to-purple-400">
                Sports Prediction
              </span>{" "}
              Companion
            </p>
          </div>

          {/* Stadium & Ball Image Showcase */}
          <div className="relative z-10 my-6 rounded-2xl overflow-hidden border border-cyan-400/30 shadow-[0_12px_32px_rgba(59,130,246,0.3)]">
            <img
              src="/media/scraypr/stadium-hero.jpg"
              alt="Scraypr Stadium Floodlights and Football"
              className="w-full h-56 object-cover"
            />
            <div className="p-3 bg-[#090E26]/95 border-t border-white/10 flex items-center justify-between text-xs">
              <span className="min-w-0 truncate font-bold text-cyan-300">
                {featuredMatch
                  ? `${featuredMatch.status === "scheduled" ? "Next" : "Live"}: ${featuredMatch.home.short} v ${featuredMatch.away.short}`
                  : "Live fixtures, updated by the minute"}
              </span>
              {featuredMatch && (
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 font-bold tabular-nums">
                  {featuredMatch.status !== "scheduled"
                    ? `${featuredMatch.home.score ?? 0}-${featuredMatch.away.score ?? 0} · ${featuredMatch.clock}`
                    : featuredMatch.forecast
                    ? (() => {
                        const fc = featuredMatch.forecast;
                        return fc.home >= fc.draw && fc.home >= fc.away
                          ? `${fc.home}% ${featuredMatch.home.abbr}`
                          : fc.away >= fc.draw
                          ? `${fc.away}% ${featuredMatch.away.abbr}`
                          : `${fc.draw}% draw`;
                      })()
                    : kickoffTime(featuredMatch.kickoff)}
                </span>
              )}
            </div>
          </div>

          {/* Account/context card. The old dev "Splash / Sign Up / Log In"
              launchers lived here and could dump a signed-in user back onto the
              sign-up screen — exactly the loop the user reported. Gone. */}
          <div className="relative z-10 space-y-2.5">
            {authState === "signed_in" ? (
              <div className="p-3 rounded-2xl bg-[#0F1734]/90 border border-cyan-400/25 flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-400 to-purple-500 flex items-center justify-center text-xs font-extrabold text-white shrink-0">
                  {(user.username || user.fullName || "S").charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-white truncate">
                    {user.fullName || user.username}
                  </div>
                  <div className="text-[10px] text-emerald-300 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Signed in
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#1A1030] border border-rose-400/30 text-[10px] font-bold text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                >
                  Log out
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveScreen("signup")}
                  className="py-2.5 px-3 rounded-xl text-xs font-bold text-white scraypr-btn-gradient cursor-pointer"
                >
                  Create account
                </button>
                <button
                  type="button"
                  onClick={() => setActiveScreen("login")}
                  className="py-2.5 px-3 rounded-xl bg-[#121A3A] hover:bg-[#19244E] border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  Sign in
                </button>
              </div>
            )}
            <p className="text-[11px] text-center text-slate-400">
              {authState === "signed_in"
                ? "Predictions and slips are saved to your account"
                : "Sign in to save predictions and booking slips"}
            </p>
          </div>
        </aside>

        {/* CENTER COLUMN: Primary Mobile-First Scraypr Application Frame */}
        <section className="lg:col-span-5 w-full max-w-[440px] mx-auto relative h-full min-h-0 max-h-[100dvh] sm:max-h-[790px] sm:h-[790px] sm:rounded-[38px] bg-[#050A1C] sm:border-[3px] sm:border-[#1B2547] sm:shadow-[0_24px_80px_rgba(14,165,233,0.22)] overflow-hidden flex flex-col">
          {/* iOS "Add to Home Screen" guidance — iOS has no install prompt, so we
              show the documented gesture instead of pretending to download. */}
          {showIosInstall && (
            <div className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center p-3">
              <div className="w-full max-w-sm rounded-3xl bg-[#0B1230] border border-cyan-400/30 p-4 space-y-2">
                <h3 className="text-sm font-extrabold text-white">Install Scraypr on iPhone</h3>
                <ol className="text-[11px] text-slate-300 space-y-1 list-decimal list-inside">
                  <li>Tap the Share button in Safari (the square with an arrow).</li>
                  <li>Scroll down and tap &quot;Add to Home Screen&quot;.</li>
                  <li>Tap &quot;Add&quot; — Scraypr opens full-screen from your home screen.</li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIosInstall(false)}
                  className="w-full py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[11px] font-bold cursor-pointer"
                >
                  Got it
                </button>
              </div>
            </div>
          )}

          {/* Points earned — the reward lands on whichever screen paid it. */}
          {pointToasts.length > 0 && (
            <div className="pointer-events-none fixed sm:absolute top-16 right-3 z-50 flex flex-col gap-1.5">
              {pointToasts.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#12213F]/95 border border-amber-300/50 shadow-[0_6px_18px_rgba(0,0,0,0.5)] text-[12px] font-bold text-amber-200"
                >
                  <Coins className="w-3.5 h-3.5 text-amber-300" />
                  +{t.points} pts
                  <span className="font-medium text-amber-200/70">{t.label}</span>
                </div>
              ))}
            </div>
          )}

          {/* Toast Feedback Banner */}
          {toastMessage && (
            <div className="fixed sm:absolute top-14 left-4 right-4 z-50 px-4 py-2.5 rounded-2xl bg-[#0F1838]/95 border border-cyan-400/50 shadow-[0_8px_24px_rgba(34,211,238,0.3)] flex items-center gap-2 text-xs font-semibold text-cyan-200">
              <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>{toastMessage}</span>
            </div>
          )}

          {/* ONE scroll region. The header/nav are flex siblings outside it, so the
              footer can never drift below the fold or be clipped by overflow. */}
          <div data-scraypr-scroll className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* GATE: while the session is being checked, show a quiet loader rather
              than flashing the welcome screen at an already signed-in user. */}
          {authState === "checking" && (
            <div className="flex flex-col items-center justify-center min-h-[600px] gap-4 px-6">
              <ScrayprLogo size={64} />
              <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                Restoring your session…
              </div>
            </div>
          )}

          {/* SCREEN A: SPLASH — only for visitors without a session */}
          {authState === "signed_out" && activeScreen === "splash" && (
            <SplashScreen onNavigate={(s) => setActiveScreen(s)} />
          )}

          {/* SCREEN B: SIGN UP — hidden entirely once signed in */}
          {authState === "signed_out" && activeScreen === "signup" && (
            <SignUpScreen
              onNavigate={(s) => setActiveScreen(s)}
              onAuthSuccess={(u) => {
                showToast(`Welcome to Scraypr, ${u.username}!`);
                void enterApp(u);
              }}
            />
          )}

          {/* SCREEN C: LOGIN — hidden entirely once signed in */}
          {authState === "signed_out" && activeScreen === "login" && (
            <LoginScreen
              onNavigate={(s) => setActiveScreen(s)}
              onAuthSuccess={(u) => {
                showToast(`Welcome back, ${u.username}!`);
                void enterApp(u);
              }}
            />
          )}

          {/* SCREEN D: HOME DASHBOARD */}
          {authState === "signed_in" && activeScreen === "aipicks" && (
            <AIPicksView showToast={showToast} onNavigate={setActiveScreen} />
          )}

          {/* SCREEN E: MATCH DETAILS — live */}
          {authState === "signed_in" && activeScreen === "analysis" && selectedFixture && (
            <MatchAnalysisView
              key={selectedFixture.id}
              fixture={selectedFixture}
              initialTab={analysisInitialTab}
              isSaved={savedMatchIds.includes(selectedFixture.id) || (!!selectedFixture.sportyId && savedMatchIds.includes(selectedFixture.sportyId))}
              onToggleSave={handleToggleSaveMatch}
              onSubmitPrediction={handleSubmitPrediction}
              onBackHome={() => setActiveScreen("fixtures")}
              slipMarket={bookingSlip.marketForMatch(selectedFixture.sportyId ?? selectedFixture.id)}
              onToggleSlipMarket={(market) => {
                const leg = bookableLeg(byId(selectedFixture.id) ?? selectedFixture, market);
                if (!leg) {
                  showToast("That price isn't available right now.");
                  return;
                }
                bookingSlip.selectLiveMarket(leg, market);
              }}
              slipLegCount={bookingSlip.legs.length}
              onOpenSlip={() => setActiveScreen("booking")}
              showToast={showToast}
            />
          )}

          {/* SCREEN F: FIXTURES — live */}
          {authState === "signed_in" && activeScreen === "fixtures" && (
            <FixturesScreen
              day={fixtureDay}
              onDayChange={setFixtureDay}
              search={fixtureSearch}
              onSearchChange={setFixtureSearch}
              leagueFilter={fixtureLeagueFilter}
              onLeagueFilterChange={setFixtureLeagueFilter}
              mode={fixtureMode}
              onModeChange={setFixtureMode}
              onOpenMatch={(f) => openMatchAnalysis(f, "analysis")}
              savedIds={savedMatchIds}
              slipMatchIds={bookingSlip.legs.map((l) => l.matchId)}
              onSaveMatch={(f) => void handleToggleSaveMatch(f.id)}
              onAddToSlip={(f) => {
                // The market's most-likely 1X2 outcome goes on the slip, at the bookmaker's real price.
                const existing = bookingSlip.marketForMatch(f.sportyId ?? f.id);
                const market = existing ?? topOutcome(f);
                const leg = market ? bookableLeg(f, market) : null;
                if (!leg || !market) {
                  showToast("This match has no bookable price right now.");
                  return;
                }
                bookingSlip.selectLiveMarket(leg, market);
                showToast(
                  existing
                    ? `Removed ${f.home.short} v ${f.away.short} from your slip`
                    : `${leg.marketLabel} @ ${leg.odds.toFixed(2)} added to your slip`
                );
              }}
            />
          )}

          {/* ADMIN: operator's own stream servers */}
          {authState === "signed_in" && activeScreen === "admin" && (
            <AdminView onBack={() => setActiveScreen("account")} />
          )}

          {/* SCREEN M: EXPLORE — news reader + world club directory */}
          {authState === "signed_in" && activeScreen === "explore" && (
            <div className="h-full min-h-0">
              <ExploreView />
            </div>
          )}

          {/* SCREEN N: DIRECT CHAT — opened from the community list; the bottom
              tabs step aside so the composer owns the bottom edge. */}
          {authState === "signed_in" && activeScreen === "messages" && (
            <div className="h-full min-h-0">
              <DirectChatView
                myCode={userProfileCode}
                myName={user.username || user.fullName || "Scraypr User"}
                myAvatar={user.avatarUrl ?? null}
                onBack={() => setActiveScreen("chat")}
                onHome={() => setActiveScreen("aipicks")}
              />
            </div>
          )}

          {/* SCREEN I: CHAT — the Scraypr AI agent is the default face; the
              community rooms are one tap away and are fully preserved. */}
          {authState === "signed_in" && activeScreen === "chat" && (
            <div className="flex flex-col h-full min-h-0">
              <div className="shrink-0 flex gap-1.5 px-3 pt-2.5 pb-2 bg-[#060A1C]">
                {(
                  [
                    { id: "ai" as const, label: "Scraypr AI", icon: Bot },
                    { id: "community" as const, label: "Community", icon: MessageSquare },
                  ]
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = chatMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setChatMode(tab.id)}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition-all ${
                        active
                          ? "bg-gradient-to-r from-cyan-500/90 to-blue-600/90 text-white shadow-[0_0_14px_rgba(34,211,238,0.35)]"
                          : "bg-[#111936] text-slate-400 border border-white/10 hover:text-white"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tab.label}
                      {tab.id === "community" && totalUnreadChat > 0 && (
                        <span className="ml-0.5 px-1.5 rounded-full bg-cyan-400 text-[#050816] text-[9px] font-extrabold">
                          {totalUnreadChat}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex-1 min-h-0">
                {chatMode === "ai" ? (
                  <AIChatView
                    onBack={() => setChatMode("community")}
                    initialQuota={aiQuota}
                  />
                ) : (
                  <div className="h-full min-h-0 flex flex-col">
                    <ChatView
                      conversations={conversations}
                      messages={messages}
                      currentUsername={user.username || "ScrayprUser"}
                      onSendMessage={handleSendMessage}
                      myCode={userProfileCode}
                      onOpenDirect={() => setActiveScreen("messages")}
                      onHome={() => setActiveScreen("aipicks")}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SCREEN L: SLIP — the booking slip and the AI codes live together. */}
          {authState === "signed_in" && activeScreen === "booking" && (
            <div className="flex flex-col h-full min-h-0">
              <div className="shrink-0 flex gap-1.5 px-3 pt-2.5 pb-2">
                {(
                  [
                    { id: "slip" as const, label: "My Slip", icon: Ticket },
                    { id: "ai" as const, label: "AI Picks", icon: Target },
                  ]
                ).map((tab) => {
                  const Icon = tab.icon;
                  const on = slipMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSlipMode(tab.id)}
                      aria-pressed={on}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-[12px] font-bold cursor-pointer transition-all border ${
                        on
                          ? "bg-[linear-gradient(135deg,#0EA5E9_0%,#2563EB_55%,#3B2FD1_100%)] border-[#7DD3FC]/60 text-white shadow-[0_4px_16px_rgba(37,99,235,0.45)]"
                          : "bg-[#0C1633] border-[#22305A] text-slate-300"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tab.label}
                      {tab.id === "slip" && bookingSlip.legs.length > 0 && (
                        <span className="ml-0.5 px-1.5 rounded-full bg-[#EF4444] text-white text-[9px] font-extrabold">
                          {bookingSlip.legs.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto">
                {slipMode === "ai" ? (
                  <AIPicksView showToast={showToast} onNavigate={setActiveScreen} onPremium={() => setActiveScreen("premium")} />
                ) : (
            <BookingSlipView
              slip={bookingSlip}
              onOpenFixtures={() => setActiveScreen("fixtures")}
              onOpenMatch={(m) => openMatchAnalysis(m, "odds")}
              showToast={showToast}
                />
                )}
              </div>
            </div>
          )}

          {/* SCREEN J: ACCOUNT / PROFILE */}
          {authState === "signed_in" && activeScreen === "account" && (
            <AccountView
              key={`account-${navNonce}`}
              user={{ ...user, membershipTier: planLabel }}
              predictions={predictions}
              savedMatchIds={savedMatchIds}
              onToggleSavedMatch={(id) => void handleToggleSaveMatch(id)}
              notices={notices}
              unreadNotices={unreadNotices}
              onMarkNoticesRead={markAllNoticesRead}
              onClearNotices={clearNotices}
              onDeletePrediction={handleDeletePrediction}
              onOpenMatch={(m) => openMatchAnalysis(m, "analysis")}
              onOpenSettings={() => setActiveScreen("settings")}
              onUpdateUser={handleUpdateUser}
              onLogout={handleLogout}
              onOpenBookingSlip={() => setActiveScreen("booking")}
              onDownloadApp={() => void handleDownloadApp()}
              savedSlipCount={bookingSlip.savedSlips.length}
              isAdmin={isAdmin}
              onOpenAdmin={() => setActiveScreen("admin")}
              points={pointState}
              onOpenExplore={() => setActiveScreen("explore")}
              onOpenPremium={() => setActiveScreen("premium")}
            />
          )}

          {/* PREMIUM: plans, card checkout and points unlock */}
          {authState === "signed_in" && activeScreen === "premium" && (
            <PremiumView
              onBack={() => setActiveScreen("account")}
              onOpenChat={() => {
                setChatMode("ai");
                setActiveScreen("chat");
              }}
              showToast={showToast}
            />
          )}

          {/* SCREEN K: SETTINGS */}
          {authState === "signed_in" && activeScreen === "settings" && (
            <SettingsView
              user={user}
              onUpdateUser={handleUpdateUser}
              onBackToAccount={() => setActiveScreen("account")}
            />
          )}

          </div>
          {/* 5-DESTINATION BOTTOM NAVIGATION: AI PICKS | FIXTURES | SLIP | CHAT | ACCOUNT.
              Static flex child — it stays welded to the bottom of the frame and is
              never pushed off-screen, however long the content above gets. */}
          {showBottomNav && (
            <nav
              aria-label="Primary Bottom Navigation"
              className="shrink-0 w-full z-30 bg-[#090E26]/95 backdrop-blur-xl border-t border-blue-400/20 px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
            >
              <div className="grid grid-cols-5 gap-1 items-center">
                {(
                  [
                    { id: "explore" as ScreenId, label: "Explore", icon: Compass },
                    { id: "fixtures" as ScreenId, label: "Fixtures", icon: Calendar },
                    {
                      id: "booking" as ScreenId,
                      label: "Slip",
                      icon: Ticket,
                      badge: bookingSlip.legs.length || undefined,
                    },
                    {
                      id: "chat" as ScreenId,
                      label: "Chat",
                      icon: MessageSquare,
                      badge: totalUnreadChat || undefined,
                    },
                    { id: "account" as ScreenId, label: "Account", icon: UserIcon },
                  ] as const
                ).map((nav) => {
                  const IconComp = nav.icon;
                  const isActive =
                    activeScreen === nav.id ||
                    (nav.id === "booking" && activeScreen === "aipicks") ||
                    (nav.id === "fixtures" && activeScreen === "analysis") ||
                    (nav.id === "account" &&
                      (activeScreen === "settings" ||
                        activeScreen === "admin" ||
                        activeScreen === "premium"));

                  return (
                    <button
                      key={nav.id}
                      type="button"
                      onClick={() => {
                        if (nav.id === "booking") setSlipMode("slip");
                        setNavNonce((n) => n + 1);
                        setActiveScreen(nav.id);
                      }}
                      aria-current={isActive ? "page" : undefined}
                      aria-label={nav.label}
                      className="relative flex flex-col items-center justify-center pt-1 pb-0.5 rounded-2xl transition-all cursor-pointer group"
                    >
                      <div
                        className={`relative w-[46px] h-[38px] rounded-[14px] flex items-center justify-center transition-all ${
                          isActive
                            ? "bg-[linear-gradient(160deg,#22D3EE_0%,#2563EB_55%,#4C1D95_100%)] text-white shadow-[0_0_18px_rgba(37,99,235,0.7),inset_0_1px_0_rgba(255,255,255,0.35)]"
                            : "text-slate-400 group-hover:text-slate-200"
                        }`}
                      >
                        <IconComp className="w-[19px] h-[19px]" />
                        {"badge" in nav && nav.badge ? (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[11px] font-extrabold flex items-center justify-center shadow-[0_2px_6px_rgba(239,68,68,0.6)]">
                            {nav.badge}
                          </span>
                        ) : null}
                      </div>
                      <span
                        className={`mt-0.5 text-[11.5px] font-semibold tracking-tight ${
                          isActive ? "text-[#38D6F5]" : "text-slate-400"
                        }`}
                      >
                        {nav.label}
                      </span>
                      {isActive && (
                        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-full bg-[#38D6F5] shadow-[0_0_8px_rgba(56,214,245,0.9)]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </nav>
          )}
        </section>

        {/* RIGHT COLUMN (Desktop Companion): My Predictions Slip + Live Predictor Chat Preview */}
        <aside className="hidden lg:flex lg:col-span-3 flex-col gap-5">
          {/* Active Prediction Slip Card */}
          <div className="scraypr-glass-card rounded-3xl p-5 space-y-3.5 border border-cyan-400/25">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                <Target className="w-4 h-4 text-cyan-400" />
                My Predictions ({predictions.length})
              </h3>
              <button
                type="button"
                onClick={() => setActiveScreen("account")}
                className="text-[11px] font-semibold text-cyan-300 hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {predictions.slice(0, 3).map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-2xl bg-[#0B122C] border border-white/10 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between text-[10px] text-cyan-300 font-semibold">
                    <span>{p.leagueName}</span>
                    <span>{p.kickoff}</span>
                  </div>
                  <div className="font-bold text-white">{p.matchTitle}</div>
                  <div className="text-purple-300 font-semibold text-[11px]">
                    {p.pickedLabel}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                featuredMatch ? openMatchAnalysis(featuredMatch, "analysis") : setActiveScreen("fixtures")
              }
              className="w-full py-2.5 rounded-xl text-xs font-bold text-white scraypr-btn-gradient flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>
                {featuredMatch
                  ? `${featuredMatch.status === "live" ? "Live: " : "Next: "}${featuredMatch.home.short} v ${featuredMatch.away.short}`
                  : "Open fixtures"}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Live Chat Quick Access Card */}
          <div className="scraypr-glass-card rounded-3xl p-5 space-y-3 border border-purple-400/25">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">
                Matchday Chat Lounge
              </h3>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Live
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Join predictors discussing{" "}
              <strong className="text-white">
                {featuredMatch ? `${featuredMatch.home.short} vs. ${featuredMatch.away.short}` : "today's matches"}
              </strong>{" "}
              and share picks in real time.
            </p>
            <button
              type="button"
              onClick={() => setActiveScreen("chat")}
              className="w-full py-2.5 rounded-xl bg-[#151F44] hover:bg-[#1C2959] border border-cyan-400/30 text-xs font-bold text-cyan-300 cursor-pointer"
            >
              Open Predictor Chat →
            </button>
          </div>

          {/* Booking-code shortcut: the headline live feature, one click away */}
          <div className="scraypr-glass-card rounded-3xl p-4 space-y-2 border border-emerald-400/25 text-[11px] text-slate-300">
            <div className="font-bold text-white flex items-center gap-1.5">
              <Ticket className="w-3.5 h-3.5 text-emerald-300" />
              Real booking codes
            </div>
            <p className="leading-relaxed text-slate-400">
              Build a slip from live SportyBet odds and Scraypr returns a genuine
              booking code you can load in the SportyBet app.
            </p>
            <button
              type="button"
              onClick={() => setActiveScreen("booking")}
              className="text-emerald-300 font-semibold hover:underline cursor-pointer"
            >
              Open Booking Slip →
            </button>
          </div>
        </aside>
      </main>

    </div>
  );
}

/** The app, with one live-fixtures loop shared by every screen. */
export function ScrayprApp() {
  return (
    <FixturesProvider>
      <ScrayprAppInner />
    </FixturesProvider>
  );
}
