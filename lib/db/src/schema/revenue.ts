import { pgTable, text, serial, timestamp, integer, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const revenueRecordsTable = pgTable("revenue_records", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  loadId: integer("load_id").notNull(),
  driverId: integer("driver_id"),
  grossRevenue: real("gross_revenue").notNull(),
  dispatchFee: real("dispatch_fee").notNull(),
  netRevenue: real("net_revenue").notNull(),
  loadedMiles: real("loaded_miles"),
  ratePerMile: real("rate_per_mile"),
  weekEnding: text("week_ending").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertRevenueRecordSchema = createInsertSchema(revenueRecordsTable).omit({ id: true, createdAt: true });
export type InsertRevenueRecord = z.infer<typeof insertRevenueRecordSchema>;
export type RevenueRecord = typeof revenueRecordsTable.$inferSelect;
