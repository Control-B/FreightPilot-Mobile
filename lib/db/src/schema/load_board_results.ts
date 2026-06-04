import { pgTable, text, serial, timestamp, integer, real, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const loadBoardResultsTable = pgTable("load_board_results", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  externalId: text("external_id").notNull(),
  originCity: text("origin_city").notNull(),
  originState: text("origin_state").notNull(),
  destinationCity: text("destination_city").notNull(),
  destinationState: text("destination_state").notNull(),
  pickupDate: text("pickup_date").notNull(),
  deliveryDate: text("delivery_date"),
  equipmentType: text("equipment_type").notNull(),
  weight: real("weight"),
  rate: real("rate").notNull(),
  loadedMiles: real("loaded_miles"),
  deadheadMiles: real("deadhead_miles"),
  brokerName: text("broker_name"),
  commodity: text("commodity"),
  matchedDriverId: integer("matched_driver_id"),
  matchedDriverName: text("matched_driver_name"),
  matchScore: integer("match_score"),
  status: text("status").notNull().default("new"),
  promotedLoadId: integer("promoted_load_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (t) => [
  unique("load_board_results_workspace_external_uniq").on(t.workspaceId, t.externalId),
]);

export const insertLoadBoardResultSchema = createInsertSchema(loadBoardResultsTable).omit({
  id: true, createdAt: true, updatedAt: true,
});
export type InsertLoadBoardResult = z.infer<typeof insertLoadBoardResultSchema>;
export type LoadBoardResult = typeof loadBoardResultsTable.$inferSelect;
