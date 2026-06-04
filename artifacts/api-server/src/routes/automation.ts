import { Router } from "express";
import { db, automationRulesTable, automationEventsTable } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";
import { runDryRunSimulation } from "../lib/automation-service";

const router = Router();

// ── Rules CRUD ─────────────────────────────────────────────

router.get("/automation/rules", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    const rules = await db.select().from(automationRulesTable)
      .where(eq(automationRulesTable.workspaceId, workspaceId))
      .orderBy(automationRulesTable.createdAt);

    return res.json(rules);
  } catch (err) {
    req.log.error({ err }, "ListAutomationRules error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/automation/rules", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const {
      name, action, minRpm, maxDeadheadMiles, equipmentTypes,
      originStates, destinationStates, brokerWhitelist, brokerBlacklist,
      counterRpmTarget, driverId, active, dryRun,
    } = req.body;

    if (!name || !action || minRpm == null) {
      return res.status(400).json({ error: "name, action, and minRpm are required" });
    }

    const [rule] = await db.insert(automationRulesTable).values({
      workspaceId,
      name: String(name),
      action: String(action),
      minRpm: Number(minRpm),
      maxDeadheadMiles: maxDeadheadMiles != null ? Number(maxDeadheadMiles) : null,
      equipmentTypes: Array.isArray(equipmentTypes) ? equipmentTypes : [],
      originStates: Array.isArray(originStates) ? originStates : [],
      destinationStates: Array.isArray(destinationStates) ? destinationStates : [],
      brokerWhitelist: Array.isArray(brokerWhitelist) ? brokerWhitelist : [],
      brokerBlacklist: Array.isArray(brokerBlacklist) ? brokerBlacklist : [],
      counterRpmTarget: counterRpmTarget != null ? Number(counterRpmTarget) : null,
      driverId: driverId != null ? Number(driverId) : null,
      active: active !== false,
      dryRun: dryRun === true,
    }).returning();

    return res.status(201).json(rule);
  } catch (err) {
    req.log.error({ err }, "CreateAutomationRule error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/automation/rules/:id", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const updates: Record<string, unknown> = {};
    const fields = [
      "name", "action", "minRpm", "maxDeadheadMiles", "equipmentTypes",
      "originStates", "destinationStates", "brokerWhitelist", "brokerBlacklist",
      "counterRpmTarget", "driverId", "active", "dryRun",
    ] as const;

    for (const field of fields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    const [updated] = await db.update(automationRulesTable)
      .set(updates)
      .where(and(
        eq(automationRulesTable.id, Number(req.params.id)),
        eq(automationRulesTable.workspaceId, workspaceId),
      )).returning();

    if (!updated) return res.status(404).json({ error: "Rule not found" });
    return res.json(updated);
  } catch (err) {
    req.log.error({ err }, "UpdateAutomationRule error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/automation/rules/:id", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    await db.delete(automationRulesTable)
      .where(and(
        eq(automationRulesTable.id, Number(req.params.id)),
        eq(automationRulesTable.workspaceId, workspaceId),
      ));

    return res.json({ message: "Rule deleted" });
  } catch (err) {
    req.log.error({ err }, "DeleteAutomationRule error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Global Pause / Resume All ──────────────────────────────

router.post("/automation/pause-all", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    await db.update(automationRulesTable)
      .set({ active: false })
      .where(eq(automationRulesTable.workspaceId, workspaceId));

    return res.json({ message: "All automation rules paused", paused: true });
  } catch (err) {
    req.log.error({ err }, "PauseAllAutomation error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/automation/resume-all", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    await db.update(automationRulesTable)
      .set({ active: true })
      .where(eq(automationRulesTable.workspaceId, workspaceId));

    return res.json({ message: "All automation rules resumed", paused: false });
  } catch (err) {
    req.log.error({ err }, "ResumeAllAutomation error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Pause / Resume ──────────────────────────────────────────

router.post("/automation/rules/:id/pause", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const [updated] = await db.update(automationRulesTable)
      .set({ active: false })
      .where(and(
        eq(automationRulesTable.id, Number(req.params.id)),
        eq(automationRulesTable.workspaceId, workspaceId),
      )).returning();

    if (!updated) return res.status(404).json({ error: "Rule not found" });
    return res.json(updated);
  } catch (err) {
    req.log.error({ err }, "PauseAutomationRule error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/automation/rules/:id/resume", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const [updated] = await db.update(automationRulesTable)
      .set({ active: true })
      .where(and(
        eq(automationRulesTable.id, Number(req.params.id)),
        eq(automationRulesTable.workspaceId, workspaceId),
      )).returning();

    if (!updated) return res.status(404).json({ error: "Rule not found" });
    return res.json(updated);
  } catch (err) {
    req.log.error({ err }, "ResumeAutomationRule error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Activity Log ────────────────────────────────────────────

router.get("/automation/events", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const ruleId = req.query.ruleId ? Number(req.query.ruleId) : null;

    const conditions = [eq(automationEventsTable.workspaceId, workspaceId)];
    if (ruleId) conditions.push(eq(automationEventsTable.ruleId, ruleId));

    const events = await db.select().from(automationEventsTable)
      .where(and(...conditions))
      .orderBy(desc(automationEventsTable.createdAt))
      .limit(limit);

    return res.json(events);
  } catch (err) {
    req.log.error({ err }, "ListAutomationEvents error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Dry Run ─────────────────────────────────────────────────

async function handleDryRun(req: any, res: any) {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const { ruleIds, windowHours } = req.body;

    const result = await runDryRunSimulation(
      workspaceId,
      Array.isArray(ruleIds) ? ruleIds.map(Number) : undefined,
      typeof windowHours === "number" ? windowHours : 24,
    );

    return res.json(result);
  } catch (err) {
    req.log.error({ err }, "RunAutomationDryRun error");
    return res.status(500).json({ error: "Internal server error" });
  }
}

// Both paths per spec: /automation/rules/dry-run (canonical) and /automation/dry-run (legacy alias)
router.post("/automation/rules/dry-run", requireAuth, handleDryRun);
router.post("/automation/dry-run", requireAuth, handleDryRun);

export default router;
