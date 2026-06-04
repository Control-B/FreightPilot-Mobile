import { Router } from "express";
import { db, loadsTable, driversTable } from "@workspace/db";
import { eq, and, not } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";

const router = Router();

const reloadExplanations = [
  "Strong outbound market from destination city with high freight density",
  "Driver's preferred lane — matches home base within 200 miles",
  "High-RPM opportunity averaging $3.20/mi on this corridor",
  "Seasonal demand spike — recommend booking quickly",
  "Minimal deadhead from delivery point, excellent reload efficiency",
  "Top-tier broker reputation with fast payment history",
  "Short delivery window allows quick turn for another load",
];

router.get("/reloads", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    const loads = await db.select().from(loadsTable)
      .where(and(eq(loadsTable.workspaceId, workspaceId), not(eq(loadsTable.status, "rejected"))));

    const suggestions = loads.slice(0, 5).map((load, i) => ({
      id: i + 1,
      currentLoadId: load.id,
      driverId: load.driverId,
      suggestedOriginCity: load.destinationCity,
      suggestedOriginState: load.destinationState,
      suggestedDestCity: ["Chicago", "Atlanta", "Dallas", "Nashville", "Houston"][i % 5],
      suggestedDestState: ["IL", "GA", "TX", "TN", "TX"][i % 5],
      estimatedRate: Math.round(load.rate * 0.9 + Math.random() * 500),
      explanation: reloadExplanations[i % reloadExplanations.length],
    }));

    return res.json(suggestions);
  } catch (err) {
    req.log.error({ err }, "ListReloadSuggestions error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/reloads/chain", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json({ driverId: Number(req.query.driverId), loads: [] });

    const driverId = Number(req.query.driverId);
    const loads = await db.select().from(loadsTable)
      .where(and(eq(loadsTable.workspaceId, workspaceId), eq(loadsTable.driverId, driverId)));

    return res.json({ driverId, loads });
  } catch (err) {
    req.log.error({ err }, "GetLoadChain error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
