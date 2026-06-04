import { pgTable, text, serial, timestamp, integer, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const loadsTable = pgTable("loads", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  originCity: text("origin_city").notNull(),
  originState: text("origin_state").notNull(),
  destinationCity: text("destination_city").notNull(),
  destinationState: text("destination_state").notNull(),
  pickupDate: text("pickup_date").notNull(),
  deliveryDate: text("delivery_date"),
  equipmentType: text("equipment_type").notNull().default("dry_van"),
  weight: real("weight"),
  rate: real("rate").notNull(),
  loadedMiles: real("loaded_miles"),
  deadheadMiles: real("deadhead_miles"),
  brokerName: text("broker_name"),
  brokerEmail: text("broker_email"),
  brokerPhone: text("broker_phone"),
  commodity: text("commodity"),
  appointmentType: text("appointment_type"),
  status: text("status").notNull().default("found"),
  score: integer("score"),
  driverId: integer("driver_id"),
  notes: text("notes"),
  driverConfirmStatus: text("driver_confirm_status"),
  driverRespondedAt: timestamp("driver_responded_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertLoadSchema = createInsertSchema(loadsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertLoad = z.infer<typeof insertLoadSchema>;
export type Load = typeof loadsTable.$inferSelect;
