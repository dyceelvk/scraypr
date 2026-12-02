import { TeamCode, LeagueId } from "@/components/ScrayprGraphics";

export interface MatchData {
  id: string;
  leagueId: LeagueId;
  leagueName: string;
  dayBucket: "today" | "tomorrow" | "week";
  dateLabel: string;
  kickoff: string;
  /** ISO timestamp of the kick-off, so the card can show a real live countdown. */
  kickoffDate?: string;
  venue: string;
  homeTeam: string;
  homeShort: string;
  homeCode: TeamCode | string;
  awayTeam: string;
  awayShort: string;
  awayCode: TeamCode | string;
  homeWinProb: number;
  drawProb: number; // Displayed as RISK PICK on Home card & Draw in Match Details
  awayWinProb: number; // Displayed as VALUE PLAY on Home card & Away Win in Match Details
  confidenceLevel: "High" | "Medium" | "Very High";
  confidencePercent: number;
  bestAngleTag: string;
  recommendedPick: string;
  keyInsights: string[];
  aiSummary: string;
  h2h: {
    played: number;
    homeWins: number;
    draws: number;
    awayWins: number;
    avgGoals: number;
    lastMeetings: { date: string; score: string; winner: string }[];
  };
  form: {
    home: ("W" | "D" | "L")[];
    away: ("W" | "D" | "L")[];
    homeWinRateAtHome: number;
    awayWinRateAway: number;
  };
  stats: {
    homeXG: number;
    awayXG: number;
    homePossession: number;
    awayPossession: number;
    homeShotsOnTarget: number;
    awayShotsOnTarget: number;
    homeGoalsPerGame: number;
    awayGoalsPerGame: number;
    homeConcededPerGame: number;
    awayConcededPerGame: number;
    over25Prob: number;
    bttsProb: number;
  };
  odds: {
    homeDecimal: string;
    drawDecimal: string;
    awayDecimal: string;
    over25Decimal: string;
    bttsYesDecimal: string;
    valueEdgeLabel: string;
  };
}

export const SCRAYPR_MATCHES: MatchData[] = [
  {
    id: "mun-ars",
    leagueId: "premier-league",
    leagueName: "Premier League",
    dayBucket: "today",
    dateLabel: "Today",
    kickoff: "16:30 BST",
    venue: "Old Trafford",
    homeTeam: "Man United",
    homeShort: "Man United",
    homeCode: "MUN",
    awayTeam: "Arsenal",
    awayShort: "Arsenal",
    awayCode: "ARS",
    homeWinProb: 65,
    drawProb: 20,
    awayWinProb: 15,
    confidenceLevel: "High",
    confidencePercent: 85,
    bestAngleTag: "BEST ANGLE ↗",
    recommendedPick: "Man United Win & Over 2.5 Goals",
    keyInsights: [
      "Man United are in great form",
      "Arsenal have key injuries",
      "High scoring expected",
      "Man United unbeaten in last 5 home fixtures at Old Trafford",
    ],
    aiSummary:
      "Scraypr's match model projects a 65% Home Win probability for Man United at Old Trafford. With Arsenal missing key defensive starters and United averaging 2.35 xG across their last five home outings, the primary angle favors Home Win paired with Over 2.5 total goals.",
    h2h: {
      played: 10,
      homeWins: 5,
      draws: 2,
      awayWins: 3,
      avgGoals: 3.4,
      lastMeetings: [
        { date: "May 2025", score: "MUN 2 - 1 ARS", winner: "Man United" },
        { date: "Dec 2024", score: "ARS 1 - 1 MUN", winner: "Draw" },
        { date: "May 2024", score: "MUN 3 - 1 ARS", winner: "Man United" },
      ],
    },
    form: {
      home: ["W", "W", "W", "D", "W"],
      away: ["W", "L", "D", "W", "L"],
      homeWinRateAtHome: 78,
      awayWinRateAway: 54,
    },
    stats: {
      homeXG: 2.34,
      awayXG: 1.28,
      homePossession: 56,
      awayPossession: 44,
      homeShotsOnTarget: 6.8,
      awayShotsOnTarget: 4.1,
      homeGoalsPerGame: 2.4,
      awayGoalsPerGame: 1.7,
      homeConcededPerGame: 0.9,
      awayConcededPerGame: 1.3,
      over25Prob: 74,
      bttsProb: 68,
    },
    odds: {
      homeDecimal: "1.62",
      drawDecimal: "4.10",
      awayDecimal: "5.25",
      over25Decimal: "1.68",
      bttsYesDecimal: "1.74",
      valueEdgeLabel: "+6.8% Model Edge on Home Win",
    },
  },
  {
    id: "che-liv",
    leagueId: "premier-league",
    leagueName: "Premier League",
    dayBucket: "today",
    dateLabel: "Today",
    kickoff: "19:00 BST",
    venue: "Stamford Bridge",
    homeTeam: "Chelsea",
    homeShort: "Chelsea",
    homeCode: "CHE",
    awayTeam: "Liverpool",
    awayShort: "Liverpool",
    awayCode: "LIV",
    homeWinProb: 38,
    drawProb: 34,
    awayWinProb: 28,
    confidenceLevel: "High",
    confidencePercent: 79,
    bestAngleTag: "VALUE PICK ↗",
    recommendedPick: "Both Teams To Score & Draw Risk Pick",
    keyInsights: [
      "6 of the last 8 meetings finished level after 90 minutes",
      "Chelsea averaging 61% possession at Stamford Bridge",
      "High transition tempo favors Both Teams To Score (76%)",
    ],
    aiSummary:
      "Historically one of the tightest fixtures in English football. While Chelsea hold a slight edge at Stamford Bridge (38%), the 34% Risk Pick on the Draw carries strong statistical backing given recent deadlocks.",
    h2h: {
      played: 10,
      homeWins: 2,
      draws: 6,
      awayWins: 2,
      avgGoals: 2.2,
      lastMeetings: [
        { date: "Apr 2025", score: "CHE 1 - 1 LIV", winner: "Draw" },
        { date: "Oct 2024", score: "LIV 2 - 1 CHE", winner: "Liverpool" },
        { date: "Jan 2024", score: "CHE 0 - 0 LIV", winner: "Draw" },
      ],
    },
    form: {
      home: ["W", "D", "W", "W", "D"],
      away: ["W", "W", "D", "L", "W"],
      homeWinRateAtHome: 66,
      awayWinRateAway: 62,
    },
    stats: {
      homeXG: 1.82,
      awayXG: 1.75,
      homePossession: 53,
      awayPossession: 47,
      homeShotsOnTarget: 5.5,
      awayShotsOnTarget: 5.4,
      homeGoalsPerGame: 1.9,
      awayGoalsPerGame: 2.1,
      homeConcededPerGame: 1.1,
      awayConcededPerGame: 1.1,
      over25Prob: 66,
      bttsProb: 76,
    },
    odds: {
      homeDecimal: "2.45",
      drawDecimal: "3.15",
      awayDecimal: "2.85",
      over25Decimal: "1.72",
      bttsYesDecimal: "1.58",
      valueEdgeLabel: "+4.5% Model Edge on Draw Risk Pick",
    },
  },
  {
    id: "mci-tot",
    leagueId: "premier-league",
    leagueName: "Premier League",
    dayBucket: "today",
    dateLabel: "Today",
    kickoff: "21:00 BST",
    venue: "Etihad Stadium",
    homeTeam: "Man City",
    homeShort: "Man City",
    homeCode: "MCI",
    awayTeam: "Tottenham",
    awayShort: "Tottenham",
    awayCode: "TOT",
    homeWinProb: 74,
    drawProb: 16,
    awayWinProb: 10,
    confidenceLevel: "Very High",
    confidencePercent: 89,
    bestAngleTag: "TOP PICK ↗",
    recommendedPick: "Man City Win & Over 3.5 Goals",
    keyInsights: [
      "Man City generate 2.75 xG per game at the Etihad",
      "Tottenham high defensive line leaves space behind fullbacks",
      "Last 4 Etihad meetings averaged 4.5 goals per match",
    ],
    aiSummary:
      "Man City enter as heavy 74% home favorites with an 89% model confidence index. Expect high goal volume as Tottenham's aggressive high line meets City's clinical midfield runners.",
    h2h: {
      played: 10,
      homeWins: 6,
      draws: 2,
      awayWins: 2,
      avgGoals: 3.9,
      lastMeetings: [
        { date: "May 2025", score: "MCI 3 - 1 TOT", winner: "Man City" },
        { date: "Dec 2024", score: "MCI 3 - 3 TOT", winner: "Draw" },
        { date: "Jan 2024", score: "MCI 4 - 2 TOT", winner: "Man City" },
      ],
    },
    form: {
      home: ["W", "W", "W", "W", "D"],
      away: ["W", "L", "W", "L", "W"],
      homeWinRateAtHome: 86,
      awayWinRateAway: 48,
    },
    stats: {
      homeXG: 2.75,
      awayXG: 1.18,
      homePossession: 64,
      awayPossession: 36,
      homeShotsOnTarget: 7.9,
      awayShotsOnTarget: 3.8,
      homeGoalsPerGame: 2.8,
      awayGoalsPerGame: 1.8,
      homeConcededPerGame: 0.8,
      awayConcededPerGame: 1.6,
      over25Prob: 84,
      bttsProb: 64,
    },
    odds: {
      homeDecimal: "1.38",
      drawDecimal: "5.20",
      awayDecimal: "7.50",
      over25Decimal: "1.44",
      bttsYesDecimal: "1.66",
      valueEdgeLabel: "+5.1% Edge on City & Over 2.5",
    },
  },
  {
    id: "bay-bvb",
    leagueId: "bundesliga",
    leagueName: "Bundesliga",
    dayBucket: "today",
    dateLabel: "Today",
    kickoff: "20:45 BST",
    venue: "Allianz Arena",
    homeTeam: "Bayern",
    homeShort: "Bayern",
    homeCode: "BAY",
    awayTeam: "Dortmund",
    awayShort: "Dortmund",
    awayCode: "BVB",
    homeWinProb: 72,
    drawProb: 17,
    awayWinProb: 11,
    confidenceLevel: "High",
    confidencePercent: 86,
    bestAngleTag: "DER KLASSIKER ↗",
    recommendedPick: "Bayern Win (72% Win Probability)",
    keyInsights: [
      "Bayern have won 8 of the last 10 Der Klassiker home clashes",
      "Bayern averaging 3.1 goals per home Bundesliga fixture",
      "Dortmund concede 1.85 xG on the road against top-four sides",
    ],
    aiSummary:
      "Featured in Next Matches at 72% Win probability: Bayern's attacking depth at the Allianz Arena creates an overwhelming territorial advantage against Dortmund's transitional defense.",
    h2h: {
      played: 10,
      homeWins: 8,
      draws: 1,
      awayWins: 1,
      avgGoals: 4.1,
      lastMeetings: [
        { date: "Mar 2025", score: "BAY 3 - 1 BVB", winner: "Bayern" },
        { date: "Nov 2024", score: "BVB 0 - 4 BAY", winner: "Bayern" },
        { date: "Apr 2024", score: "BAY 4 - 2 BVB", winner: "Bayern" },
      ],
    },
    form: {
      home: ["W", "W", "W", "W", "W"],
      away: ["W", "D", "W", "L", "W"],
      homeWinRateAtHome: 88,
      awayWinRateAway: 52,
    },
    stats: {
      homeXG: 2.88,
      awayXG: 1.24,
      homePossession: 62,
      awayPossession: 38,
      homeShotsOnTarget: 8.2,
      awayShotsOnTarget: 4.0,
      homeGoalsPerGame: 3.1,
      awayGoalsPerGame: 2.0,
      homeConcededPerGame: 0.9,
      awayConcededPerGame: 1.5,
      over25Prob: 86,
      bttsProb: 71,
    },
    odds: {
      homeDecimal: "1.42",
      drawDecimal: "4.90",
      awayDecimal: "6.80",
      over25Decimal: "1.40",
      bttsYesDecimal: "1.55",
      valueEdgeLabel: "+4.9% Edge on Bayern Home Win",
    },
  },
  {
    id: "rma-bar",
    leagueId: "laliga",
    leagueName: "LaLiga",
    dayBucket: "tomorrow",
    dateLabel: "Tomorrow",
    kickoff: "20:00 BST",
    venue: "Santiago Bernabéu",
    homeTeam: "Real Madrid",
    homeShort: "Real Madrid",
    homeCode: "RMA",
    awayTeam: "Barcelona",
    awayShort: "Barcelona",
    awayCode: "BAR",
    homeWinProb: 55,
    drawProb: 24,
    awayWinProb: 21,
    confidenceLevel: "High",
    confidencePercent: 82,
    bestAngleTag: "EL CLÁSICO ↗",
    recommendedPick: "Real Madrid Win (55% Win Probability)",
    keyInsights: [
      "Real Madrid unbeaten in 19 straight home LaLiga matches",
      "Vinícius & Bellingham combine for 1.65 xG/90 at the Bernabéu",
      "Second-half goal probability stands at 81%",
    ],
    aiSummary:
      "Featured in Next Matches at 55% Win probability: Real Madrid hold a clear home advantage at the Santiago Bernabéu with superior late-game squad depth.",
    h2h: {
      played: 10,
      homeWins: 6,
      draws: 1,
      awayWins: 3,
      avgGoals: 3.5,
      lastMeetings: [
        { date: "Apr 2025", score: "RMA 3 - 2 BAR", winner: "Real Madrid" },
        { date: "Jan 2025", score: "RMA 4 - 1 BAR", winner: "Real Madrid" },
        { date: "Oct 2024", score: "BAR 1 - 2 RMA", winner: "Real Madrid" },
      ],
    },
    form: {
      home: ["W", "W", "D", "W", "W"],
      away: ["W", "W", "L", "W", "D"],
      homeWinRateAtHome: 84,
      awayWinRateAway: 68,
    },
    stats: {
      homeXG: 2.15,
      awayXG: 1.54,
      homePossession: 51,
      awayPossession: 49,
      homeShotsOnTarget: 6.4,
      awayShotsOnTarget: 5.1,
      homeGoalsPerGame: 2.3,
      awayGoalsPerGame: 2.0,
      homeConcededPerGame: 0.8,
      awayConcededPerGame: 1.1,
      over25Prob: 77,
      bttsProb: 74,
    },
    odds: {
      homeDecimal: "1.80",
      drawDecimal: "3.85",
      awayDecimal: "4.20",
      over25Decimal: "1.60",
      bttsYesDecimal: "1.57",
      valueEdgeLabel: "+5.4% Edge on Real Madrid Win",
    },
  },
  {
    id: "int-mil",
    leagueId: "serie-a",
    leagueName: "Serie A",
    dayBucket: "tomorrow",
    dateLabel: "Tomorrow",
    kickoff: "19:45 BST",
    venue: "San Siro",
    homeTeam: "Inter Milan",
    homeShort: "Inter Milan",
    homeCode: "INT",
    awayTeam: "AC Milan",
    awayShort: "AC Milan",
    awayCode: "MIL",
    homeWinProb: 61,
    drawProb: 22,
    awayWinProb: 17,
    confidenceLevel: "High",
    confidencePercent: 83,
    bestAngleTag: "SERIE A EDGE ↗",
    recommendedPick: "Inter Milan Win & Under 3.5 Goals",
    keyInsights: [
      "Inter have won 5 consecutive Derby della Madonnina clashes",
      "League-best defensive structure conceding just 0.65 goals/game",
      "Strong wing-back overload metrics in the middle third",
    ],
    aiSummary:
      "Inter Milan's compact 3-5-2 block consistently neutralizes AC Milan's left-wing transitions, giving Inter a 61% model win probability.",
    h2h: {
      played: 10,
      homeWins: 7,
      draws: 1,
      awayWins: 2,
      avgGoals: 2.8,
      lastMeetings: [
        { date: "Apr 2025", score: "MIL 1 - 2 INT", winner: "Inter Milan" },
        { date: "Sep 2024", score: "INT 5 - 1 MIL", winner: "Inter Milan" },
        { date: "May 2024", score: "INT 1 - 0 MIL", winner: "Inter Milan" },
      ],
    },
    form: {
      home: ["W", "W", "W", "D", "W"],
      away: ["W", "D", "L", "W", "W"],
      homeWinRateAtHome: 81,
      awayWinRateAway: 56,
    },
    stats: {
      homeXG: 2.05,
      awayXG: 1.09,
      homePossession: 54,
      awayPossession: 46,
      homeShotsOnTarget: 6.1,
      awayShotsOnTarget: 3.7,
      homeGoalsPerGame: 2.2,
      awayGoalsPerGame: 1.6,
      homeConcededPerGame: 0.65,
      awayConcededPerGame: 1.2,
      over25Prob: 62,
      bttsProb: 58,
    },
    odds: {
      homeDecimal: "1.65",
      drawDecimal: "3.90",
      awayDecimal: "5.10",
      over25Decimal: "1.82",
      bttsYesDecimal: "1.80",
      valueEdgeLabel: "+5.0% Edge on Inter Win",
    },
  },
  {
    id: "psg-juv",
    leagueId: "ucl",
    leagueName: "UEFA Champions League",
    dayBucket: "week",
    dateLabel: "This Week",
    kickoff: "20:00 BST",
    venue: "Parc des Princes",
    homeTeam: "PSG",
    homeShort: "PSG",
    homeCode: "PSG",
    awayTeam: "Juventus",
    awayShort: "Juventus",
    awayCode: "JUV",
    homeWinProb: 59,
    drawProb: 25,
    awayWinProb: 16,
    confidenceLevel: "High",
    confidencePercent: 80,
    bestAngleTag: "UCL FEATURE ↗",
    recommendedPick: "PSG Win & Both Teams To Score",
    keyInsights: [
      "PSG score in 94% of home Champions League group/league stage games",
      "Juventus low block creates high draw risk (25%) in first 60 mins",
      "Set-piece conversion favors PSG by +14%",
    ],
    aiSummary:
      "At Parc des Princes, PSG control possession and tempo (63% avg), carrying a 59% win probability against a disciplined Juventus backline.",
    h2h: {
      played: 6,
      homeWins: 3,
      draws: 1,
      awayWins: 2,
      avgGoals: 2.9,
      lastMeetings: [
        { date: "Nov 2024", score: "JUV 1 - 2 PSG", winner: "PSG" },
        { date: "Sep 2024", score: "PSG 2 - 1 JUV", winner: "PSG" },
      ],
    },
    form: {
      home: ["W", "W", "D", "W", "W"],
      away: ["D", "W", "D", "W", "L"],
      homeWinRateAtHome: 79,
      awayWinRateAway: 50,
    },
    stats: {
      homeXG: 2.12,
      awayXG: 1.05,
      homePossession: 63,
      awayPossession: 37,
      homeShotsOnTarget: 6.5,
      awayShotsOnTarget: 3.4,
      homeGoalsPerGame: 2.3,
      awayGoalsPerGame: 1.4,
      homeConcededPerGame: 0.9,
      awayConcededPerGame: 0.85,
      over25Prob: 68,
      bttsProb: 62,
    },
    odds: {
      homeDecimal: "1.70",
      drawDecimal: "3.75",
      awayDecimal: "4.80",
      over25Decimal: "1.78",
      bttsYesDecimal: "1.85",
      valueEdgeLabel: "+3.9% Edge on PSG Home Win",
    },
  },

];

export interface LeagueInfo {
  id: LeagueId;
  name: string;
  country: string;
  activeMatchesCount: number;
  modelAccuracyLabel: string;
  topTeam: string;
  description: string;
}

export const SCRAYPR_LEAGUES: LeagueInfo[] = [
  {
    id: "premier-league",
    name: "Premier League",
    country: "England • Top Flight",
    activeMatchesCount: 10,
    modelAccuracyLabel: "78% Weekly Hit Rate",
    topTeam: "Man United / Man City",
    description: "Full 1X2, xG, Risk Pick & Value Play coverage across all 20 English Premier League clubs.",
  },
  {
    id: "laliga",
    name: "LaLiga",
    country: "Spain • Primera División",
    activeMatchesCount: 10,
    modelAccuracyLabel: "75% Weekly Hit Rate",
    topTeam: "Real Madrid",
    description: "Tactical possession metrics, injury-adjusted probabilities, and El Clásico analytics.",
  },
  {
    id: "serie-a",
    name: "Serie A",
    country: "Italy • Lega Serie A",
    activeMatchesCount: 10,
    modelAccuracyLabel: "76% Weekly Hit Rate",
    topTeam: "Inter Milan",
    description: "Defensive block efficiency, low-scoring value edges, and San Siro / Turin derby breakdowns.",
  },
  {
    id: "bundesliga",
    name: "Bundesliga",
    country: "Germany • 1. Bundesliga",
    activeMatchesCount: 9,
    modelAccuracyLabel: "81% Weekly Hit Rate",
    topTeam: "Bayern Munich",
    description: "High-tempo transition modeling, Over 2.5 goal projections, and Der Klassiker deep dives.",
  },
  {
    id: "ligue-1",
    name: "Ligue 1",
    country: "France • McDonald's Ligue 1",
    activeMatchesCount: 9,
    modelAccuracyLabel: "74% Weekly Hit Rate",
    topTeam: "PSG",
    description: "Home/Away xG differentials and under-the-radar value plays across French football.",
  },
  {
    id: "ucl",
    name: "UEFA Champions League",
    country: "Europe • Elite Club Competition",
    activeMatchesCount: 18,
    modelAccuracyLabel: "79% Weekly Hit Rate",
    topTeam: "Real Madrid / Man City",
    description: "European knockout & league-phase probability modeling with cross-league strength ratings.",
  },
];

export const INITIAL_CHAT_CONVERSATIONS = [
  {
    id: "conv-main-lounge",
    name: "Scraypr Matchday Chat",
    handle: "@scraypr_live",
    avatarColor: "from-cyan-400 via-blue-500 to-purple-600",
    avatarInitials: "S",
    isOnline: true,
    unreadCount: 2,
    roleTag: "Official Matchday Room • 142 Online",
  },
  {
    id: "conv-alex-mercer",
    name: "Alex Mercer",
    handle: "@alex_xG",
    avatarColor: "from-purple-500 to-indigo-600",
    avatarInitials: "AM",
    isOnline: true,
    unreadCount: 1,
    roleTag: "Premier League Analyst",
  },
  {
    id: "conv-marco-rossi",
    name: "Marco Rossi",
    handle: "@seriea_marco",
    avatarColor: "from-blue-500 to-cyan-500",
    avatarInitials: "MR",
    isOnline: true,
    unreadCount: 0,
    roleTag: "Serie A & UCL Predictor",
  },
  {
    id: "conv-elena-silva",
    name: "Elena Silva",
    handle: "@elena_picks",
    avatarColor: "from-fuchsia-500 to-purple-600",
    avatarInitials: "ES",
    isOnline: false,
    unreadCount: 0,
    roleTag: "LaLiga Value Hunter",
  },
];

export const INITIAL_CHAT_MESSAGES = [
  {
    conversationId: "conv-main-lounge",
    senderName: "ScrayprUser",
    senderType: "user",
    content: "Let's go Man United!",
    imageUrl: null,
    timestampLabel: "10:12 AM",
  },
  {
    conversationId: "conv-main-lounge",
    senderName: "Alex_Scraypr",
    senderType: "peer",
    content: "Nice pick bro 🔥",
    imageUrl: null,
    timestampLabel: "10:13 AM",
  },
  {
    conversationId: "conv-main-lounge",
    senderName: "ScrayprUser",
    senderType: "user",
    content: "What's your prediction for the next match?",
    imageUrl: null,
    timestampLabel: "10:14 AM",
  },
  {
    conversationId: "conv-main-lounge",
    senderName: "Alex_Scraypr",
    senderType: "peer",
    content: "I'm going for Arsenal 😉",
    imageUrl: "/media/scraypr/stadium-chat.jpg",
    timestampLabel: "10:15 AM",
  },
  {
    conversationId: "conv-alex-mercer",
    senderName: "Alex Mercer",
    senderType: "peer",
    content: "Have you checked the 65% Home Win model angle on Man United vs Arsenal today?",
    imageUrl: null,
    timestampLabel: "09:48 AM",
  },
  {
    conversationId: "conv-alex-mercer",
    senderName: "ScrayprUser",
    senderType: "user",
    content: "Yes! Locked in Man United at 85% confidence.",
    imageUrl: null,
    timestampLabel: "09:50 AM",
  },
  {
    conversationId: "conv-marco-rossi",
    senderName: "Marco Rossi",
    senderType: "peer",
    content: "Bayern at 72% win probability against Dortmund looks super solid tonight.",
    imageUrl: null,
    timestampLabel: "Yesterday",
  },
  {
    conversationId: "conv-elena-silva",
    senderName: "Elena Silva",
    senderType: "peer",
    content: "Real Madrid 55% win rate in El Clásico tomorrow — great value play!",
    imageUrl: null,
    timestampLabel: "Yesterday",
  },
];

/**
 * The demo card is written by hand, so its day buckets are realigned to the
 * actual calendar on load: the five "today" fixtures stay today, the next two
 * are tomorrow, and the rest fall inside this week. Without this the Today tab
 * would still say "Today" next month, and the count pill would be a lie.
 */
export function fixturesForToday(): MatchData[] {
  const order: MatchData["dayBucket"][] = ["today", "tomorrow", "week"];
  return SCRAYPR_MATCHES.map((m, i) => {
    const bucket: MatchData["dayBucket"] =
      i < 3 ? order[0] : i < 5 ? order[1] : order[2];
    const day = bucket === "today" ? 0 : bucket === "tomorrow" ? 1 : 2 + (i % 4);
    const when = new Date();
    when.setDate(when.getDate() + day);
    const label =
      bucket === "today"
        ? "Today"
        : bucket === "tomorrow"
        ? "Tomorrow"
        : when.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    return { ...m, dayBucket: bucket, dateLabel: label, kickoffDate: when.toISOString() };
  });
}
