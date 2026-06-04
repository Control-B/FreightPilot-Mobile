import { pgTable, text, serial, timestamp, integer } from "drizzle-orm/pg-core";

export const notificationsTable = pgTable("notifications", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull(),
  loadId: integer("load_id").notNull(),
  driverId: integer("driver_id").notNull(),
  channel: text("channel").notNull(),
  templateType: text("template_type").notNull(),
  subject: text("subject"),
  content: text("content").notNull(),
  status: text("status").notNull().default("queued"),
  token: text("token").notNull().unique(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  respondedAt: timestamp("responded_at", { withTimezone: true }),
  response: text("response"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Notification = typeof notificationsTable.$inferSelect;
export type InsertNotification = typeof notificationsTable.$inferInsert;
