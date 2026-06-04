import { Router } from "express";
import { db, complianceItemsTable, activityItemsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";
import { UpdateComplianceItemBody } from "@workspace/api-zod";

const router = Router();

router.get("/compliance", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    let items = await db.select().from(complianceItemsTable).where(eq(complianceItemsTable.workspaceId, workspaceId));

    if (req.query.driverId) items = items.filter(i => i.driverId === Number(req.query.driverId));
    if (req.query.status) items = items.filter(i => i.status === req.query.status);

    return res.json(items);
  } catch (err) {
    req.log.error({ err }, "ListComplianceItems error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/compliance/summary", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json({ total: 0, complete: 0, missing: 0, expiringSoon: 0, expired: 0, urgentItems: [] });

    const items = await db.select().from(complianceItemsTable).where(eq(complianceItemsTable.workspaceId, workspaceId));

    const complete = items.filter(i => i.status === "complete").length;
    const missing = items.filter(i => i.status === "missing").length;
    const expiringSoon = items.filter(i => i.status === "expiring_soon").length;
    const expired = items.filter(i => i.status === "expired").length;
    const urgentItems = items.filter(i => i.status === "expired" || i.status === "expiring_soon").slice(0, 5);

    return res.json({ total: items.length, complete, missing, expiringSoon, expired, urgentItems });
  } catch (err) {
    req.log.error({ err }, "GetComplianceSummary error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/compliance/:id", requireAuth, async (req: any, res) => {
  const parsed = UpdateComplianceItemBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const updateData: Record<string, any> = {};
    for (const [key, val] of Object.entries(parsed.data)) {
      if (val !== undefined) updateData[key] = val;
    }

    const [item] = await db.update(complianceItemsTable)
      .set(updateData)
      .where(and(eq(complianceItemsTable.id, Number(req.params.id)), eq(complianceItemsTable.workspaceId, workspaceId ?? -1)))
      .returning();

    if (!item) return res.status(404).json({ error: "Not found" });
    return res.json(item);
  } catch (err) {
    req.log.error({ err }, "UpdateComplianceItem error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
