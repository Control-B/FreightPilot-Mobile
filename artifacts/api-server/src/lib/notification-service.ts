import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import {
  db,
  notificationsTable,
  notificationSettingsTable,
  loadsTable,
  driversTable,
} from "@workspace/db";
import { logger } from "./logger";

const DEFAULT_TEMPLATES: Record<string, string> = {
  booked_sms:
    "Hi {driverName}, you've been booked: {origin} → {dest} on {pickupDate}. Rate: ${rate} ({ratePerMile}). Broker: {brokerName} {brokerContact}. Confirm: {confirmUrl}",
  booked_email_subject:
    "Load Booking Confirmation — {origin} → {dest}",
  booked_email_body: `Dear {driverName},

You have been booked on the following load:

  Route:     {origin} → {dest}
  Pickup:    {pickupDate}
  Rate:      ${"{rate}"} ({ratePerMile})
  Equipment: {equipmentType}
  Weight:    {weight}
  Broker:    {brokerName}
  Contact:   {brokerContact}

Please confirm your availability using the link below:
  {confirmUrl}

If you have any issues, select "Issue — call me" and your dispatcher will follow up immediately.

FreightPilot Dispatch`,
  in_transit_sms:
    "Check-in: Load {origin} → {dest}. On schedule? Confirm: {confirmUrl}",
  in_transit_email_subject:
    "Check-In Request — {origin} → {dest}",
  in_transit_email_body: `Hi {driverName},

Quick check-in for your load {origin} → {dest}.

Are you on schedule? Please confirm your status:
  {confirmUrl}

FreightPilot Dispatch`,
  delivered_sms:
    "Great work, {driverName}! Load {origin} → {dest} has been marked delivered. Rate: ${rate}. Thanks!",
  delivered_email_subject:
    "Delivery Confirmed — {origin} → {dest}",
  delivered_email_body: `Hi {driverName},

Load {origin} → {dest} has been marked as delivered. Rate: ${"{rate}"}.

Thank you for your great work!

FreightPilot Dispatch`,
};

function substituteVars(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? `{${key}}`);
}

function getConfirmUrl(token: string): string {
  const domain = process.env.REPLIT_DOMAINS?.split(",")[0];
  const base = domain ? `https://${domain}` : "http://localhost:80";
  return `${base}/confirm/${token}`;
}

async function getSettings(workspaceId: number) {
  const [settings] = await db
    .select()
    .from(notificationSettingsTable)
    .where(eq(notificationSettingsTable.workspaceId, workspaceId))
    .limit(1);
  return settings ?? null;
}

export async function triggerNotificationForLoad(
  loadId: number,
  workspaceId: number,
  eventType: "booked" | "in_transit" | "delivered"
): Promise<void> {
  try {
    const settings = await getSettings(workspaceId);

    const enabledEvents: string[] = settings?.enabledEvents ?? ["booked"];
    if (!enabledEvents.includes(eventType)) return;

    const enabledChannels: string[] = settings?.enabledChannels ?? ["sms", "email"];
    if (!enabledChannels.length) return;

    const [load] = await db
      .select()
      .from(loadsTable)
      .where(eq(loadsTable.id, loadId))
      .limit(1);
    if (!load || !load.driverId) return;

    const [driver] = await db
      .select()
      .from(driversTable)
      .where(eq(driversTable.id, load.driverId))
      .limit(1);
    if (!driver) return;

    const customTemplates = (settings?.templates as Record<string, string>) ?? {};
    const templates = { ...DEFAULT_TEMPLATES, ...customTemplates };

    const ratePerMile =
      load.loadedMiles && load.loadedMiles > 0
        ? `$${(load.rate / load.loadedMiles).toFixed(2)}/mi`
        : "N/A";

    for (const channel of enabledChannels) {
      const token = randomUUID().replace(/-/g, "");
      const confirmUrl = getConfirmUrl(token);

      const vars: Record<string, string> = {
        driverName: driver.name,
        origin: `${load.originCity}, ${load.originState}`,
        dest: `${load.destinationCity}, ${load.destinationState}`,
        pickupDate: load.pickupDate,
        rate: load.rate.toLocaleString(),
        ratePerMile,
        equipmentType: load.equipmentType.replace(/_/g, " "),
        weight: load.weight ? `${load.weight.toLocaleString()} lbs` : "TBD",
        brokerName: load.brokerName ?? "Unknown Broker",
        brokerPhone: load.brokerPhone ?? "",
        brokerEmail: load.brokerEmail ?? "",
        brokerContact: [load.brokerPhone, load.brokerEmail].filter(Boolean).join(" / ") || "contact dispatcher",
        confirmUrl,
      };

      let subject: string | null = null;
      let content: string;

      if (channel === "sms") {
        const tmplKey = `${eventType}_sms`;
        content = substituteVars(
          templates[tmplKey] ?? DEFAULT_TEMPLATES[tmplKey] ?? DEFAULT_TEMPLATES.booked_sms,
          vars
        );
      } else {
        const subjectKey = `${eventType}_email_subject`;
        const bodyKey = `${eventType}_email_body`;
        subject = substituteVars(
          templates[subjectKey] ?? DEFAULT_TEMPLATES[subjectKey] ?? DEFAULT_TEMPLATES.booked_email_subject,
          vars
        );
        content = substituteVars(
          templates[bodyKey] ?? DEFAULT_TEMPLATES[bodyKey] ?? DEFAULT_TEMPLATES.booked_email_body,
          vars
        );
      }

      const [notification] = await db
        .insert(notificationsTable)
        .values({
          workspaceId,
          loadId,
          driverId: driver.id,
          channel,
          templateType: eventType,
          subject,
          content,
          status: "queued",
          token,
        })
        .returning();

      await db
        .update(notificationsTable)
        .set({ status: "sent", sentAt: new Date() })
        .where(eq(notificationsTable.id, notification.id));

      logger.info(
        { loadId, driverId: driver.id, channel, templateType: eventType, token },
        "Notification sent (mock)"
      );
    }
  } catch (err) {
    logger.error({ err, loadId, eventType }, "triggerNotificationForLoad error");
  }
}

export { DEFAULT_TEMPLATES };
