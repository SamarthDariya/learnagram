import {
  bigint,
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";
import type { Block, Post, PostStatus, QuickCheck, Source, TemplateSlot } from "@/content/types";

/*
 * Schema changes go through Drizzle migrations only (`npm run db:generate`).
 * See CLAUDE.md → Portability rules.
 */

// ─────────────── Auth.js tables (shape required by @auth/drizzle-adapter) ───────────────

export const users = pgTable("users", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("email_verified", { mode: "date" }),
  image: text("image"),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
});

export const accounts = pgTable(
  "accounts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

// ─────────────── Learning state (synced from the client) ───────────────

/** One row per user: onboarding answers and settings. */
export const userSettings = pgTable("user_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  onboarded: boolean("onboarded").notNull().default(false),
  /** a track id from src/content/topics.ts: "se", "jee", "finance" or "ai" */
  track: text("track").notNull().default("se"),
  level: smallint("level").notNull().default(1),
  /** concepts per day; null = no limit */
  dailyGoal: smallint("daily_goal"),
  interests: jsonb("interests").$type<string[]>().notNull().default([]),
  /** epoch ms of the last settings change, used for last-write-wins merging */
  changedAt: bigint("changed_at", { mode: "number" }).notNull().default(0),
  /** epoch ms of the last "Reset progress"; older data from any device is ignored */
  resetAt: bigint("reset_at", { mode: "number" }).notNull().default(0),
});

/**
 * One row per (user, concept): the user's relationship with a concept.
 * This is the table the recommendation engine and spaced repetition will query.
 * Timestamps are epoch ms (numbers) so they match the client state 1:1.
 */
export const userConcepts = pgTable(
  "user_concepts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    conceptId: text("concept_id").notNull(),
    firstSeen: bigint("first_seen", { mode: "number" }),
    lastSeen: bigint("last_seen", { mode: "number" }),
    timesSeen: integer("times_seen").notNull().default(0),
    /** spaced repetition box (0 = struggling) */
    box: smallint("box").notNull().default(0),
    due: bigint("due", { mode: "number" }),
    lastCorrect: boolean("last_correct"),
    /** last change to the progress fields above (epoch ms) */
    updatedAt: bigint("updated_at", { mode: "number" }),
    bookmarked: boolean("bookmarked").notNull().default(false),
    bookmarkChangedAt: bigint("bookmark_changed_at", { mode: "number" }).notNull().default(0),
    known: boolean("known").notNull().default(false),
    knownChangedAt: bigint("known_changed_at", { mode: "number" }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.conceptId] }), index("user_concepts_due_idx").on(t.userId, t.due)],
);

/** Which concepts a user learned on which local day; drives streaks and daily goals. */
export const learningDays = pgTable(
  "learning_days",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** local date YYYY-MM-DD as seen by the user's device */
    day: text("day").notNull(),
    conceptId: text("concept_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day, t.conceptId] })],
);

// ─────────────── Usage tracking (PRD §23 metrics) ───────────────

/**
 * Append-only product events. Anonymous users are tracked by a random device id;
 * once they sign in, user_id is filled as well so funnels can join the two.
 */
export const events = pgTable(
  "events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    /** client-generated id; resent events are ignored */
    eventId: text("event_id").notNull().unique(),
    anonId: text("anon_id").notNull(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    sessionId: text("session_id").notNull(),
    type: text("type").notNull(),
    conceptId: text("concept_id"),
    props: jsonb("props").$type<Record<string, unknown>>(),
    /** time on the client */
    clientTs: timestamp("client_ts", { mode: "date", withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("events_anon_ts_idx").on(t.anonId, t.clientTs),
    index("events_type_ts_idx").on(t.type, t.clientTs),
    index("events_user_idx").on(t.userId),
  ],
);

// ─────────────── Rate limiting ───────────────

/**
 * Fixed-window request counters (src/lib/server/rateLimit.ts). Kept in Postgres rather than
 * a host-specific store such as Vercel KV, so it works the same on AWS.
 */
export const rateLimits = pgTable(
  "rate_limits",
  {
    /** e.g. "events:ip:<hash of the IP>" or "sync:user:<id>" */
    key: text("key").notNull(),
    /** epoch ms when the window started */
    windowStart: bigint("window_start", { mode: "number" }).notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })],
);

// ─────────────── Content (#11) ───────────────
// Posts live here, not in code: the Creator Studio and bulk import write them, and the app
// reads them through src/lib/server/content.ts. Shapes match src/content/types.ts.

export const creators = pgTable("creators", {
  id: text("id").primaryKey(),
  handle: text("handle").notNull().unique(),
  name: text("name").notNull(),
  bio: text("bio").notNull().default(""),
  /** official = the LearnAgram team */
  kind: text("kind").$type<"official" | "creator">().notNull(),
  verified: boolean("verified").notNull().default(false),
  avatarUrl: text("avatar_url"),
  /** the account that manages this creator (creators come later, #12) */
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
});

/** Post formats. Built-in ones are kept in step with src/content/templates.ts by the seed. */
export const postTemplates = pgTable("post_templates", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  plural: text("plural").notNull(),
  emoji: text("emoji").notNull(),
  coverHint: text("cover_hint").notNull(),
  slots: jsonb("slots").$type<TemplateSlot[]>().notNull(),
  requiresSource: boolean("requires_source").notNull().default(false),
  builtIn: boolean("built_in").notNull().default(false),
  /** who made a custom format (later) */
  creatorId: text("creator_id").references(() => creators.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
});

export const concepts = pgTable("concepts", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  topic: text("topic").notNull(),
  prerequisites: text("prerequisites").array().notNull().default([]),
  related: text("related").array().notNull().default([]),
  /** set when made in the Studio: the content files never replace it (a file concept with the same id is a clash) */
  studioCreatedAt: timestamp("studio_created_at", { mode: "date", withTimezone: true }),
  /** the import series that created it (#65); only that series' batches may list it again */
  importSeries: text("import_series"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
});

export const posts = pgTable(
  "posts",
  {
    /** never changes once published: users' saves and progress refer to it */
    id: text("id").primaryKey(),
    conceptId: text("concept_id")
      .notNull()
      .references(() => concepts.id),
    creatorId: text("creator_id")
      .notNull()
      .references(() => creators.id),
    templateId: text("template_id")
      .notNull()
      .references(() => postTemplates.id),
    status: text("status").$type<PostStatus>().notNull().default("draft"),
    version: integer("version").notNull().default(1),
    difficulty: smallint("difficulty").notNull(),
    hook: text("hook").notNull(),
    summary: text("summary").notNull(),
    takeaway: text("takeaway").notNull(),
    question: jsonb("question").$type<QuickCheck>(),
    deeper: text("deeper"),
    blocks: jsonb("blocks").$type<Block[]>().notNull(),
    source: jsonb("source").$type<Source>(),
    /** not used yet: imports (#26) match posts by id; kept for a future source-system id */
    externalId: text("external_id").unique(),
    /** set by every Studio write: from then on the post belongs to the Studio and the content files no longer change it */
    studioEditedAt: timestamp("studio_edited_at", { mode: "date", withTimezone: true }),
    /** set by bulk import (#26); a later import updates the draft only if nobody edited it in the Studio since */
    importedAt: timestamp("imported_at", { mode: "date", withTimezone: true }),
    /** the import series that owns it (#65): another series' batch can't update it */
    importSeries: text("import_series"),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
    publishedAt: timestamp("published_at", { mode: "date", withTimezone: true }),
  },
  (t) => [index("posts_status_idx").on(t.status), index("posts_concept_idx").on(t.conceptId), index("posts_creator_idx").on(t.creatorId)],
);

/** A snapshot of every published version, for history, restore and matching mistake reports. */
export const postVersions = pgTable(
  "post_versions",
  {
    postId: text("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    snapshot: jsonb("snapshot").$type<Post>().notNull(),
    /** user who published it; null for the seed */
    publishedBy: text("published_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.version] })],
);

/**
 * Learning paths made by bulk import (a batch's "paths"): an ordered list of post ids.
 * The paths in src/content/topics.ts stay in the code; these are laid next to them.
 * Only published posts in a path are served or counted; a path with none isn't shown.
 */
export const paths = pgTable("paths", {
  id: text("id").primaryKey(),
  creatorId: text("creator_id")
    .notNull()
    .references(() => creators.id),
  name: text("name").notNull(),
  topic: text("topic").notNull(),
  description: text("description").notNull(),
  postIds: text("post_ids").array().notNull().default([]),
  /** the import series that owns it (#65): another series' batch can't replace it */
  importSeries: text("import_series"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
});
