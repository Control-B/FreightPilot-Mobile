import { Router } from "express";
import { db, outreachRulesTable, outreachAttemptsTable } from "@workspace/db";
import { eq, and, desc, inArray } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";
import { runOutreachEvaluation, getSimulatedReply } from "../lib/outreach-service";

const router = Router();

// ── Rules ────────────────────────────────────────────────

router.get("/outreach/rules", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);
    const rules = await db.select().from(outreachRulesTable)
      .where(eq(outreachRulesTable.workspaceId, workspaceId))
      .orderBy(desc(outreachRulesTable.createdAt));
    return res.json(rules);
  } catch (err) {
    req.log.error({ err }, "ListOutreachRules error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/outreach/rules", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const { name, minScore, minRpm, equipmentTypes, autoSend } = req.body;
    if (!name || typeof name !== "string") return res.status(400).json({ error: "name is required" });

    const [rule] = await db.insert(outreachRulesTable).values({
      workspaceId,
      name: name.trim(),
      minScore: Number(minScore ?? 75),
      minRpm: Number(minRpm ?? 2.0),
      equipmentTypes: Array.isArray(equipmentTypes) ? equipmentTypes : [],
      autoSend: Boolean(autoSend ?? false),
      active: true,
    }).returning();

    // Evaluate existing load board results against this new rule
    runOutreachEvaluation(workspaceId).catch(err => req.log.error({ err }, "Post-create outreach eval failed"));

    return res.status(201).json(rule);
  } catch (err) {
    req.log.error({ err }, "CreateOutreachRule error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/outreach/rules/:id", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const { name, minScore, minRpm, equipmentTypes, autoSend, active } = req.body;
    const updates: Record<string, unknown> = {};
    if (name !== undefined) updates.name = String(name).trim();
    if (minScore !== undefined) updates.minScore = Number(minScore);
    if (minRpm !== undefined) updates.minRpm = Number(minRpm);
    if (equipmentTypes !== undefined) updates.equipmentTypes = Array.isArray(equipmentTypes) ? equipmentTypes : [];
    if (autoSend !== undefined) updates.autoSend = Boolean(autoSend);
    if (active !== undefined) updates.active = Boolean(active);

    const [rule] = await db.update(outreachRulesTable)
      .set(updates)
      .where(and(eq(outreachRulesTable.id, Number(req.params.id)), eq(outreachRulesTable.workspaceId, workspaceId)))
      .returning();

    if (!rule) return res.status(404).json({ error: "Rule not found" });
    return res.json(rule);
  } catch (err) {
    req.log.error({ err }, "UpdateOutreachRule error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/outreach/rules/:id", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    await db.delete(outreachRulesTable)
      .where(and(eq(outreachRulesTable.id, Number(req.params.id)), eq(outreachRulesTable.workspaceId, workspaceId)));
    return res.json({ message: "Rule deleted" });
  } catch (err) {
    req.log.error({ err }, "DeleteOutreachRule error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Queue ────────────────────────────────────────────────

router.get("/outreach/queue", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json({ items: [], stats: null });

    const allAttempts = await db.select().from(outreachAttemptsTable)
      .where(eq(outreachAttemptsTable.workspaceId, workspaceId))
      .orderBy(desc(outreachAttemptsTable.createdAt));

    const queue = allAttempts.filter(a => ["draft", "sent"].includes(a.status));

    const stats = {
      drafts: allAttempts.filter(a => a.status === "draft").length,
      sent: allAttempts.filter(a => a.status === "sent").length,
      replied: allAttempts.filter(a => a.status === "replied").length,
      booked: allAttempts.filter(a => a.status === "booked").length,
      total: allAttempts.length,
    };

    return res.json({ items: queue, stats });
  } catch (err) {
    req.log.error({ err }, "GetOutreachQueue error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── History ───────────────────────────────────────────────

router.get("/outreach/history", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    let attempts = await db.select().from(outreachAttemptsTable)
      .where(eq(outreachAttemptsTable.workspaceId, workspaceId))
      .orderBy(desc(outreachAttemptsTable.createdAt));

    if (req.query.loadId) {
      attempts = attempts.filter(a => a.loadId === Number(req.query.loadId));
    }
    if (req.query.loadBoardResultId) {
      attempts = attempts.filter(a => a.loadBoardResultId === Number(req.query.loadBoardResultId));
    }
    if (req.query.status) {
      const statuses = String(req.query.status).split(",");
      attempts = attempts.filter(a => statuses.includes(a.status));
    }

    return res.json(attempts);
  } catch (err) {
    req.log.error({ err }, "ListOutreachHistory error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

// ── Attempt actions ──────────────────────────────────────

router.post("/outreach/attempts/:id/send", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const [updated] = await db.update(outreachAttemptsTable)
      .set({ status: "sent", sentAt: new Date() })
      .where(and(
        eq(outreachAttemptsTable.id, Number(req.params.id)),
        eq(outreachAttemptsTable.workspaceId, workspaceId),
        inArray(outreachAttemptsTable.status, ["draft"]),
      )).returning();

    if (!updated) return res.status(404).json({ error: "Attempt not found or already sent" });
    return res.json(updated);
  } catch (err) {
    req.log.error({ err }, "SendOutreachAttempt error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/outreach/attempts/:id/dismiss", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const [updated] = await db.update(outreachAttemptsTable)
      .set({ status: "dismissed" })
      .where(and(
        eq(outreachAttemptsTable.id, Number(req.params.id)),
        eq(outreachAttemptsTable.workspaceId, workspaceId),
      )).returning();

    if (!updated) return res.status(404).json({ error: "Attempt not found" });
    return res.json({ message: "Dismissed" });
  } catch (err) {
    req.log.error({ err }, "DismissOutreachAttempt error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/outreach/attempts/:id/simulate-reply", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const [attempt] = await db.select().from(outreachAttemptsTable)
      .where(and(
        eq(outreachAttemptsTable.id, Number(req.params.id)),
        eq(outreachAttemptsTable.workspaceId, workspaceId),
      )).limit(1);

    if (!attempt) return res.status(404).json({ error: "Attempt not found" });
    if (attempt.status !== "sent") return res.status(400).json({ error: "Can only simulate reply on sent attempts" });

    const { text, resultStatus } = getSimulatedReply(attempt.id, attempt.rate, attempt.counterRate);

    const [updated] = await db.update(outreachAttemptsTable)
      .set({ status: resultStatus, simulatedReply: text, repliedAt: new Date() })
      .where(eq(outreachAttemptsTable.id, attempt.id))
      .returning();

    return res.json(updated);
  } catch (err) {
    req.log.error({ err }, "SimulateOutreachReply error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
