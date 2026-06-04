import { Router } from "express";
import { UpsertLoadBoardConfigBody } from "@workspace/api-zod";
import { db, loadBoardConfigsTable, loadBoardResultsTable, loadsTable, activityItemsTable, outreachAttemptsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";
import { runIngestionForWorkspace } from "../lib/load-board-service";
import { runAutomationEvaluation } from "../lib/automation-service";

const router = Router();

router.get("/load-board/config", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json(null);

    const [config] = await db.select().from(loadBoardConfigsTable)
      .where(eq(loadBoardConfigsTable.workspaceId, workspaceId)).limit(1);

    return res.json(config ?? null);
  } catch (err) {
    req.log.error({ err }, "GetLoadBoardConfig error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/load-board/config", requireAuth, async (req: any, res) => {
  const parsed = UpsertLoadBoardConfigBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed", details: parsed.error.issues });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const [existing] = await db.select({ id: loadBoardConfigsTable.id })
      .from(loadBoardConfigsTable)
      .where(eq(loadBoardConfigsTable.workspaceId, workspaceId)).limit(1);

    let config;
    if (existing) {
      [config] = await db.update(loadBoardConfigsTable)
        .set({ ...parsed.data })
        .where(eq(loadBoardConfigsTable.workspaceId, workspaceId))
        .returning();
    } else {
      [config] = await db.insert(loadBoardConfigsTable)
        .values({ workspaceId, ...parsed.data })
        .returning();
    }

    // Trigger immediate ingestion + automation evaluation in background
    runIngestionForWorkspace(workspaceId)
      .then(() => runAutomationEvaluation(workspaceId))
      .catch(err => req.log.error({ err }, "Post-config ingestion/automation failed"));

    return res.json(config);
  } catch (err) {
    req.log.error({ err }, "UpsertLoadBoardConfig error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/load-board/results", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json({ results: [], total: 0, stats: null });

    const statusFilter = req.query.status as string | undefined;
    const equipmentFilter = req.query.equipment as string | undefined;
    const minScore = req.query.minScore ? Number(req.query.minScore) : undefined;
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50)));

    let results = await db.select().from(loadBoardResultsTable)
      .where(eq(loadBoardResultsTable.workspaceId, workspaceId))
      .orderBy(desc(loadBoardResultsTable.createdAt));

    if (statusFilter) results = results.filter(r => r.status === statusFilter);
    if (equipmentFilter) results = results.filter(r => r.equipmentType === equipmentFilter);
    if (minScore !== undefined) results = results.filter(r => (r.matchScore ?? 0) >= minScore);

    const total = results.length;
    const paged = results.slice((page - 1) * limit, page * limit);

    // Stats
    const allNew = results.filter(r => r.status === "new");
    const stats = {
      totalFound: results.length,
      newCount: allNew.length,
      promotedCount: results.filter(r => r.status === "promoted").length,
      highScoreCount: results.filter(r => (r.matchScore ?? 0) >= 75).length,
    };

    // Config for lastRunAt
    const [config] = await db.select().from(loadBoardConfigsTable)
      .where(eq(loadBoardConfigsTable.workspaceId, workspaceId)).limit(1);

    return res.json({
      results: paged,
      total,
      page,
      limit,
      stats,
      lastSyncedAt: config?.lastRunAt ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "ListLoadBoardResults error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/load-board/refresh", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const result = await runIngestionForWorkspace(workspaceId);
    // Run automation evaluation after manual refresh (non-blocking — result already sent)
    runAutomationEvaluation(workspaceId).catch(err => req.log.error({ err }, "Post-refresh automation failed"));
    return res.json({ message: "Refresh complete", ...result });
  } catch (err) {
    req.log.error({ err }, "RefreshLoadBoard error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/load-board/results/:id/promote", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const [result] = await db.select().from(loadBoardResultsTable)
      .where(and(
        eq(loadBoardResultsTable.id, Number(req.params.id)),
        eq(loadBoardResultsTable.workspaceId, workspaceId),
      )).limit(1);

    if (!result) return res.status(404).json({ error: "Result not found" });
    if (result.status === "promoted") return res.status(400).json({ error: "Already promoted" });

    const [newLoad] = await db.insert(loadsTable).values({
      workspaceId,
      originCity: result.originCity,
      originState: result.originState,
      destinationCity: result.destinationCity,
      destinationState: result.destinationState,
      pickupDate: result.pickupDate,
      deliveryDate: result.deliveryDate ?? undefined,
      equipmentType: result.equipmentType,
      weight: result.weight ?? undefined,
      rate: result.rate,
      loadedMiles: result.loadedMiles ?? undefined,
      deadheadMiles: result.deadheadMiles ?? undefined,
      brokerName: result.brokerName ?? undefined,
      commodity: result.commodity ?? undefined,
      driverId: result.matchedDriverId ?? undefined,
      score: result.matchScore ?? undefined,
      status: "found",
    }).returning();

    await db.update(loadBoardResultsTable)
      .set({ status: "promoted", promotedLoadId: newLoad.id })
      .where(eq(loadBoardResultsTable.id, result.id));

    await db.insert(activityItemsTable).values({
      workspaceId,
      type: "load_created",
      description: `Load board → pipeline: ${result.originCity}, ${result.originState} → ${result.destinationCity}, ${result.destinationState}`,
      loadId: newLoad.id,
    });

    // Link any outreach attempts for this result to the new load
    await db.update(outreachAttemptsTable)
      .set({ loadId: newLoad.id })
      .where(eq(outreachAttemptsTable.loadBoardResultId, result.id));

    return res.json({ load: newLoad, message: "Load promoted to pipeline" });
  } catch (err) {
    req.log.error({ err }, "PromoteLoadBoardResult error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/load-board/results/:id/dismiss", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const [updated] = await db.update(loadBoardResultsTable)
      .set({ status: "dismissed" })
      .where(and(
        eq(loadBoardResultsTable.id, Number(req.params.id)),
        eq(loadBoardResultsTable.workspaceId, workspaceId),
      )).returning();

    if (!updated) return res.status(404).json({ error: "Result not found" });
    return res.json({ message: "Dismissed" });
  } catch (err) {
    req.log.error({ err }, "DismissLoadBoardResult error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
