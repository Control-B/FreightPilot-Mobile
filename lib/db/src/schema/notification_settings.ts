import { pgTable, serial, timestamp, integer, text, jsonb } from "drizzle-orm/pg-core";

export const notificationSettingsTable = pgTable("notification_settings", {
  id: serial("id").primaryKey(),
  workspaceId: integer("workspace_id").notNull().unique(),
  enabledChannels: text("enabled_channels").array().notNull().default(["sms", "email"]),
  enabledEvents: text("enabled_events").array().notNull().default(["booked"]),
  templates: jsonb("templates").$type<Record<string, string>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export type NotificationSettings = typeof notificationSettingsTable.$inferSelect;
export type InsertNotificationSettings = typeof notificationSettingsTable.$inferInsert;
