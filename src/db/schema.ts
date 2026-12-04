import { pgTable, serial, text, integer, boolean, timestamp, real } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  handle: text("handle").notNull().unique(),
  name: text("name").notNull(),
  code: text("code").notNull().unique(),
  color: text("color").notNull().default("#c9f24f"),
  city: text("city").notNull().default(""),
  country: text("country").notNull().default(""),
  region: text("region").notNull().default(""),
  ip: text("ip").notNull().default(""),
  online: boolean("online").notNull().default(false),
  lastSeen: timestamp("last_seen").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const communities = pgTable("communities", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  topic: text("topic").notNull().default(""),
  fixtureId: text("fixture_id"),
  description: text("description").notNull().default(""),
  live: boolean("live").notNull().default(false),
  streamSrc: text("stream_src"),
  createdBy: integer("created_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const communityMembers = pgTable("community_members", {
  id: serial("id").primaryKey(),
  communityId: integer("community_id").notNull(),
  userId: integer("user_id").notNull(),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  scope: text("scope").notNull(), // community | dm
  channel: text("channel").notNull(), // community id or dm thread id
  authorId: integer("author_id"),
  authorName: text("author_name").notNull(),
  authorColor: text("author_color").notNull().default("#c9f24f"),
  kind: text("kind").notNull().default("text"), // text | system | bot
  body: text("body").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const dmThreads = pgTable("dm_threads", {
  id: serial("id").primaryKey(),
  aId: integer("a_id").notNull(),
  bId: integer("b_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const slips = pgTable("slips", {
  id: serial("id").primaryKey(),
  code: text("code").notNull(),
  owner: text("owner").notNull().default("you"),
  stake: real("stake").notNull().default(0),
  totalOdds: real("total_odds").notNull().default(0),
  confidence: integer("confidence").notNull().default(0),
  status: text("status").notNull().default("tracking"), // tracking | live | won | lost | cut
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const slipLegs = pgTable("slip_legs", {
  id: serial("id").primaryKey(),
  slipId: integer("slip_id").notNull(),
  fixtureId: text("fixture_id").notNull(),
  match: text("match").notNull(),
  market: text("market").notNull(),
  pick: text("pick").notNull(),
  odds: real("odds").notNull(),
  status: text("status").notNull().default("pending"), // pending | live | won | lost
});

export const botJobs = pgTable("bot_jobs", {
  id: serial("id").primaryKey(),
  agent: text("agent").notNull(),
  kind: text("kind").notNull(),
  label: text("label").notNull(),
  status: text("status").notNull().default("done"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const telemetry = pgTable("telemetry", {
  id: serial("id").primaryKey(),
  handle: text("handle").notNull().default("guest"),
  ip: text("ip").notNull().default(""),
  city: text("city").notNull().default(""),
  country: text("country").notNull().default(""),
  region: text("region").notNull().default(""),
  path: text("path").notNull().default("/"),
  ua: text("ua").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});