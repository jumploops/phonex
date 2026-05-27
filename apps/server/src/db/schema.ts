import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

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
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  summaryJson: jsonb("summary_json"),
});

export type ProfileRow = typeof profiles.$inferSelect;
export type PracticeSessionRow = typeof practiceSessions.$inferSelect;
