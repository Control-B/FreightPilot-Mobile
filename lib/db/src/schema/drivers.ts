import { pgTable, text, serial, timestamp, integer, real, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const driversTable = pgTable("drivers", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  email: text("email").notNull(),
  mcNumber: text("mc_number"),
  dotNumber: text("dot_number"),
  equipmentType: text("equipment_type").notNull().default("dry_van"),
  homeBaseCity: text("home_base_city").notNull(),
  homeBaseState: text("home_base_state").notNull(),
  currentLocation: text("current_location"),
  availableDate: text("available_date"),
  preferredLanes: text("preferred_lanes"),
  avoidedLanes: text("avoided_lanes"),
  minimumRpm: real("minimum_rpm"),
  maxWeight: real("max_weight"),
  hazmatEndorsement: boolean("hazmat_endorsement").notNull().default(false),
  tankerEndorsement: boolean("tanker_endorsement").notNull().default(false),
  teamDriver: boolean("team_driver").notNull().default(false),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertDriverSchema = createInsertSchema(driversTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertDriver = z.infer<typeof insertDriverSchema>;
export type Driver = typeof driversTable.$inferSelect;
