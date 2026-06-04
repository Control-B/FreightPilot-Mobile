import { pgTable, text, serial, timestamp, integer, real, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const loadBoardConfigsTable = pgTable("load_board_configs", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull().unique(),
  equipmentTypes: text("equipment_types").array().notNull().default([]),
  originStates: text("origin_states").array().notNull().default([]),
  destinationStates: text("destination_states").array().notNull().default([]),
  minRpm: real("min_rpm").notNull().default(1.5),
  maxDeadheadMiles: real("max_deadhead_miles").notNull().default(150),
  pollIntervalMinutes: integer("poll_interval_minutes").notNull().default(10),
  active: boolean("active").notNull().default(true),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  loadsFoundLastRun: integer("loads_found_last_run").notNull().default(0),
  highScoreMatchesLastRun: integer("high_score_matches_last_run").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertLoadBoardConfigSchema = createInsertSchema(loadBoardConfigsTable).omit({
  id: true, createdAt: true, updatedAt: true, lastRunAt: true,
  loadsFoundLastRun: true, highScoreMatchesLastRun: true,
});
export type InsertLoadBoardConfig = z.infer<typeof insertLoadBoardConfigSchema>;
export type LoadBoardConfig = typeof loadBoardConfigsTable.$inferSelect;
