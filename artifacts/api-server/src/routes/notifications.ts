import { Router } from "express";
import { eq, and, desc } from "drizzle-orm";
import {
  db,
  notificationsTable,
  notificationSettingsTable,
  loadsTable,
} from "@workspace/db";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";
import { triggerNotificationForLoad } from "../lib/notification-service";

const router = Router();

router.get("/notifications", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    let notifications = await db
      .select()
      .from(notificationsTable)
      .where(eq(notificationsTable.workspaceId, workspaceId))
      .orderBy(desc(notificationsTable.createdAt))
      .limit(500);

    if (req.query.loadId) {
      notifications = notifications.filter(
        (n) => n.loadId === Number(req.query.loadId)
      );
    }
    if (req.query.driverId) {
      notifications = notifications.filter(
        (n) => n.driverId === Number(req.query.driverId)
      );
    }
    if (req.query.status) {
      notifications = notifications.filter(
        (n) => n.status === req.query.status
      );
    }

    return res.json(notifications);
  } catch (err) {
    req.log.error({ err }, "ListNotifications error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

const DEFAULT_SETTINGS = {
  id: 0,
  workspaceId: 0,
  enabledChannels: ["sms", "email"],
  enabledEvents: ["booked"],
  templates: {},
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

router.get("/notifications/settings", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json(DEFAULT_SETTINGS);

    const [settings] = await db
      .select()
      .from(notificationSettingsTable)
      .where(eq(notificationSettingsTable.workspaceId, workspaceId))
      .limit(1);

    return res.json(settings ?? { ...DEFAULT_SETTINGS, workspaceId });
  } catch (err) {
    req.log.error({ err }, "GetNotificationSettings error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/notifications/settings", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId)
      return res.status(400).json({ error: "No workspace found" });

    const { enabledChannels, enabledEvents, templates } = req.body;
    const update: Record<string, unknown> = {};
    if (enabledChannels !== undefined) update.enabledChannels = enabledChannels;
    if (enabledEvents !== undefined) update.enabledEvents = enabledEvents;
    if (templates !== undefined) update.templates = templates;

    const [existing] = await db
      .select()
      .from(notificationSettingsTable)
      .where(eq(notificationSettingsTable.workspaceId, workspaceId))
      .limit(1);

    let settings;
    if (existing) {
      [settings] = await db
        .update(notificationSettingsTable)
        .set(update)
        .where(eq(notificationSettingsTable.workspaceId, workspaceId))
        .returning();
    } else {
      [settings] = await db
        .insert(notificationSettingsTable)
        .values({ workspaceId, ...update })
        .returning();
    }

    return res.json(settings);
  } catch (err) {
    req.log.error({ err }, "UpdateNotificationSettings error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/notifications/settings", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId)
      return res.status(400).json({ error: "No workspace found" });

    const { enabledChannels, enabledEvents, templates } = req.body;
    const update: Record<string, unknown> = {};
    if (enabledChannels !== undefined) update.enabledChannels = enabledChannels;
    if (enabledEvents !== undefined) update.enabledEvents = enabledEvents;
    if (templates !== undefined) update.templates = templates;

    const [existing] = await db
      .select()
      .from(notificationSettingsTable)
      .where(eq(notificationSettingsTable.workspaceId, workspaceId))
      .limit(1);

    let settings;
    if (existing) {
      [settings] = await db
        .update(notificationSettingsTable)
        .set(update)
        .where(eq(notificationSettingsTable.workspaceId, workspaceId))
        .returning();
    } else {
      [settings] = await db
        .insert(notificationSettingsTable)
        .values({ workspaceId, ...update })
        .returning();
    }

    return res.json(settings);
  } catch (err) {
    req.log.error({ err }, "CreateNotificationSettings error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post(
  "/notifications/resend/:id",
  requireAuth,
  async (req: any, res) => {
    try {
      const workspaceId = await getWorkspaceId(req.userId);
      if (!workspaceId)
        return res.status(400).json({ error: "No workspace found" });

      const [notification] = await db
        .select()
        .from(notificationsTable)
        .where(
          and(
            eq(notificationsTable.id, Number(req.params.id)),
            eq(notificationsTable.workspaceId, workspaceId)
          )
        )
        .limit(1);

      if (!notification)
        return res.status(404).json({ error: "Notification not found" });

      await triggerNotificationForLoad(
        notification.loadId,
        workspaceId,
        notification.templateType as "booked" | "in_transit" | "delivered"
      );

      return res.json({ message: "Notification resent" });
    } catch (err) {
      req.log.error({ err }, "ResendNotification error");
      return res.status(500).json({ error: "Internal server error" });
    }
  }
);

router.post("/notify/confirm/:token", async (req: any, res) => {
  try {
    const { token } = req.params;
    const { response } = req.body;

    if (!["confirmed", "issue"].includes(response)) {
      return res
        .status(400)
        .json({ error: "Invalid response. Must be 'confirmed' or 'issue'." });
    }

    const [notification] = await db
      .select()
      .from(notificationsTable)
      .where(eq(notificationsTable.token, token))
      .limit(1);

    if (!notification)
      return res
        .status(404)
        .json({ error: "Invalid or expired confirmation link." });

    if (notification.response) {
      return res.json({
        message: "Already responded",
        response: notification.response,
        loadId: notification.loadId,
      });
    }

    const now = new Date();

    await db
      .update(notificationsTable)
      .set({
        status: response as string,
        respondedAt: now,
        response: response as string,
      })
      .where(eq(notificationsTable.id, notification.id));

    await db
      .update(loadsTable)
      .set({
        driverConfirmStatus: response as string,
        driverRespondedAt: now,
      })
      .where(eq(loadsTable.id, notification.loadId));

    return res.json({
      message: "Response recorded",
      response,
      loadId: notification.loadId,
    });
  } catch (err) {
    req.log?.error
      ? req.log.error({ err }, "ConfirmNotification error")
      : console.error("ConfirmNotification error", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
