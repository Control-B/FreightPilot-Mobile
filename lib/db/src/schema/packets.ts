import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const brokerPacketsTable = pgTable("broker_packets", {
  id: serial("id").primaryKey(),
  driverId: integer("driver_id").notNull(),
  workspaceId: integer("workspace_id").notNull(),
  companyName: text("company_name").notNull(),
  mcNumber: text("mc_number"),
  dotNumber: text("dot_number"),
  ein: text("ein"),
  address: text("address"),
  phone: text("phone"),
  email: text("email"),
  insuranceInfo: text("insurance_info"),
  brokerName: text("broker_name"),
  signedAt: text("signed_at"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertBrokerPacketSchema = createInsertSchema(brokerPacketsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertBrokerPacket = z.infer<typeof insertBrokerPacketSchema>;
export type BrokerPacket = typeof brokerPacketsTable.$inferSelect;
