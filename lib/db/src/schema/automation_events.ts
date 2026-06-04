import { pgTable, text, serial, timestamp, integer, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const automationEventsTable = pgTable("automation_events", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  ruleId: integer("rule_id").notNull(),
  ruleName: text("rule_name").notNull(),
  loadBoardResultId: integer("load_board_result_id"),
  loadId: integer("load_id"),
  driverId: integer("driver_id"),
  driverName: text("driver_name"),
  lane: text("lane").notNull(),
  rate: real("rate").notNull(),
  counterRate: real("counter_rate"),
  actionTaken: text("action_taken").notNull(),
  result: text("result").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAutomationEventSchema = createInsertSchema(automationEventsTable).omit({ id: true, createdAt: true });
export type InsertAutomationEvent = z.infer<typeof insertAutomationEventSchema>;
export type AutomationEvent = typeof automationEventsTable.$inferSelect;
