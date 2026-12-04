"use client";

import React, { useRef, useState, useEffect } from "react";
import {
  TrendingUp,
  MessageCircle,
  ChevronLeft,
  Crown,
  Bell,
  Search,
  Home,
  Calendar,
  MessageSquare,
  BarChart2,
  Trophy,
  User as UserIcon,
  ChevronRight,
  ArrowUpRight,
  ArrowLeft,
  X,
  CheckCircle2,
  Ticket,
  Compass,
  Coins,
  Bot,
  Target,
} from "lucide-react";
import {
  ScrayprLogo,
  TeamCrest,
  LeagueBadge,
  LeagueId,
} from "./ScrayprGraphics";
import {
  MatchData,
  SCRAYPR_MATCHES,
  fixturesForToday,
  SCRAYPR_LEAGUES,
  INITIAL_CHAT_CONVERSATIONS,
  INITIAL_CHAT_MESSAGES,
} from "@/lib/scraypr-data";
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
import { FixturesScreen } from "./FixturesScreen";
import { PremiumView } from "./PremiumView";
import { usePoints, formatPoints } from "@/lib/use-points";
import { AdminView } from "./AdminView";
import { BookingSlipView } from "./BookingSlipView";
import { useBookingSlip } from "@/lib/use-booking-slip";

export function ScrayprApp() {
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
  const [selectedMatch, setSelectedMatch] = useState<MatchData>(
    SCRAYPR_MATCHES[0]
  );
  const [analysisInitialTab, setAnalysisInitialTab] = useState<
    "analysis" | "stats" | "odds"
  >("analysis");

  // Fixtures filters
  const [fixtureDay, setFixtureDay] = useState<"today" | "tomorrow" | "week">(
    "today"
  );
  const [fixtureLeagueFilter, setFixtureLeagueFilter] = useState<
    "all" | LeagueId
  >("all");
  const [fixtureSearch, setFixtureSearch] = useState("");

  // Home Search & Notification drawers
  const [homeSearchOpen, setHomeSearchOpen] = useState(false);
  const [homeSearchQuery, setHomeSearchQuery] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  // Insights expanded view state
  const [insightsExpanded, setInsightsExpanded] = useState(false);

  // Selected League in Leagues Screen
  const [selectedLeagueId, setSelectedLeagueId] = useState<LeagueId | null>(
    null
  );

  // Asset Transparency Modal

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
  const [savedMatchIds, setSavedMatchIds] = useState<string[]>([
    "mun-ars",
    "rma-bar",
  ]);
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
          stakePoints: 150,
        }),
      });
      const data = await res.json();
      if (data.status === "ok" && data.prediction) {
        setPredictions((prev) => [data.prediction, ...prev]);
        if (data.user) setUser(data.user);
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
    match: MatchData,
    tab: "analysis" | "stats" | "odds" = "analysis"
  ) {
    setSelectedMatch(match);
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

  // Filtered matches for Home search
  const homeSearchResults = homeSearchQuery.trim()
    ? SCRAYPR_MATCHES.filter(
        (m) =>
          m.homeTeam.toLowerCase().includes(homeSearchQuery.toLowerCase()) ||
          m.awayTeam.toLowerCase().includes(homeSearchQuery.toLowerCase()) ||
          m.leagueName.toLowerCase().includes(homeSearchQuery.toLowerCase())
      )
    : [];

  // Filtered matches for Fixtures screen
  const filteredFixtures = SCRAYPR_MATCHES.filter((m) => {
    const matchesDay = m.dayBucket === fixtureDay;
    const matchesLeague =
      fixtureLeagueFilter === "all" || m.leagueId === fixtureLeagueFilter;
    const matchesQuery =
      !fixtureSearch.trim() ||
      m.homeTeam.toLowerCase().includes(fixtureSearch.toLowerCase()) ||
      m.awayTeam.toLowerCase().includes(fixtureSearch.toLowerCase()) ||
      m.leagueName.toLowerCase().includes(fixtureSearch.toLowerCase());
    return matchesDay && matchesLeague && matchesQuery;
  });

  const allScreenShortcuts: { id: ScreenId; label: string }[] = [
    { id: "splash", label: "Welcome / Splash" },
    { id: "signup", label: "Sign Up" },
    { id: "login", label: "Log In" },
    { id: "home", label: "Home Dashboard" },
    { id: "analysis", label: "Match Details" },
    { id: "fixtures", label: "Fixtures" },
    { id: "chat", label: "Chat (Core)" },
    { id: "insights", label: "Insights" },
    { id: "leagues", label: "Leagues" },
    { id: "booking", label: "Booking Slip" },
    { id: "account", label: "My Account" },
    { id: "settings", label: "Settings" },
  ];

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
                className="flex items-center gap-1 h-9 pl-2 pr-2 rounded-full bg-[#12213F] border border-amber-300/40 text-[12.5px] font-bold text-amber-200 cursor-pointer hover:border-amber-300/70 shrink-0"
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
                className={`flex items-center gap-1 h-9 pl-1.5 pr-2.5 rounded-full border text-[12.5px] font-semibold cursor-pointer shrink-0 ${
                  isPremium
                    ? "bg-emerald-500/15 border-emerald-400/45 text-emerald-200"
                    : "bg-[#0C1633] border-[#22305A] text-slate-200 hover:text-white"
                }`}
              >
                <Crown className="w-3.5 h-3.5" />
                {isPremium ? "Premium" : "Upgrade"}
              </button>
            )}

            {signedInIdentity && (
              <button
                type="button"
                onClick={() => setActiveScreen("account")}
                className="shrink-0 min-w-0 flex items-center gap-1.5 h-9 pl-1 pr-2.5 rounded-full bg-[#0C1633] border border-[#22305A] cursor-pointer"
              >
                <span className="w-[26px] h-[26px] rounded-full bg-[linear-gradient(135deg,#22D3EE,#3B82F6)] flex items-center justify-center text-[11px] font-extrabold text-[#04101F] shrink-0">
                  {signedInIdentity.charAt(0).toUpperCase()}
                </span>
                <span className="text-[12.5px] font-semibold text-slate-200 max-w-[88px] truncate">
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
              <span className="font-bold text-cyan-300">
                Featured: Man United vs. Arsenal
              </span>
              <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 font-bold">
                65% Home Win
              </span>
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

          {authState === "signed_in" && activeScreen === "home" && (
            <div className="flex flex-col pb-24 px-4 pt-4 space-y-4">
              {/* Top App Bar: Scraypr Logo + Notification & Search Icons */}
              <div className="flex items-center justify-between">
                <ScrayprLogo size={34} showWordmark wordmarkSize="md" />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(!notificationsOpen);
                      setHomeSearchOpen(false);
                    }}
                    className="relative w-9 h-9 rounded-xl scraypr-glass-pill flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
                    aria-label="Notifications"
                  >
                    <Bell className="w-4 h-4" />
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHomeSearchOpen(!homeSearchOpen);
                      setNotificationsOpen(false);
                    }}
                    className="w-9 h-9 rounded-xl scraypr-glass-pill flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
                    aria-label="Search matches"
                  >
                    <Search className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Collapsible Search Drawer on Home */}
              {homeSearchOpen && (
                <div className="scraypr-glass-card rounded-2xl p-3 space-y-2.5 border border-cyan-400/40">
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl scraypr-input">
                    <Search className="w-4 h-4 text-cyan-400" />
                    <input
                      type="text"
                      placeholder="Search teams or leagues (e.g. Arsenal, Bayern)..."
                      value={homeSearchQuery}
                      onChange={(e) => setHomeSearchQuery(e.target.value)}
                      className="w-full bg-transparent text-xs text-white placeholder:text-slate-400 focus:outline-none"
                      autoFocus
                    />
                    {homeSearchQuery && (
                      <button
                        type="button"
                        onClick={() => setHomeSearchQuery("")}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {homeSearchQuery.trim() && (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                      {homeSearchResults.length === 0 ? (
                        <p className="text-xs text-slate-400 text-center py-2">
                          No matching fixtures found.
                        </p>
                      ) : (
                        homeSearchResults.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSelectedMatch(m);
                              setHomeSearchOpen(false);
                            }}
                            className="w-full p-2 rounded-xl bg-[#0D142E] hover:bg-[#152046] flex items-center justify-between text-xs cursor-pointer"
                          >
                            <span className="font-bold text-white">
                              {m.homeShort} vs {m.awayShort}
                            </span>
                            <span className="text-cyan-300 font-semibold">
                              {m.homeWinProb}% Home • {m.kickoff}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible Notifications Drawer on Home */}
              {notificationsOpen && (
                <div className="scraypr-glass-card rounded-2xl p-3.5 space-y-2 border border-purple-400/40">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">
                      Live Prediction Alerts
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#0D142E] text-xs space-y-0.5">
                    <div className="font-bold text-cyan-300">
                      Man United vs. Arsenal (85% Confidence)
                    </div>
                    <p className="text-slate-300 text-[11px]">
                      Best Angle triggered: 65% Home Win probability at Old Trafford.
                    </p>
                  </div>
                </div>
              )}

              {/* Section Header: Today's Predictions + BEST ANGLE pill */}
              <div className="flex items-center justify-between pt-1">
                <h1 className="text-lg font-extrabold text-white tracking-tight">
                  Today&apos;s Predictions
                </h1>
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-extrabold bg-gradient-to-r from-cyan-500 to-purple-500 text-white shadow-[0_0_14px_rgba(34,211,238,0.4)]">
                  {selectedMatch.bestAngleTag}
                </span>
              </div>

              {/* Featured Match Card (Matches Reference Screenshot) */}
              <div className="scraypr-glass-card rounded-3xl p-4 sm:p-5 space-y-4 relative overflow-hidden border border-cyan-400/30">
                <div className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-64 h-32 bg-cyan-500/15 blur-2xl" />

                {/* League & Teams Header */}
                <div className="text-center">
                  <span className="text-xs font-semibold text-slate-300">
                    {selectedMatch.leagueName}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <TeamCrest code={selectedMatch.homeCode} size={50} />
                  <div className="text-center flex-1">
                    <h2 className="text-base sm:text-lg font-extrabold text-white leading-tight">
                      {selectedMatch.homeShort} vs. {selectedMatch.awayShort}
                    </h2>
                    <p className="mt-1 text-xs text-slate-300 font-medium">
                      {selectedMatch.venue} • {selectedMatch.kickoff}
                    </p>
                  </div>
                  <TeamCrest code={selectedMatch.awayCode} size={50} />
                </div>

                {/* 3 Probability Boxes: 65% HOME WIN | 20% RISK PICK | 15% VALUE PLAY */}
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => openMatchAnalysis(selectedMatch, "analysis")}
                    className="p-3 rounded-2xl bg-gradient-to-b from-cyan-500/30 to-blue-600/20 border border-cyan-400/50 text-center shadow-[0_0_16px_rgba(34,211,238,0.2)] hover:brightness-110 transition-all cursor-pointer"
                  >
                    <div className="text-2xl font-extrabold text-white">
                      {selectedMatch.homeWinProb}%
                    </div>
                    <div className="mt-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cyan-200">
                      HOME WIN
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => openMatchAnalysis(selectedMatch, "analysis")}
                    className="p-3 rounded-2xl bg-[#151F42]/90 border border-blue-400/25 text-center hover:border-cyan-400/40 transition-all cursor-pointer"
                  >
                    <div className="text-2xl font-extrabold text-white">
                      {selectedMatch.drawProb}%
                    </div>
                    <div className="mt-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
                      RISK PICK
                    </div>
                    <div className="text-[9px] text-indigo-300">Draw</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => openMatchAnalysis(selectedMatch, "analysis")}
                    className="p-3 rounded-2xl bg-[#1A1B46]/90 border border-purple-400/25 text-center hover:border-purple-400/50 transition-all cursor-pointer"
                  >
                    <div className="text-2xl font-extrabold text-white">
                      {selectedMatch.awayWinProb}%
                    </div>
                    <div className="mt-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-200">
                      VALUE PLAY
                    </div>
                    <div className="text-[9px] text-purple-300">Away Win</div>
                  </button>
                </div>

                {/* Confidence Indicator & Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-200 tracking-wide">
                      CONFIDENCE:{" "}
                      <span className="text-cyan-300">
                        {selectedMatch.confidenceLevel}
                      </span>
                    </span>
                    <span className="font-extrabold text-white">
                      {selectedMatch.confidencePercent}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#0D142E] p-0.5 overflow-hidden border border-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-blue-500 to-purple-500 shadow-[0_0_12px_rgba(34,211,238,0.6)] transition-all duration-500"
                      style={{ width: `${selectedMatch.confidencePercent}%` }}
                    />
                  </div>
                </div>

                {/* Primary & Secondary Action Buttons: Analyze Match & Stats */}
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => openMatchAnalysis(selectedMatch, "analysis")}
                    className="w-full py-3 rounded-2xl font-bold text-sm text-white scraypr-btn-gradient transition-all active:scale-[0.99] cursor-pointer"
                  >
                    Analyze Match
                  </button>
                  <button
                    type="button"
                    onClick={() => openMatchAnalysis(selectedMatch, "stats")}
                    className="w-full py-2.5 rounded-2xl font-bold text-xs text-slate-200 bg-[#151F42]/90 hover:bg-[#1C2954] border border-blue-400/25 transition-all cursor-pointer"
                  >
                    Stats
                  </button>
                </div>
              </div>

              {/* EXPLORE — keeps every screen reachable now that the developer
                  screen-switcher is gone. */}
              <div className="grid grid-cols-4 gap-2">
                {[
                  { id: "fixtures" as const, label: "Fixtures", icon: Calendar },
                  { id: "insights" as const, label: "Insights", icon: TrendingUp },
                  { id: "leagues" as const, label: "Leagues", icon: Trophy },
                  { id: "chat" as const, label: "Chat", icon: MessageCircle },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveScreen(item.id)}
                    className="flex flex-col items-center gap-1.5 py-2.5 rounded-2xl bg-[#0F1734]/90 border border-white/10 hover:border-cyan-400/45 transition-all cursor-pointer"
                  >
                    <item.icon className="w-4 h-4 text-cyan-300" />
                    <span className="text-[10px] font-bold text-slate-200">
                      {item.label}
                    </span>
                  </button>
                ))}
              </div>

              {/* BOOKING SLIP ENTRY POINT — discoverable from Home */}
              <button
                type="button"
                onClick={() => setActiveScreen("booking")}
                className="w-full p-3.5 rounded-2xl flex items-center justify-between gap-3 text-left bg-gradient-to-r from-[#0B1533] via-[#101B44] to-[#1A1140] border border-cyan-400/35 hover:border-cyan-400/60 transition-all cursor-pointer shadow-[0_8px_24px_rgba(34,211,238,0.12)]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-500/30 to-purple-600/30 border border-cyan-400/40 flex items-center justify-center shrink-0">
                    <Ticket className="w-5 h-5 text-cyan-200" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      Booking Slip
                      {bookingSlip.legs.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-cyan-500/25 border border-cyan-400/40 text-[9px] font-bold text-cyan-200">
                          {bookingSlip.legs.length} leg{bookingSlip.legs.length === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-300 truncate">
                      {bookingSlip.legs.length > 0
                        ? `Combined ${bookingSlip.analysis.totalOdds.toFixed(2)} — tap to finish your slip`
                        : "Build a multi-match slip from Scraypr's predictions"}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-cyan-300 shrink-0" />
              </button>

              {/* Next Matches Section (Matches Reference Screenshot) */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-white">
                    Next Matches
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveScreen("fixtures")}
                    className="text-xs font-semibold text-slate-300 hover:text-cyan-300 flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>See All</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    SCRAYPR_MATCHES.find((m) => m.id === "bay-bvb")!,
                    SCRAYPR_MATCHES.find((m) => m.id === "rma-bar")!,
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMatch(m)}
                      className={`p-3 rounded-2xl scraypr-glass-card flex items-center justify-between gap-1.5 text-left transition-all cursor-pointer ${
                        selectedMatch.id === m.id
                          ? "border-cyan-400/60"
                          : "hover:border-cyan-400/35"
                      }`}
                    >
                      <TeamCrest code={m.homeCode} size={34} />
                      <div className="min-w-0 flex-1 text-center">
                        <div className="text-xs font-extrabold text-white truncate">
                          {m.homeShort}
                        </div>
                        <div className="text-[11px] font-bold text-cyan-300">
                          {m.homeWinProb}% Win
                        </div>
                      </div>
                      <TeamCrest code={m.awayCode} size={30} />
                    </button>
                  ))}
                </div>

                {/* Additional Today's Upcoming Matches Strip */}
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    SCRAYPR_MATCHES.find((m) => m.id === "che-liv")!,
                    SCRAYPR_MATCHES.find((m) => m.id === "mci-tot")!,
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMatch(m)}
                      className={`p-3 rounded-2xl scraypr-glass-card flex items-center justify-between gap-1.5 text-left transition-all cursor-pointer ${
                        selectedMatch.id === m.id
                          ? "border-cyan-400/60"
                          : "hover:border-cyan-400/35"
                      }`}
                    >
                      <TeamCrest code={m.homeCode} size={34} />
                      <div className="min-w-0 flex-1 text-center">
                        <div className="text-xs font-extrabold text-white truncate">
                          {m.homeShort}
                        </div>
                        <div className="text-[11px] font-bold text-cyan-300">
                          {m.homeWinProb}% Win
                        </div>
                      </div>
                      <TeamCrest code={m.awayCode} size={30} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SCREEN E: MATCH ANALYSIS */}
          {authState === "signed_in" && activeScreen === "analysis" && (
            <MatchAnalysisView
              match={selectedMatch}
              initialTab={analysisInitialTab}
              isSaved={savedMatchIds.includes(selectedMatch.id)}
              onToggleSave={handleToggleSaveMatch}
              onSelectMatch={(m) => setSelectedMatch(m)}
              onSubmitPrediction={handleSubmitPrediction}
              onBackHome={() => setActiveScreen("aipicks")}
              slipMarket={bookingSlip.marketForMatch(selectedMatch.id)}
              onToggleSlipMarket={(market) =>
                bookingSlip.toggleMarket(selectedMatch.id, market)
              }
              slipLegCount={bookingSlip.legs.length}
              onOpenSlip={() => setActiveScreen("booking")}
              showToast={showToast}
            />
          )}

          {/* SCREEN F: FIXTURES */}
          {authState === "signed_in" && activeScreen === "fixtures" && (
            <FixturesScreen
              matches={fixturesForToday()}
              leagues={SCRAYPR_LEAGUES.map((l) => ({ id: l.id, name: l.name }))}
              day={fixtureDay}
              onDayChange={setFixtureDay}
              search={fixtureSearch}
              onSearchChange={setFixtureSearch}
              leagueFilter={fixtureLeagueFilter}
              onLeagueFilterChange={(id) =>
                setFixtureLeagueFilter(id as Parameters<typeof setFixtureLeagueFilter>[0])
              }
              onOpenMatch={(m) => openMatchAnalysis(m, "analysis")}
              onReset={() => {
                setFixtureLeagueFilter("all");
                setFixtureSearch("");
              }}
              savedIds={savedMatchIds}
              slipMatchIds={bookingSlip.legs.map((l) => l.matchId)}
              onSaveMatch={(m) => void handleToggleSaveMatch(m.id)}
              onAddToSlip={(m) => {
                // The model's strongest outcome for this match goes on the slip.
                const best =
                  m.homeWinProb >= m.drawProb && m.homeWinProb >= m.awayWinProb
                    ? "HOME_WIN"
                    : m.awayWinProb >= m.drawProb
                    ? "AWAY_WIN"
                    : "DRAW";
                const existing = bookingSlip.marketForMatch(m.id);
                bookingSlip.toggleMarket(m.id, existing ?? best);
                showToast(
                  existing
                    ? `Removed ${m.homeShort} vs ${m.awayShort} from your slip`
                    : `${m.homeShort} ${best === "DRAW" ? "draw" : best === "HOME_WIN" ? "win" : "away win"} added to your slip`
                );
              }}
            />
          )}

          {/* ADMIN: operator's own stream servers */}
          {authState === "signed_in" && activeScreen === "admin" && (
            <AdminView onBack={() => setActiveScreen("account")} />
          )}

          {/* SCREEN G: INSIGHTS */}
          {authState === "signed_in" && activeScreen === "insights" && (
            <div className="flex flex-col pb-24 px-4 pt-4 space-y-4">
              <div className="flex items-center justify-between">
                <h1 className="text-2xl font-extrabold text-white tracking-tight">
                  Insights
                </h1>
                <span className="text-[10px] font-semibold text-cyan-300 bg-cyan-500/15 border border-cyan-400/25 px-2.5 py-1 rounded-full">
                  Benchmark Model Data
                </span>
              </div>

              {/* Card 1: Top Picks This Week — 78% Success Rate + Trend Chart (Matches Reference Screenshot) */}
              <div className="scraypr-glass-card rounded-3xl p-5 flex items-center justify-between gap-4 border border-cyan-400/30">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-200">
                    Top Picks
                    <span className="block text-white font-extrabold text-base">
                      This Week
                    </span>
                  </p>
                  <p className="pt-2 text-sm font-semibold text-slate-200">
                    <span className="text-xl font-extrabold text-cyan-300">
                      78%
                    </span>{" "}
                    Success Rate
                  </p>
                </div>

                {/* Upward Glowing Line & Bar Graph matching Reference Screenshot */}
                <div className="w-36 h-24 shrink-0">
                  <svg viewBox="0 0 140 90" className="w-full h-full">
                    {/* Background subtle bars */}
                    <rect
                      x="18"
                      y="52"
                      width="14"
                      height="30"
                      rx="3"
                      fill="rgba(56,189,248,0.18)"
                    />
                    <rect
                      x="42"
                      y="44"
                      width="14"
                      height="38"
                      rx="3"
                      fill="rgba(56,189,248,0.22)"
                    />
                    <rect
                      x="66"
                      y="36"
                      width="14"
                      height="46"
                      rx="3"
                      fill="rgba(56,189,248,0.28)"
                    />
                    <rect
                      x="90"
                      y="24"
                      width="14"
                      height="58"
                      rx="3"
                      fill="rgba(56,189,248,0.34)"
                    />
                    <rect
                      x="114"
                      y="14"
                      width="14"
                      height="68"
                      rx="3"
                      fill="rgba(34,211,238,0.45)"
                    />
                    {/* Glowing Upward Arrow Line */}
                    <path
                      d="M16 64 L48 44 L74 52 L118 16"
                      stroke="#22D3EE"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                    <path
                      d="M104 14 H120 V30"
                      stroke="#22D3EE"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </svg>
                </div>
              </div>

              {/* Card 2: Most Predicted Team — Man United (Matches Reference Screenshot) */}
              <button
                type="button"
                onClick={() => openMatchAnalysis(SCRAYPR_MATCHES[0], "analysis")}
                className="w-full scraypr-glass-card rounded-3xl p-5 flex items-center justify-between text-left hover:border-cyan-400/50 transition-all cursor-pointer"
              >
                <div>
                  <span className="text-xs font-semibold text-slate-300">
                    Most Predicted Team
                  </span>
                  <h2 className="mt-1 text-xl font-extrabold text-white">
                    Man United
                  </h2>
                  <span className="mt-1 inline-block text-[11px] font-semibold text-cyan-300">
                    65% Home Win Projection vs Arsenal →
                  </span>
                </div>
                <TeamCrest code="MUN" size={56} />
              </button>

              {/* Card 3: Trending League — Premier League (Matches Reference Screenshot) */}
              <button
                type="button"
                onClick={() => {
                  setSelectedLeagueId("premier-league");
                  setActiveScreen("leagues");
                }}
                className="w-full scraypr-glass-card rounded-3xl p-5 flex items-center justify-between text-left hover:border-purple-400/50 transition-all cursor-pointer"
              >
                <div>
                  <span className="text-xs font-semibold text-slate-300">
                    Trending League
                  </span>
                  <h2 className="mt-1 text-xl font-extrabold text-white">
                    Premier League
                  </h2>
                  <span className="mt-1 inline-block text-[11px] font-semibold text-purple-300">
                    3 High-Confidence Matches Today →
                  </span>
                </div>
                <LeagueBadge leagueId="premier-league" size={56} />
              </button>

              {/* Expandable View More Analytics Section */}
              <button
                type="button"
                onClick={() => setInsightsExpanded(!insightsExpanded)}
                className="w-full py-3.5 rounded-2xl bg-[#121B3A] hover:bg-[#18244D] border border-blue-400/25 text-xs font-bold text-slate-200 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <span>
                  {insightsExpanded
                    ? "Hide Detailed Trend Breakdown ↑"
                    : "View More →"}
                </span>
              </button>

              {insightsExpanded && (
                <div className="space-y-4 pt-1">
                  {/* Historical Model Performance Visualization */}
                  <div className="scraypr-glass-card rounded-3xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-white">
                        Historical Model Accuracy (6-Week Benchmark)
                      </h3>
                      <span className="text-[10px] text-slate-400">
                        Reference Dataset
                      </span>
                    </div>
                    <div className="grid grid-cols-6 gap-2 items-end h-28 pt-4">
                      {[
                        { wk: "W1", pct: 71 },
                        { wk: "W2", pct: 74 },
                        { wk: "W3", pct: 69 },
                        { wk: "W4", pct: 76 },
                        { wk: "W5", pct: 80 },
                        { wk: "W6", pct: 78 },
                      ].map((bar) => (
                        <div
                          key={bar.wk}
                          className="flex flex-col items-center gap-1.5 h-full justify-end"
                        >
                          <span className="text-[10px] font-bold text-cyan-300">
                            {bar.pct}%
                          </span>
                          <div
                            className="w-full rounded-t-lg bg-gradient-to-t from-blue-600 to-cyan-400"
                            style={{ height: `${bar.pct}%` }}
                          />
                          <span className="text-[10px] text-slate-400">
                            {bar.wk}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Prediction Outcome Distribution */}
                  <div className="scraypr-glass-card rounded-3xl p-5 space-y-3">
                    <h3 className="text-sm font-bold text-white">
                      Prediction Outcome Distribution
                    </h3>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-300">
                          Home Win Favorites
                        </span>
                        <span className="font-bold text-cyan-300">58%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-300">
                          Risk Pick (Draw Angles)
                        </span>
                        <span className="font-bold text-indigo-300">24%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-300">
                          Value Play (Away Upsets)
                        </span>
                        <span className="font-bold text-purple-300">18%</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SCREEN H: LEAGUES */}
          {authState === "signed_in" && activeScreen === "leagues" && (
            <div className="flex flex-col pb-24 px-4 pt-4 space-y-4">
              {selectedLeagueId ? (
                /* League Detail Sub-Screen */
                (() => {
                  const league =
                    SCRAYPR_LEAGUES.find((l) => l.id === selectedLeagueId) ||
                    SCRAYPR_LEAGUES[0];
                  const leagueMatches = SCRAYPR_MATCHES.filter(
                    (m) => m.leagueId === league.id
                  );

                  return (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => setSelectedLeagueId(null)}
                          className="w-10 h-10 rounded-xl scraypr-glass-pill flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
                        >
                          <ArrowLeft className="w-5 h-5" />
                        </button>
                        <h1 className="text-lg font-extrabold text-white">
                          {league.name}
                        </h1>
                        <div className="w-10" />
                      </div>

                      <div className="scraypr-glass-card rounded-3xl p-5 flex items-center gap-4 border border-cyan-400/30">
                        <LeagueBadge leagueId={league.id} size={58} />
                        <div>
                          <div className="text-xs font-semibold text-cyan-300">
                            {league.country}
                          </div>
                          <h2 className="text-xl font-extrabold text-white">
                            {league.name}
                          </h2>
                          <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                            {league.description}
                          </p>
                        </div>
                      </div>

                      <h3 className="text-sm font-bold text-white pt-1">
                        Featured {league.name} Fixtures
                      </h3>

                      {leagueMatches.length === 0 ? (
                        <div className="scraypr-glass-card rounded-2xl p-5 text-xs text-slate-300">
                          Next round fixtures for {league.name} are being calibrated. Explore all active matches in Fixtures.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {leagueMatches.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => openMatchAnalysis(m, "analysis")}
                              className="w-full p-4 rounded-2xl scraypr-glass-card hover:border-cyan-400/50 flex items-center justify-between text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-3">
                                <TeamCrest code={m.homeCode} size={38} />
                                <div>
                                  <div className="text-sm font-extrabold text-white">
                                    {m.homeShort} vs {m.awayShort}
                                  </div>
                                  <div className="text-xs text-slate-400">
                                    {m.venue} • {m.kickoff}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-200 text-xs font-bold">
                                  {m.homeWinProb}% Home
                                </span>
                                <ChevronRight className="w-4 h-4 text-slate-400" />
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()
              ) : (
                /* Main Leagues Directory (Matches Reference Screenshot) */
                <>
                  <h1 className="text-2xl font-extrabold text-white tracking-tight">
                    Leagues
                  </h1>
                  <div className="space-y-2.5">
                    {SCRAYPR_LEAGUES.map((lg) => (
                      <button
                        key={lg.id}
                        type="button"
                        onClick={() => setSelectedLeagueId(lg.id)}
                        className="w-full px-4 py-3.5 rounded-2xl scraypr-glass-card hover:border-cyan-400/45 flex items-center justify-between transition-all cursor-pointer group"
                      >
                        <div className="flex items-center gap-3.5">
                          <LeagueBadge leagueId={lg.id} size={42} />
                          <div className="text-left">
                            <div className="text-sm font-extrabold text-white">
                              {lg.name}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {lg.country} • {lg.modelAccuracyLabel}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-cyan-300 transition-colors" />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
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
                        if (nav.id === "booking") setSelectedLeagueId(null);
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
              onClick={() => openMatchAnalysis(selectedMatch, "analysis")}
              className="w-full py-2.5 rounded-xl text-xs font-bold text-white scraypr-btn-gradient flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>Analyze {selectedMatch.homeShort}</span>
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
              <strong className="text-white">Man United vs. Arsenal</strong> and
              share stadium photos & picks in real time.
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
