import { pgTable, text, serial, timestamp, integer, real, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const outreachRulesTable = pgTable("outreach_rules", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  name: text("name").notNull(),
  minScore: integer("min_score").notNull().default(75),
  minRpm: real("min_rpm").notNull().default(2.00),
  equipmentTypes: text("equipment_types").array().notNull().default([]),
  autoSend: boolean("auto_send").notNull().default(false),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertOutreachRuleSchema = createInsertSchema(outreachRulesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertOutreachRule = z.infer<typeof insertOutreachRuleSchema>;
export type OutreachRule = typeof outreachRulesTable.$inferSelect;
