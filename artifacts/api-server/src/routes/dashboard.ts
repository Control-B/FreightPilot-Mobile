import { Router } from "express";
import { db, driversTable, loadsTable, complianceItemsTable, activityItemsTable, revenueRecordsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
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

router.get("/dashboard/executive", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json({
      totalRevenue: 0, netProfit: 0, profitPerTruck: 0, costPerMile: 0,
      utilizationPct: 0, revenueGrowthPct: 0, businessHealthScore: 0,
      topLanes: [], topDrivers: [], topBrokers: [], advisoryBullets: [], weeklyRevenue: [],
    });

    const [drivers, loads, revenue, compliance] = await Promise.all([
      db.select().from(driversTable).where(eq(driversTable.workspaceId, workspaceId)),
      db.select().from(loadsTable).where(eq(loadsTable.workspaceId, workspaceId)),
      db.select().from(revenueRecordsTable).where(eq(revenueRecordsTable.workspaceId, workspaceId)),
      db.select().from(complianceItemsTable).where(eq(complianceItemsTable.workspaceId, workspaceId)),
    ]);

    const totalRevenue = revenue.reduce((s, r) => s + r.grossRevenue, 0);
    const totalDispatch = revenue.reduce((s, r) => s + r.dispatchFee, 0);
    // Estimate operating costs: fuel (55¢/mi) + tolls (8¢/mi)
    const totalLoadedMiles = revenue.reduce((s, r) => s + (r.loadedMiles ?? 0), 0);
    const estimatedOpCosts = totalLoadedMiles * 0.63;
    const netProfit = totalRevenue - estimatedOpCosts;
    const profitPerTruck = drivers.length > 0 ? Math.round(netProfit / drivers.length) : 0;
    const costPerMile = totalLoadedMiles > 0 ? parseFloat((estimatedOpCosts / totalLoadedMiles).toFixed(2)) : 0;

    const activeLoads = loads.filter(l => ["booked", "dispatched"].includes(l.status)).length;
    const utilizationPct = drivers.length > 0 ? Math.round((activeLoads / drivers.length) * 100) : 0;

    // Revenue growth: compare last 7 days vs prior 7 days
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 86400000);
    const twoWeeksAgo = new Date(now.getTime() - 14 * 86400000);
    const thisWeekRev = revenue.filter(r => new Date(r.createdAt) >= weekAgo).reduce((s, r) => s + r.grossRevenue, 0);
    const lastWeekRev = revenue.filter(r => new Date(r.createdAt) >= twoWeeksAgo && new Date(r.createdAt) < weekAgo).reduce((s, r) => s + r.grossRevenue, 0);
    const revenueGrowthPct = lastWeekRev > 0 ? Math.round(((thisWeekRev - lastWeekRev) / lastWeekRev) * 100) : 0;

    // Top lanes by RPM
    const laneStats: Record<string, { count: number; totalRevenue: number; totalMiles: number }> = {};
    for (const load of loads.filter(l => ["delivered", "paid"].includes(l.status))) {
      const lane = `${load.originState}→${load.destinationState}`;
      if (!laneStats[lane]) laneStats[lane] = { count: 0, totalRevenue: 0, totalMiles: 0 };
      laneStats[lane].count++;
      laneStats[lane].totalRevenue += load.rate;
      laneStats[lane].totalMiles += load.loadedMiles ?? 0;
    }
    const topLanes = Object.entries(laneStats)
      .map(([lane, d]) => ({
        lane,
        loadCount: d.count,
        totalRevenue: d.totalRevenue,
        avgRpm: d.totalMiles > 0 ? parseFloat((d.totalRevenue / d.totalMiles).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.avgRpm - a.avgRpm)
      .slice(0, 5);

    // Top drivers by gross
    const driverStats: Record<number, { grossRevenue: number; loadCount: number; totalMiles: number }> = {};
    for (const r of revenue) {
      if (!r.driverId) continue;
      if (!driverStats[r.driverId]) driverStats[r.driverId] = { grossRevenue: 0, loadCount: 0, totalMiles: 0 };
      driverStats[r.driverId].grossRevenue += r.grossRevenue;
      driverStats[r.driverId].loadCount++;
      driverStats[r.driverId].totalMiles += r.loadedMiles ?? 0;
    }
    const driverMap = new Map(drivers.map(d => [d.id, d]));
    const topDrivers = Object.entries(driverStats)
      .map(([dId, d]) => ({
        driverId: Number(dId),
        driverName: driverMap.get(Number(dId))?.name ?? "Unknown",
        grossRevenue: d.grossRevenue,
        loadCount: d.loadCount,
        avgRpm: d.totalMiles > 0 ? parseFloat((d.grossRevenue / d.totalMiles).toFixed(2)) : 0,
        utilizationPct: Math.min(100, Math.round((d.loadCount / Math.max(1, loads.filter(l => l.driverId === Number(dId)).length)) * 100)),
      }))
      .sort((a, b) => b.grossRevenue - a.grossRevenue)
      .slice(0, 5);

    // Top brokers by volume
    const brokerStats: Record<string, { count: number; totalRate: number }> = {};
    for (const load of loads) {
      if (!load.brokerName) continue;
      if (!brokerStats[load.brokerName]) brokerStats[load.brokerName] = { count: 0, totalRate: 0 };
      brokerStats[load.brokerName].count++;
      brokerStats[load.brokerName].totalRate += load.rate;
    }
    const topBrokers = Object.entries(brokerStats)
      .map(([name, d]) => ({
        brokerName: name,
        loadCount: d.count,
        totalRevenue: d.totalRate,
        avgRate: Math.round(d.totalRate / d.count),
        trustScore: Math.min(100, 60 + d.count * 5), // proxy trust from load count
      }))
      .sort((a, b) => b.totalRevenue - a.totalRevenue)
      .slice(0, 5);

    // Business health score (composite 0-100)
    const complianceAlerts = compliance.filter(i => i.status === "expired" || i.status === "expiring_soon").length;
    const complianceScore = Math.max(0, 100 - complianceAlerts * 15);
    const rpmRecords = revenue.filter(r => r.ratePerMile);
    const avgRpm = rpmRecords.length > 0 ? rpmRecords.reduce((s, r) => s + (r.ratePerMile ?? 0), 0) / rpmRecords.length : 0;
    const rpmScore = Math.min(100, (avgRpm / 3) * 100);
    const utilScore = Math.min(100, utilizationPct * 1.2);
    const growthScore = Math.min(100, 50 + revenueGrowthPct);
    const businessHealthScore = Math.round((complianceScore * 0.25 + rpmScore * 0.3 + utilScore * 0.25 + growthScore * 0.2));

    // Weekly revenue trend (last 8 weeks)
    const weeklyRevenue: { weekStart: string; revenue: number }[] = [];
    for (let w = 7; w >= 0; w--) {
      const wStart = new Date(now.getTime() - (w + 1) * 7 * 86400000);
      const wEnd = new Date(now.getTime() - w * 7 * 86400000);
      const wRev = revenue
        .filter(r => new Date(r.createdAt) >= wStart && new Date(r.createdAt) < wEnd)
        .reduce((s, r) => s + r.grossRevenue, 0);
      weeklyRevenue.push({
        weekStart: wStart.toISOString().slice(0, 10),
        revenue: Math.round(wRev),
      });
    }

    // AI advisory bullets
    const advisoryBullets: string[] = [];
    if (utilizationPct > 85) advisoryBullets.push(`Fleet utilization at ${utilizationPct}% — consider adding a truck to capture peak demand.`);
    if (utilizationPct < 50) advisoryBullets.push(`Fleet utilization at ${utilizationPct}% — proactively post available equipment on load boards.`);
    if (revenueGrowthPct > 10) advisoryBullets.push(`Revenue is up ${revenueGrowthPct}% week-over-week — strong momentum. Lock in broker relationships now.`);
    if (revenueGrowthPct < -10) advisoryBullets.push(`Revenue dipped ${Math.abs(revenueGrowthPct)}% this week — review lane strategy and broker outreach.`);
    if (complianceAlerts > 2) advisoryBullets.push(`${complianceAlerts} compliance alerts require immediate attention to avoid DOT risk.`);
    if (avgRpm > 2.5) advisoryBullets.push(`Average RPM of $${avgRpm.toFixed(2)}/mi is above market average — excellent lane selection.`);
    if (avgRpm > 0 && avgRpm < 2.0) advisoryBullets.push(`Average RPM of $${avgRpm.toFixed(2)}/mi is below target — focus on stronger lanes and negotiations.`);
    if (topLanes.length > 0) advisoryBullets.push(`${topLanes[0].lane} is your strongest lane at $${topLanes[0].avgRpm}/mi. Build dedicated capacity here.`);
    if (advisoryBullets.length === 0) advisoryBullets.push("Business metrics are stable. Focus on building preferred carrier relationships with top brokers.");

    return res.json({
      totalRevenue: Math.round(totalRevenue),
      netProfit: Math.round(netProfit),
      profitPerTruck,
      costPerMile,
      utilizationPct,
      revenueGrowthPct,
      businessHealthScore,
      topLanes,
      topDrivers,
      topBrokers,
      advisoryBullets,
      weeklyRevenue,
    });
  } catch (err) {
    req.log.error({ err }, "GetExecutiveDashboard error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
