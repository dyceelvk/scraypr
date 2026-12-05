import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * Sportykit tables live in the shared Supabase (RielOS) project under a
 * `scraypr_` prefix so they never collide with the host application's tables.
 */
export const users = pgTable("scraypr_users", {
  id: serial("id").primaryKey(),
  fullName: text("full_name").notNull(),
  username: text("username").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  membershipTier: text("membership_tier").notNull().default("Sportykit Member"),
  walletPoints: integer("wallet_points").notNull().default(2450),
  pushNotifications: boolean("push_notifications").notNull().default(true),
  soundAlerts: boolean("sound_alerts").notNull().default(true),
  darkMode: boolean("dark_mode").notNull().default(true),
  language: text("language").notNull().default("English"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const userPredictions = pgTable("scraypr_user_predictions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().default(1),
  matchId: text("match_id").notNull(),
  matchTitle: text("match_title").notNull(),
  leagueName: text("league_name").notNull(),
  kickoff: text("kickoff").notNull(),
  pickedOutcome: text("picked_outcome").notNull(),
  pickedLabel: text("picked_label").notNull(),
  predictedScore: text("predicted_score").notNull().default("2 - 1"),
  confidence: integer("confidence").notNull().default(85),
  stakePoints: integer("stake_points").notNull().default(100),
  status: text("status").notNull().default("Active Pick"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const savedMatches = pgTable("scraypr_saved_matches", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().default(1),
  matchId: text("match_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const chatConversations = pgTable("scraypr_chat_conversations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  handle: text("handle").notNull(),
  avatarColor: text("avatar_color").notNull(),
  avatarInitials: text("avatar_initials").notNull(),
  isOnline: boolean("is_online").notNull().default(true),
  unreadCount: integer("unread_count").notNull().default(0),
  roleTag: text("role_tag").notNull().default("Verified Predictor"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const chatMessages = pgTable("scraypr_chat_messages", {
  id: serial("id").primaryKey(),
  conversationId: text("conversation_id").notNull(),
  senderName: text("sender_name").notNull(),
  senderType: text("sender_type").notNull(), // 'user' | 'peer'
  content: text("content").notNull(),
  imageUrl: text("image_url"),
  timestampLabel: text("timestamp_label").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Saved booking slips. Selections are stored as a JSON snapshot so a slip keeps
 * the odds and prices it was saved with, even if the model's numbers move later.
 */
export const bookingSlips = pgTable("scraypr_booking_slips", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().default(1),
  /** Short human-friendly reference, e.g. SCP-7F3K2A. */
  reference: text("reference").notNull().unique(),
  title: text("title").notNull().default("My Booking Slip"),
  /** Frozen snapshot: match, market, label, odds, confidence at save time. */
  selections: text("selections").notNull(),
  totalOdds: text("total_odds").notNull(),
  stake: integer("stake").notNull().default(100),
  potentialReturn: text("potential_return").notNull().default("0"),
  combinedProbability: text("combined_probability").notNull().default("0"),
  riskBand: text("risk_band").notNull().default("Moderate"),
  selectionCount: integer("selection_count").notNull().default(0),
  status: text("status").notNull().default("draft"), // draft | saved | settled
  shareToken: text("share_token").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
