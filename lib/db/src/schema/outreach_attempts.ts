import { pgTable, text, serial, timestamp, integer, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const outreachAttemptsTable = pgTable("outreach_attempts", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  ruleId: integer("rule_id"),
  loadBoardResultId: integer("load_board_result_id"),
  loadId: integer("load_id"),
  lane: text("lane").notNull(),
  brokerName: text("broker_name"),
  rate: real("rate").notNull(),
  counterRate: real("counter_rate").notNull(),
  counterRpm: real("counter_rpm"),
  equipmentType: text("equipment_type"),
  matchScore: integer("match_score"),
  draftSubject: text("draft_subject"),
  draftContent: text("draft_content").notNull(),
  status: text("status").notNull().default("draft"),
  simulatedReply: text("simulated_reply"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  repliedAt: timestamp("replied_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertOutreachAttemptSchema = createInsertSchema(outreachAttemptsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertOutreachAttempt = z.infer<typeof insertOutreachAttemptSchema>;
export type OutreachAttempt = typeof outreachAttemptsTable.$inferSelect;
