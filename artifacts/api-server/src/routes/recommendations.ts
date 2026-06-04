import { Router } from "express";
import { db, loadsTable, driversTable, complianceItemsTable, revenueRecordsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";

const router = Router();

interface Recommendation {
  id: string;
  type: "load" | "broker" | "lane" | "driver" | "fleet";
  priority: "high" | "medium" | "low";
  title: string;
  description: string;
  reasoning: string;
  estimatedImpact: string;
  confidenceScore: number;
  loadId?: number | null;
  driverId?: number | null;
}

router.get("/recommendations", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    const [loads, drivers, compliance, revenue] = await Promise.all([
      db.select().from(loadsTable).where(eq(loadsTable.workspaceId, workspaceId)),
      db.select().from(driversTable).where(eq(driversTable.workspaceId, workspaceId)),
      db.select().from(complianceItemsTable).where(eq(complianceItemsTable.workspaceId, workspaceId)),
      db.select().from(revenueRecordsTable).where(eq(revenueRecordsTable.workspaceId, workspaceId)),
    ]);

    const recs: Recommendation[] = [];
    let idCounter = 1;
    const nextId = () => `rec-${idCounter++}`;

    // Load-level recommendations
    for (const load of loads) {
      const rpm = load.loadedMiles && load.loadedMiles > 0 ? load.rate / load.loadedMiles : 0;
      const deadheadRatio = load.loadedMiles && load.deadheadMiles
        ? load.deadheadMiles / load.loadedMiles
        : 0;
      const driver = drivers.find(d => d.id === load.driverId) ?? null;

      // High deadhead + low score → reject
      if (deadheadRatio > 0.3 && (load.score ?? 0) < 55 && ["found", "offered", "negotiating"].includes(load.status)) {
        recs.push({
          id: nextId(),
          type: "load",
          priority: "high",
          title: `Reject Load #${load.id}: High Deadhead, Weak Margin`,
          description: `${load.originCity} → ${load.destinationCity} has ${Math.round(deadheadRatio * 100)}% deadhead and scores only ${load.score ?? "N/A"}/100.`,
          reasoning: `Deadhead miles eat directly into net profit. At $${rpm.toFixed(2)}/mi loaded, this load doesn't cover fuel and overhead once ${load.deadheadMiles} empty miles are factored in. The break-even RPM for this run is above the offered rate.`,
          estimatedImpact: `-$${Math.round((load.deadheadMiles ?? 0) * 0.55)} wasted on deadhead fuel`,
          confidenceScore: 82,
          loadId: load.id,
        });
      }

      // Strong RPM + high score → take it
      if (rpm >= 2.8 && (load.score ?? 0) >= 80 && ["found", "offered"].includes(load.status)) {
        recs.push({
          id: nextId(),
          type: "load",
          priority: "high",
          title: `Take Load #${load.id}: Excellent Rate Opportunity`,
          description: `${load.originCity} → ${load.destinationCity} at $${rpm.toFixed(2)}/mi scores ${load.score}/100 — top-tier opportunity.`,
          reasoning: `RPM of $${rpm.toFixed(2)} significantly exceeds the $2.50 market threshold. Strong equipment match, minimal deadhead, and solid lane demand all point to maximum profitability. Move quickly — premium loads fill fast.`,
          estimatedImpact: `+$${Math.round(load.rate * 0.28)} estimated net after operating costs`,
          confidenceScore: 91,
          loadId: load.id,
        });
      }

      // Loads stuck in negotiating
      if (load.status === "negotiating") {
        recs.push({
          id: nextId(),
          type: "load",
          priority: "medium",
          title: `Resolve Negotiation on Load #${load.id}`,
          description: `Load ${load.originCity} → ${load.destinationCity} is still in negotiation. Lock it in or move on.`,
          reasoning: `Extended negotiation time risks losing the load to another carrier while your truck sits idle. Counter at $${Math.round(load.rate * 1.12).toLocaleString()} or reject and find a stronger opportunity in this lane.`,
          estimatedImpact: "Avoid 1-2 days idle time per truck",
          confidenceScore: 74,
          loadId: load.id,
        });
      }

      // Driver RPM below minimum
      if (driver && driver.minimumRpm && rpm > 0 && rpm < driver.minimumRpm && ["found", "offered", "negotiating"].includes(load.status)) {
        recs.push({
          id: nextId(),
          type: "load",
          priority: "high",
          title: `Load #${load.id} Below ${driver.name}'s Minimum RPM`,
          description: `Rate of $${rpm.toFixed(2)}/mi is below ${driver.name}'s minimum of $${driver.minimumRpm}/mi.`,
          reasoning: `Accepting loads below driver minimums erodes driver profitability and retention. Counter to at least $${Math.round(driver.minimumRpm * (load.loadedMiles ?? 0)).toLocaleString()} or reject and find a better option.`,
          estimatedImpact: "Driver retention and satisfaction risk",
          confidenceScore: 88,
          loadId: load.id,
          driverId: driver.id,
        });
      }
    }

    // Compliance recommendations
    const expiredItems = compliance.filter(i => i.status === "expired");
    const expiringSoon = compliance.filter(i => i.status === "expiring_soon");
    const missingItems = compliance.filter(i => i.status === "missing");

    if (expiredItems.length > 0) {
      const driverIds = [...new Set(expiredItems.map(i => i.driverId))];
      for (const dId of driverIds) {
        const driver = drivers.find(d => d.id === dId);
        const items = expiredItems.filter(i => i.driverId === dId);
        recs.push({
          id: nextId(),
          type: "driver",
          priority: "high",
          title: `⚠️ Expired Documents: ${driver?.name ?? `Driver #${dId}`}`,
          description: `${items.length} document(s) expired: ${items.map(i => i.itemType.replace(/_/g, " ")).join(", ")}.`,
          reasoning: "Operating with expired compliance documents exposes you to DOT violations, $10,000+ fines, and potential shutdown orders. Brokers also routinely run MC authority checks before accepting carrier packets.",
          estimatedImpact: "Avoid $10,000+ DOT fine risk; unlock broker relationships",
          confidenceScore: 99,
          driverId: dId,
        });
      }
    }

    if (expiringSoon.length > 0) {
      const driverIds = [...new Set(expiringSoon.map(i => i.driverId))];
      for (const dId of driverIds) {
        const driver = drivers.find(d => d.id === dId);
        const items = expiringSoon.filter(i => i.driverId === dId);
        recs.push({
          id: nextId(),
          type: "driver",
          priority: "medium",
          title: `Renew Soon: ${driver?.name ?? `Driver #${dId}`}`,
          description: `${items.length} document(s) expiring soon: ${items.map(i => i.itemType.replace(/_/g, " ")).join(", ")}.`,
          reasoning: "Proactive renewal prevents last-minute compliance gaps that could ground your truck during peak freight season. Schedule renewals at least 30 days before expiration.",
          estimatedImpact: "Prevent dispatch disruption and avoid late-renewal penalties",
          confidenceScore: 95,
          driverId: dId,
        });
      }
    }

    if (missingItems.length > 0) {
      recs.push({
        id: nextId(),
        type: "driver",
        priority: "medium",
        title: `${missingItems.length} Missing Compliance Documents`,
        description: `Documents missing across ${[...new Set(missingItems.map(i => i.driverId))].length} driver(s). Complete to avoid dispatch delays.`,
        reasoning: "Brokers and shippers often require proof of insurance and authority before accepting carrier packets. Missing documents cost you loads and broker relationships.",
        estimatedImpact: "Unlock additional broker relationships",
        confidenceScore: 85,
      });
    }

    // Lane-level recommendations
    const laneStats: Record<string, { count: number; totalRevenue: number; totalMiles: number }> = {};
    for (const load of loads.filter(l => ["delivered", "paid"].includes(l.status))) {
      const lane = `${load.originState}→${load.destinationState}`;
      if (!laneStats[lane]) laneStats[lane] = { count: 0, totalRevenue: 0, totalMiles: 0 };
      laneStats[lane].count += 1;
      laneStats[lane].totalRevenue += load.rate;
      laneStats[lane].totalMiles += load.loadedMiles ?? 0;
    }

    const laneEntries = Object.entries(laneStats).sort((a, b) => {
      const rpmA = a[1].totalMiles > 0 ? a[1].totalRevenue / a[1].totalMiles : 0;
      const rpmB = b[1].totalMiles > 0 ? b[1].totalRevenue / b[1].totalMiles : 0;
      return rpmB - rpmA;
    });

    if (laneEntries.length >= 1) {
      const [bestLane, bestData] = laneEntries[0];
      const bestRpm = bestData.totalMiles > 0 ? bestData.totalRevenue / bestData.totalMiles : 0;
      recs.push({
        id: nextId(),
        type: "lane",
        priority: "low",
        title: `${bestLane} is Your Strongest Lane`,
        description: `Averaging $${bestRpm.toFixed(2)}/mi across ${bestData.count} delivered load(s).`,
        reasoning: "Doubling down on your strongest lane with dedicated equipment can increase weekly revenue 15-25% through better positioning, faster broker relationships, and reduced deadhead on return trips.",
        estimatedImpact: `+$${Math.round(bestRpm * 450 * 0.15).toLocaleString()}/mo potential upside on this lane`,
        confidenceScore: 78,
      });

      if (laneEntries.length > 1) {
        const [worstLane, worstData] = laneEntries[laneEntries.length - 1];
        const worstRpm = worstData.totalMiles > 0 ? worstData.totalRevenue / worstData.totalMiles : 0;
        if (worstRpm < bestRpm * 0.75) {
          recs.push({
            id: nextId(),
            type: "lane",
            priority: "medium",
            title: `Reduce Exposure to ${worstLane} Lane`,
            description: `${worstLane} averages only $${worstRpm.toFixed(2)}/mi vs $${bestRpm.toFixed(2)}/mi on your best lane.`,
            reasoning: `This lane underperforms by ${Math.round((1 - worstRpm / bestRpm) * 100)}%. Repositioning trucks toward stronger corridors can meaningfully improve average fleet RPM without changing load volume.`,
            estimatedImpact: `+$${Math.round((bestRpm - worstRpm) * 400)} per rerouted load`,
            confidenceScore: 70,
          });
        }
      }
    }

    // Fleet-level
    const activeLoads = loads.filter(l => ["booked", "dispatched"].includes(l.status)).length;
    const utilization = drivers.length > 0 ? activeLoads / drivers.length : 0;

    if (utilization < 0.5 && drivers.length > 0) {
      recs.push({
        id: nextId(),
        type: "fleet",
        priority: "medium",
        title: "Fleet Underutilization Detected",
        description: `${activeLoads} active load(s) across ${drivers.length} drivers — ${Math.round(utilization * 100)}% utilization.`,
        reasoning: "Trucks sitting idle cost money through fixed overhead (insurance, payments, permits). Consider proactively posting available equipment on load boards or reaching out to your best brokers for upcoming loads.",
        estimatedImpact: `+$${((drivers.length - activeLoads) * 2800).toLocaleString()}/wk if trucks fully loaded`,
        confidenceScore: 76,
      });
    }

    if (utilization > 0.85 && drivers.length > 0) {
      recs.push({
        id: nextId(),
        type: "fleet",
        priority: "low",
        title: "Fleet Near Full Capacity — Growth Opportunity",
        description: `${Math.round(utilization * 100)}% truck utilization. Adding capacity could unlock more revenue.`,
        reasoning: "Consistent 85%+ utilization indicates strong demand exceeding supply. At current RPM performance, adding one truck would generate significant additional annual revenue with proven lane and broker relationships already in place.",
        estimatedImpact: `+$${Math.round(revenue.reduce((s, r) => s + r.grossRevenue, 0) * 0.85).toLocaleString()} additional annual revenue potential`,
        confidenceScore: 65,
      });
    }

    // Broker recommendations
    const brokerStats: Record<string, { count: number; totalRate: number }> = {};
    for (const load of loads) {
      if (!load.brokerName) continue;
      if (!brokerStats[load.brokerName]) brokerStats[load.brokerName] = { count: 0, totalRate: 0 };
      brokerStats[load.brokerName].count += 1;
      brokerStats[load.brokerName].totalRate += load.rate;
    }

    const topBroker = Object.entries(brokerStats).sort((a, b) => b[1].totalRate - a[1].totalRate)[0];
    if (topBroker) {
      recs.push({
        id: nextId(),
        type: "broker",
        priority: "low",
        title: `Build Preferred Status with ${topBroker[0]}`,
        description: `${topBroker[0]} is your highest-volume broker at ${topBroker[1].count} loads totaling $${topBroker[1].totalRate.toLocaleString()}.`,
        reasoning: "Preferred carrier agreements with high-volume brokers typically unlock 5-15% rate premiums, first-right-of-refusal on premium loads, and faster check calls. Request a dedicated rep and consistent lane coverage.",
        estimatedImpact: "+5-15% rate premium on future loads from this broker",
        confidenceScore: 72,
      });
    }

    // Sort: high priority first, then by confidence
    const priorityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
    recs.sort((a, b) => {
      const pd = priorityOrder[a.priority] - priorityOrder[b.priority];
      return pd !== 0 ? pd : b.confidenceScore - a.confidenceScore;
    });

    return res.json(recs);
  } catch (err) {
    req.log.error({ err }, "GetRecommendations error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
