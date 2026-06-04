import { Router } from "express";
import { db, driversTable, loadsTable, complianceItemsTable, activityItemsTable, revenueRecordsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";

const router = Router();

router.get("/dashboard/summary", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json({
      activeDrivers: 0, activeLoads: 0, loadsThisWeek: 0, revenueThisWeek: 0,
      complianceAlerts: 0, pendingLoads: 0, bookedLoads: 0, deliveredLoads: 0, avgScore: null,
    });

    const [drivers, loads, compliance] = await Promise.all([
      db.select().from(driversTable).where(eq(driversTable.workspaceId, workspaceId)),
      db.select().from(loadsTable).where(eq(loadsTable.workspaceId, workspaceId)),
      db.select().from(complianceItemsTable).where(eq(complianceItemsTable.workspaceId, workspaceId)),
    ]);

    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const loadsThisWeek = loads.filter(l => new Date(l.createdAt) >= weekAgo).length;

    const revenueRecords = await db.select().from(revenueRecordsTable).where(eq(revenueRecordsTable.workspaceId, workspaceId));
    const revenueThisWeek = revenueRecords
      .filter(r => new Date(r.createdAt) >= weekAgo)
      .reduce((s, r) => s + r.grossRevenue, 0);

    const complianceAlerts = compliance.filter(i => i.status === "expired" || i.status === "expiring_soon").length;
    const bookedLoads = loads.filter(l => ["booked", "dispatched"].includes(l.status)).length;
    const deliveredLoads = loads.filter(l => ["delivered", "paid"].includes(l.status)).length;
    const pendingLoads = loads.filter(l => ["found", "offered", "negotiating"].includes(l.status)).length;

    const scoredLoads = loads.filter(l => l.score !== null);
    const avgScore = scoredLoads.length > 0
      ? scoredLoads.reduce((s, l) => s + (l.score ?? 0), 0) / scoredLoads.length
      : null;

    return res.json({
      activeDrivers: drivers.length,
      activeLoads: loads.filter(l => ["dispatched", "booked"].includes(l.status)).length,
      loadsThisWeek,
      revenueThisWeek,
      complianceAlerts,
      pendingLoads,
      bookedLoads,
      deliveredLoads,
      avgScore: avgScore ? Math.round(avgScore) : null,
    });
  } catch (err) {
    req.log.error({ err }, "GetDashboardSummary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/dashboard/activity", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    const items = await db.select().from(activityItemsTable)
      .where(eq(activityItemsTable.workspaceId, workspaceId));

    return res.json(items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 20));
  } catch (err) {
    req.log.error({ err }, "GetDashboardActivity error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
