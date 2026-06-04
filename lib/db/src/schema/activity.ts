import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const activityItemsTable = pgTable("activity_items", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  type: text("type").notNull(),
  description: text("description").notNull(),
  loadId: integer("load_id"),
  driverId: integer("driver_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertActivityItemSchema = createInsertSchema(activityItemsTable).omit({ id: true, createdAt: true });
export type InsertActivityItem = z.infer<typeof insertActivityItemSchema>;
export type ActivityItem = typeof activityItemsTable.$inferSelect;
