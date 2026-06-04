import { Router } from "express";
import { db, revenueRecordsTable, loadsTable, driversTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";

const router = Router();

router.get("/revenue", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    let records = await db.select().from(revenueRecordsTable).where(eq(revenueRecordsTable.workspaceId, workspaceId));

    if (req.query.driverId) records = records.filter(r => r.driverId === Number(req.query.driverId));
    if (req.query.startDate) records = records.filter(r => r.weekEnding >= req.query.startDate);
    if (req.query.endDate) records = records.filter(r => r.weekEnding <= req.query.endDate);

    return res.json(records);
  } catch (err) {
    req.log.error({ err }, "ListRevenueRecords error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/revenue/summary", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json({
      totalGrossRevenue: 0, totalDispatchRevenue: 0, totalNetRevenue: 0,
      averageRpm: 0, bookedLoads: 0, deliveredLoads: 0, pendingPayment: 0, bestLane: null
    });

    const records = await db.select().from(revenueRecordsTable).where(eq(revenueRecordsTable.workspaceId, workspaceId));
    const loads = await db.select().from(loadsTable).where(eq(loadsTable.workspaceId, workspaceId));

    const totalGrossRevenue = records.reduce((s, r) => s + r.grossRevenue, 0);
    const totalDispatchRevenue = records.reduce((s, r) => s + r.dispatchFee, 0);
    const totalNetRevenue = records.reduce((s, r) => s + r.netRevenue, 0);
    const rpmRecords = records.filter(r => r.ratePerMile);
    const averageRpm = rpmRecords.length > 0 ? rpmRecords.reduce((s, r) => s + (r.ratePerMile ?? 0), 0) / rpmRecords.length : 0;
    const bookedLoads = loads.filter(l => ["booked", "dispatched"].includes(l.status)).length;
    const deliveredLoads = loads.filter(l => ["delivered", "paid"].includes(l.status)).length;
    const pendingPayment = loads.filter(l => l.status === "delivered").reduce((s, l) => s + l.rate, 0);

    // Best lane by total revenue
    const laneRevenue: Record<string, number> = {};
    for (const load of loads.filter(l => ["delivered", "paid"].includes(l.status))) {
      const lane = `${load.originState}→${load.destinationState}`;
      laneRevenue[lane] = (laneRevenue[lane] ?? 0) + load.rate;
    }
    const bestLane = Object.entries(laneRevenue).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    return res.json({
      totalGrossRevenue,
      totalDispatchRevenue,
      totalNetRevenue,
      averageRpm,
      bookedLoads,
      deliveredLoads,
      pendingPayment,
      bestLane,
    });
  } catch (err) {
    req.log.error({ err }, "GetRevenueSummary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/revenue/by-driver", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    const records = await db.select().from(revenueRecordsTable).where(eq(revenueRecordsTable.workspaceId, workspaceId));
    const drivers = await db.select().from(driversTable).where(eq(driversTable.workspaceId, workspaceId));
    const driverMap = new Map(drivers.map(d => [d.id, d]));

    const byDriver: Record<number, { grossRevenue: number; dispatchRevenue: number; loadCount: number }> = {};
    for (const r of records) {
      if (!r.driverId) continue;
      if (!byDriver[r.driverId]) byDriver[r.driverId] = { grossRevenue: 0, dispatchRevenue: 0, loadCount: 0 };
      byDriver[r.driverId].grossRevenue += r.grossRevenue;
      byDriver[r.driverId].dispatchRevenue += r.dispatchFee;
      byDriver[r.driverId].loadCount += 1;
    }

    return res.json(Object.entries(byDriver).map(([driverId, data]) => ({
      driverId: Number(driverId),
      driverName: driverMap.get(Number(driverId))?.name ?? "Unknown",
      ...data,
    })));
  } catch (err) {
    req.log.error({ err }, "GetRevenueByDriver error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/revenue/by-week", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    const records = await db.select().from(revenueRecordsTable).where(eq(revenueRecordsTable.workspaceId, workspaceId));

    const byWeek: Record<string, { grossRevenue: number; dispatchRevenue: number; loadCount: number }> = {};
    for (const r of records) {
      if (!byWeek[r.weekEnding]) byWeek[r.weekEnding] = { grossRevenue: 0, dispatchRevenue: 0, loadCount: 0 };
      byWeek[r.weekEnding].grossRevenue += r.grossRevenue;
      byWeek[r.weekEnding].dispatchRevenue += r.dispatchFee;
      byWeek[r.weekEnding].loadCount += 1;
    }

    return res.json(Object.entries(byWeek)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([weekEnding, data]) => ({ weekEnding, ...data })));
  } catch (err) {
    req.log.error({ err }, "GetRevenueByWeek error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
