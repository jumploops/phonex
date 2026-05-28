import type { AudioAssetKind, WordPlan } from "@phonex/shared/phonics";
import { boolean, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const profiles = pgTable("profiles", {
  id: text("id").primaryKey(),
  label: text("label").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const practiceSessions = pgTable("practice_sessions", {
  id: text("id").primaryKey(),
  profileId: text("profile_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  status: text("status").notNull(),
  mode: text("mode").notNull(),
  realtimeCallId: text("realtime_call_id"),
  stateRevision: integer("state_revision").notNull().default(0),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  summaryJson: jsonb("summary_json"),
});

export const words = pgTable("words", {
  id: text("id").primaryKey(),
  text: text("text").notNull().unique(),
  level: text("level").notNull(),
  source: text("source").notNull(),
  decodable: boolean("decodable").notNull(),
  wordPlanJson: jsonb("word_plan_json").$type<WordPlan>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const activities = pgTable("activities", {
  id: text("id").primaryKey(),
  sessionId: text("session_id")
    .notNull()
    .references(() => practiceSessions.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  status: text("status").notNull(),
  phase: text("phase").notNull(),
  sequenceIndex: integer("sequence_index").notNull(),
  wordId: text("word_id")
    .notNull()
    .references(() => words.id),
  wordPlanJson: jsonb("word_plan_json").$type<WordPlan>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const audioAssets = pgTable("audio_assets", {
  id: text("id").primaryKey(),
  cacheKey: text("cache_key").notNull().unique(),
  kind: text("kind").$type<AudioAssetKind>().notNull(),
  model: text("model").notNull(),
  voice: text("voice").notNull(),
  inputText: text("input_text").notNull(),
  instructions: text("instructions").notNull(),
  filePath: text("file_path").notNull(),
  mimeType: text("mime_type").notNull(),
  durationMs: integer("duration_ms"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const toolEvents = pgTable("tool_events", {
  id: text("id").primaryKey(),
  sessionId: text("session_id")
    .notNull()
    .references(() => practiceSessions.id, { onDelete: "cascade" }),
  realtimeCallId: text("realtime_call_id"),
  providerCallId: text("provider_call_id"),
  toolName: text("tool_name").notNull(),
  status: text("status").notNull(),
  argumentsJson: jsonb("arguments_json").notNull(),
  resultJson: jsonb("result_json"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export type ProfileRow = typeof profiles.$inferSelect;
export type PracticeSessionRow = typeof practiceSessions.$inferSelect;
export type WordRow = typeof words.$inferSelect;
export type ActivityRow = typeof activities.$inferSelect;
export type AudioAssetRow = typeof audioAssets.$inferSelect;
export type ToolEventRow = typeof toolEvents.$inferSelect;
