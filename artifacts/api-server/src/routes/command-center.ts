import { Router } from "express";
import {
  db,
  automationRulesTable,
  automationEventsTable,
  outreachAttemptsTable,
  notificationsTable,
  loadsTable,
  revenueRecordsTable,
  loadBoardConfigsTable,
  loadBoardResultsTable,
} from "@workspace/db";
import { eq, desc, and, count as sqlCount, gte, lt } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";

const router = Router();

// ── Summary ────────────────────────────────────────────────

router.get("/command-center/summary", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) {
      return res.json(emptyCommandCenterSummary());
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterdayStart = new Date(todayStart.getTime() - 86400000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000);

    // Separate: feed events (display, capped 50) vs all-time events (unbounded, for aggregation)
    const [
      rules, feedEventsRaw, allEventsRaw, outreach, notifications, loads, revenue, lbConfigRows, lbCountRows,
    ] = await Promise.all([
      db.select().from(automationRulesTable).where(eq(automationRulesTable.workspaceId, workspaceId)),
      // Feed: only recent 50 for display
      db.select().from(automationEventsTable)
        .where(eq(automationEventsTable.workspaceId, workspaceId))
        .orderBy(desc(automationEventsTable.createdAt))
        .limit(50),
      // Aggregation: all events since 7 days ago (no display cap — used for KPIs + daily stats)
      db.select({
        id: automationEventsTable.id,
        actionTaken: automationEventsTable.actionTaken,
        result: automationEventsTable.result,
        loadId: automationEventsTable.loadId,
        createdAt: automationEventsTable.createdAt,
      }).from(automationEventsTable)
        .where(and(
          eq(automationEventsTable.workspaceId, workspaceId),
          gte(automationEventsTable.createdAt, sevenDaysAgo),
        )),
      db.select().from(outreachAttemptsTable).where(eq(outreachAttemptsTable.workspaceId, workspaceId)),
      db.select().from(notificationsTable).where(eq(notificationsTable.workspaceId, workspaceId)),
      db.select().from(loadsTable).where(eq(loadsTable.workspaceId, workspaceId)),
      db.select().from(revenueRecordsTable).where(eq(revenueRecordsTable.workspaceId, workspaceId)),
      db.select().from(loadBoardConfigsTable).where(eq(loadBoardConfigsTable.workspaceId, workspaceId)).limit(1),
      db.select({ count: sqlCount() }).from(loadBoardResultsTable).where(eq(loadBoardResultsTable.workspaceId, workspaceId)),
    ]);
    const lbConfig = lbConfigRows[0] ?? null;
    const lbTotalResults = lbCountRows[0]?.count ?? 0;

    // KPIs — computed from unbounded today-scoped data (not capped feed)
    const autoBookedToday = allEventsRaw.filter(
      e => e.actionTaken === "auto_book" && e.result === "booked" && new Date(e.createdAt) >= todayStart
    ).length;
    const outreachSentToday = outreach.filter(
      o => o.sentAt && new Date(o.sentAt) >= todayStart
    ).length;
    const confirmationsReceived = notifications.filter(
      n => n.respondedAt && new Date(n.respondedAt) >= todayStart && n.response === "confirmed"
    ).length;
    const timeSavedMinutes = autoBookedToday * 15 + outreachSentToday * 10;

    // Build a set of load IDs that were auto-booked (for revenue correlation)
    const autoBookedLoadIds = new Set(
      allEventsRaw
        .filter(e => e.actionTaken === "auto_book" && e.result === "booked" && e.loadId != null)
        .map(e => e.loadId as number)
    );

    // Activity feed — unify events + outreach + notifications, sorted by date, top 50
    const feedEvents: ActivityEvent[] = [
      ...feedEventsRaw.map(e => ({
        id: `evt_${e.id}`,
        type: "auto_book" as const,
        title: e.result === "booked" ? "Load Auto-Booked" : e.actionTaken === "counter" ? "Counter Offer Sent" : "Rule Evaluated",
        description: `${e.ruleName} → ${e.lane} · $${Math.round(e.rate).toLocaleString()}`,
        loadId: e.loadId ?? null,
        driverId: e.driverId ?? null,
        ruleId: e.ruleId ?? null,
        lane: e.lane,
        result: e.result,
        createdAt: e.createdAt.toISOString(),
      })),
      ...outreach.filter(o => o.sentAt).map(o => ({
        id: `otr_${o.id}`,
        type: "outreach" as const,
        title: o.status === "replied" ? "Broker Replied" : "Outreach Email Sent",
        description: `${o.brokerName ?? "Broker"} · ${o.lane} · $${Math.round(o.counterRate).toLocaleString()}`,
        loadId: o.loadId ?? null,
        driverId: null,
        ruleId: o.ruleId ?? null,
        lane: o.lane,
        result: o.status,
        createdAt: (o.sentAt as Date).toISOString(),
      })),
      ...notifications.filter(n => n.sentAt).map(n => ({
        id: `ntf_${n.id}`,
        type: "notification" as const,
        title: n.response === "confirmed" ? "Driver Confirmed" : n.response === "issue" ? "Driver Reported Issue" : "Notification Sent",
        description: `Driver ID ${n.driverId} · ${n.templateType} · Load #${n.loadId}`,
        loadId: n.loadId,
        driverId: n.driverId,
        ruleId: null,
        lane: null,
        result: n.response ?? n.status,
        createdAt: (n.sentAt as Date).toISOString(),
      })),
    ]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 50);

    // Health
    const rulesActive = rules.filter(r => r.active).length;
    const rulesTotal = rules.length;
    const outreachQueueDepth = outreach.filter(o => o.status === "draft").length;
    const notificationsPending = notifications.filter(n => n.status === "queued" || n.status === "sent").length;
    const lastEvent = feedEventsRaw[0];
    const lastOutreachSent = outreach.filter(o => o.sentAt).sort((a, b) => new Date(b.sentAt!).getTime() - new Date(a.sentAt!).getTime())[0];
    const automationPaused = rulesTotal > 0 && rulesActive === 0;

    // Load board health (real telemetry from loadBoardConfigsTable)
    const lbStatus = lbConfig
      ? (lbConfig.active ? "active" : "paused")
      : "not_configured";
    const lbLastRunAt = lbConfig?.lastRunAt ? (lbConfig.lastRunAt as Date).toISOString() : null;
    const lbLoadsFoundLastRun = lbConfig?.loadsFoundLastRun ?? 0;
    const lbHighScoreMatchesLastRun = lbConfig?.highScoreMatchesLastRun ?? 0;

    // Daily summary — uses unbounded allEventsRaw for correct auto counts
    const buildDayStats = (dayStart: Date, dayEnd: Date) => {
      const dayAutoEvents = allEventsRaw.filter(e => {
        const d = new Date(e.createdAt);
        return d >= dayStart && d < dayEnd && e.actionTaken === "auto_book" && e.result === "booked";
      });
      const autoHandled = dayAutoEvents.length;
      // Manual = loads that progressed to a booked+ status in window minus auto-booked ones
      const dayAutoLoadIds = new Set(dayAutoEvents.map(e => e.loadId).filter(Boolean));
      const dayLoads = loads.filter(l => {
        if (!l.updatedAt) return false;
        const d = new Date(l.updatedAt);
        return d >= dayStart && d < dayEnd && ["booked", "dispatched", "in_transit", "delivered", "paid"].includes(l.status);
      });
      const manualHandled = Math.max(0, dayLoads.filter(l => !dayAutoLoadIds.has(l.id)).length);
      // Auto revenue: revenue records for loads that were auto-booked in any period
      const autoRevenue = revenue
        .filter(r => {
          const d = new Date(r.createdAt);
          return d >= dayStart && d < dayEnd && r.loadId != null && autoBookedLoadIds.has(r.loadId);
        })
        .reduce((s, r) => s + r.grossRevenue, 0);
      return { autoHandled, manualHandled, autoRevenue: Math.round(autoRevenue) };
    };

    const today = buildDayStats(todayStart, now);
    const yesterday = buildDayStats(yesterdayStart, todayStart);

    // Weekly bar chart (last 7 days)
    const weeklyBarChart: { date: string; autoHandled: number; manualHandled: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const dayStart = new Date(now.getTime() - (i + 1) * 86400000);
      const dayEnd = new Date(now.getTime() - i * 86400000);
      const stats = buildDayStats(dayStart, dayEnd);
      weeklyBarChart.push({ date: dayStart.toISOString().slice(0, 10), autoHandled: stats.autoHandled, manualHandled: stats.manualHandled });
    }

    return res.json({
      kpis: { autoBookedToday, outreachSentToday, confirmationsReceived, timeSavedMinutes },
      activityFeed: feedEvents,
      health: {
        rulesActive,
        rulesTotal,
        outreachQueueDepth,
        notificationsPending,
        lastAutomationEvent: lastEvent ? lastEvent.createdAt.toISOString() : null,
        lastOutreach: lastOutreachSent?.sentAt ? (lastOutreachSent.sentAt as Date).toISOString() : null,
        automationPaused,
        loadBoard: {
          status: lbStatus,
          lastRunAt: lbLastRunAt,
          loadsFoundLastRun: lbLoadsFoundLastRun,
          highScoreMatchesLastRun: lbHighScoreMatchesLastRun,
          totalResultsIngested: Number(lbTotalResults),
        },
      },
      dailySummary: { today, yesterday, weeklyBarChart },
    });
  } catch (err) {
    req.log.error({ err }, "GetCommandCenterSummary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Attention Items ────────────────────────────────────────

router.get("/command-center/attention-items", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    const now = new Date();
    const threshold24h = new Date(now.getTime() - 24 * 3600000);

    const [rules, loads, outreach, notifications] = await Promise.all([
      db.select().from(automationRulesTable).where(eq(automationRulesTable.workspaceId, workspaceId)),
      db.select().from(loadsTable).where(eq(loadsTable.workspaceId, workspaceId)),
      db.select().from(outreachAttemptsTable).where(eq(outreachAttemptsTable.workspaceId, workspaceId)),
      db.select().from(notificationsTable).where(eq(notificationsTable.workspaceId, workspaceId)),
    ]);

    const items: AttentionItem[] = [];

    // Low-score loads: RPM is below the minimum of all active automation rules
    const actionableStatuses = new Set(["found", "offered", "negotiating"]);
    const activeRules = rules.filter(r => r.active);
    const minRuleRpm = activeRules.length > 0 ? Math.min(...activeRules.map(r => r.minRpm)) : null;

    for (const load of loads) {
      if (!actionableStatuses.has(load.status)) continue;
      const rpm = load.loadedMiles && load.loadedMiles > 0 ? load.rate / load.loadedMiles : 0;
      // Surface loads that fall below all active rule thresholds (rule-based) or are very low-score
      const belowAllRules = minRuleRpm !== null && rpm > 0 && rpm < minRuleRpm;
      const veryLowScore = load.score !== null && load.score !== undefined && load.score < 35;
      if (!belowAllRules && !veryLowScore) continue;

      const priority: "high" | "medium" | "low" = (load.score !== null && load.score !== undefined && load.score < 20) ? "high" : "medium";
      const reasonParts: string[] = [];
      if (belowAllRules) reasonParts.push(`RPM $${rpm.toFixed(2)}/mi is below minimum rule threshold ($${minRuleRpm!.toFixed(2)}/mi) — automation won't handle this load`);
      if (veryLowScore) reasonParts.push(`Score ${load.score}/100 is very low`);
      items.push({
        id: `low_score_${load.id}`,
        type: "low_score_load",
        priority,
        title: `Below-Threshold Load: ${load.originCity}, ${load.originState} → ${load.destinationCity}, ${load.destinationState}`,
        description: `Score: ${load.score ?? "N/A"}/100 · $${Math.round(load.rate).toLocaleString()} · ${rpm > 0 ? `$${rpm.toFixed(2)}/mi` : "no RPM"} · Status: ${load.status}`,
        loadId: load.id,
        driverId: load.driverId ?? null,
        driverName: null,
        lane: `${load.originState}→${load.destinationState}`,
        reason: reasonParts.join("; ") + ". Manual review needed.",
        createdAt: load.createdAt.toISOString(),
      });
    }

    // Stale outreach (sent > 24h ago, no reply)
    for (const attempt of outreach) {
      if (attempt.status !== "sent") continue;
      if (!attempt.sentAt) continue;
      if (new Date(attempt.sentAt) > threshold24h) continue;
      items.push({
        id: `stale_otr_${attempt.id}`,
        type: "stale_outreach",
        priority: "medium",
        title: `No Broker Reply: ${attempt.lane}`,
        description: `Outreach to ${attempt.brokerName ?? "broker"} sent ${Math.round((now.getTime() - new Date(attempt.sentAt).getTime()) / 3600000)}h ago — no response`,
        loadId: attempt.loadId ?? null,
        driverId: null,
        driverName: null,
        lane: attempt.lane,
        reason: "Broker has not replied in over 24 hours. Consider following up or sourcing elsewhere.",
        createdAt: attempt.createdAt.toISOString(),
      });
    }

    // Driver issue responses
    for (const notif of notifications) {
      if (notif.response !== "issue") continue;
      items.push({
        id: `driver_issue_${notif.id}`,
        type: "driver_issue",
        priority: "high",
        title: `Driver Reported Issue on Load #${notif.loadId}`,
        description: `Driver ID ${notif.driverId} reported an issue with their booking confirmation`,
        loadId: notif.loadId,
        driverId: notif.driverId,
        driverName: null,
        lane: null,
        reason: "Driver responded with an issue flag. Immediate follow-up required.",
        createdAt: notif.createdAt.toISOString(),
      });
    }

    // Sort: high first, then by date desc
    items.sort((a, b) => {
      const prio = { high: 0, medium: 1, low: 2 };
      const pd = prio[a.priority] - prio[b.priority];
      if (pd !== 0) return pd;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return res.json(items.slice(0, 30));
  } catch (err) {
    req.log.error({ err }, "GetCommandCenterAttentionItems error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

function emptyCommandCenterSummary() {
  return {
    kpis: { autoBookedToday: 0, outreachSentToday: 0, confirmationsReceived: 0, timeSavedMinutes: 0 },
    activityFeed: [],
    health: {
      rulesActive: 0,
      rulesTotal: 0,
      outreachQueueDepth: 0,
      notificationsPending: 0,
      lastAutomationEvent: null,
      lastOutreach: null,
      automationPaused: false,
    },
    dailySummary: {
      today: { autoHandled: 0, manualHandled: 0, autoRevenue: 0 },
      yesterday: { autoHandled: 0, manualHandled: 0, autoRevenue: 0 },
      weeklyBarChart: [],
    },
  };
}

interface ActivityEvent {
  id: string;
  type: "auto_book" | "outreach" | "notification" | "load_ingestion";
  title: string;
  description: string;
  loadId: number | null;
  driverId: number | null;
  ruleId: number | null;
  lane: string | null;
  result: string;
  createdAt: string;
}

interface AttentionItem {
  id: string;
  type: "low_score_load" | "stale_outreach" | "driver_issue";
  priority: "high" | "medium" | "low";
  title: string;
  description: string;
  loadId: number | null;
  driverId: number | null;
  driverName: string | null;
  lane: string | null;
  reason: string;
  createdAt: string;
}

export default router;
