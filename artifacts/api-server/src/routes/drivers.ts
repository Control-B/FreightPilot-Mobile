import { Router } from "express";
import { db, driversTable, complianceItemsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";
import { CreateDriverBody, UpdateDriverBody } from "@workspace/api-zod";

const router = Router();

router.get("/drivers", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);
    const drivers = await db.select().from(driversTable).where(eq(driversTable.workspaceId, workspaceId));
    return res.json(drivers);
  } catch (err) {
    req.log.error({ err }, "ListDrivers error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/drivers", requireAuth, async (req: any, res) => {
  const parsed = CreateDriverBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed", details: parsed.error.issues });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace found" });

    const [driver] = await db.insert(driversTable).values({
      ...parsed.data,
      workspaceId,
    }).returning();

    // Auto-create compliance items for driver
    const itemTypes = ["insurance", "w9", "mc_authority", "dot_authority", "factoring_letter", "registration", "driver_license"];
    await db.insert(complianceItemsTable).values(
      itemTypes.map(itemType => ({
        workspaceId,
        driverId: driver.id,
        itemType,
        status: "missing",
      }))
    );

    return res.status(201).json(driver);
  } catch (err) {
    req.log.error({ err }, "CreateDriver error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/drivers/:id", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const [driver] = await db.select().from(driversTable)
      .where(and(eq(driversTable.id, Number(req.params.id)), eq(driversTable.workspaceId, workspaceId ?? -1)))
      .limit(1);
    if (!driver) return res.status(404).json({ error: "Driver not found" });
    return res.json(driver);
  } catch (err) {
    req.log.error({ err }, "GetDriver error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/drivers/:id", requireAuth, async (req: any, res) => {
  const parsed = UpdateDriverBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const updateData: Record<string, any> = {};
    for (const [key, val] of Object.entries(parsed.data)) {
      if (val !== null && val !== undefined) updateData[key] = val;
    }

    const [driver] = await db.update(driversTable)
      .set(updateData)
      .where(and(eq(driversTable.id, Number(req.params.id)), eq(driversTable.workspaceId, workspaceId ?? -1)))
      .returning();

    if (!driver) return res.status(404).json({ error: "Driver not found" });
    return res.json(driver);
  } catch (err) {
    req.log.error({ err }, "UpdateDriver error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/drivers/:id", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    await db.delete(driversTable)
      .where(and(eq(driversTable.id, Number(req.params.id)), eq(driversTable.workspaceId, workspaceId ?? -1)));
    return res.json({ message: "Driver deleted" });
  } catch (err) {
    req.log.error({ err }, "DeleteDriver error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/drivers/:id/compliance", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const items = await db.select().from(complianceItemsTable)
      .where(and(
        eq(complianceItemsTable.driverId, Number(req.params.id)),
        eq(complianceItemsTable.workspaceId, workspaceId ?? -1)
      ));

    const hasExpired = items.some(i => i.status === "expired");
    const hasMissing = items.some(i => i.status === "missing");
    const hasExpiringSoon = items.some(i => i.status === "expiring_soon");
    let overall = "complete";
    if (hasExpired) overall = "expired";
    else if (hasMissing) overall = "missing";
    else if (hasExpiringSoon) overall = "expiring_soon";

    return res.json({ driverId: Number(req.params.id), overall, items });
  } catch (err) {
    req.log.error({ err }, "GetDriverCompliance error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
