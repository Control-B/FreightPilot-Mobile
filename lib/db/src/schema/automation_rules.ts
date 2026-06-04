import { pgTable, text, serial, timestamp, integer, real, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const automationRulesTable = pgTable("automation_rules", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  driverId: integer("driver_id"),
  name: text("name").notNull(),
  minRpm: real("min_rpm").notNull().default(2.5),
  maxDeadheadMiles: real("max_deadhead_miles"),
  equipmentTypes: text("equipment_types").array().notNull().default([]),
  originStates: text("origin_states").array().notNull().default([]),
  destinationStates: text("destination_states").array().notNull().default([]),
  brokerWhitelist: text("broker_whitelist").array().notNull().default([]),
  brokerBlacklist: text("broker_blacklist").array().notNull().default([]),
  action: text("action").notNull().default("auto_counter"),
  counterRpmTarget: real("counter_rpm_target"),
  active: boolean("active").notNull().default(true),
  dryRun: boolean("dry_run").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertAutomationRuleSchema = createInsertSchema(automationRulesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertAutomationRule = z.infer<typeof insertAutomationRuleSchema>;
export type AutomationRule = typeof automationRulesTable.$inferSelect;
