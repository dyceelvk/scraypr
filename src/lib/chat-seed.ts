/**
 * Seed content for the community chat rooms (conversations + opening messages).
 *
 * These are the starting rows the chat tables are created with — NOT fixtures,
 * predictions or any match data. Match data comes from the live feed
 * (src/lib/football); the hand-written demo fixtures that used to live next to this
 * were removed.
 */

export const INITIAL_CHAT_CONVERSATIONS = [
  {
    id: "conv-main-lounge",
    name: "Sportykit Matchday Chat",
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
    senderName: "SportykitUser",
    senderType: "user",
    content: "Welcome to the matchday chat — pick a match and join in.",
    imageUrl: null,
    timestampLabel: "10:12 AM",
  },
  {
    conversationId: "conv-main-lounge",
    senderName: "Alex_Sportykit",
    senderType: "peer",
    content: "Nice pick bro 🔥",
    imageUrl: null,
    timestampLabel: "10:13 AM",
  },
  {
    conversationId: "conv-main-lounge",
    senderName: "SportykitUser",
    senderType: "user",
    content: "What's your prediction for the next match?",
    imageUrl: null,
    timestampLabel: "10:14 AM",
  },
  {
    conversationId: "conv-main-lounge",
    senderName: "Alex_Sportykit",
    senderType: "peer",
    content: "Anyone watching tonight? 😉",
    imageUrl: "/media/scraypr/stadium-hero.jpg",
    timestampLabel: "10:15 AM",
  },
  {
    conversationId: "conv-alex-mercer",
    senderName: "Alex Mercer",
    senderType: "peer",
    content: "Have you checked today's live matches on the Fixtures tab?",
    imageUrl: null,
    timestampLabel: "09:48 AM",
  },
  {
    conversationId: "conv-alex-mercer",
    senderName: "SportykitUser",
    senderType: "user",
    content: "Not yet — picks lock at kick-off, so I'm choosing now.",
    imageUrl: null,
    timestampLabel: "09:50 AM",
  },
  {
    conversationId: "conv-marco-rossi",
    senderName: "Marco Rossi",
    senderType: "peer",
    content: "Looking forward to this weekend's Serie A games.",
    imageUrl: null,
    timestampLabel: "Yesterday",
  },
  {
    conversationId: "conv-elena-silva",
    senderName: "Elena Silva",
    senderType: "peer",
    content: "Anyone tracking the LaLiga fixtures this week?",
    imageUrl: null,
    timestampLabel: "Yesterday",
  },
];
