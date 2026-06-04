import { Router } from "express";
import { db, brokerPacketsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";
import { CreatePacketBody, UpdatePacketBody } from "@workspace/api-zod";

const router = Router();

router.get("/packets", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);
    const packets = await db.select().from(brokerPacketsTable).where(eq(brokerPacketsTable.workspaceId, workspaceId));
    return res.json(packets);
  } catch (err) {
    req.log.error({ err }, "ListPackets error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/packets", requireAuth, async (req: any, res) => {
  const parsed = CreatePacketBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const [packet] = await db.insert(brokerPacketsTable).values({
      ...parsed.data,
      workspaceId,
    }).returning();
    return res.status(201).json(packet);
  } catch (err) {
    req.log.error({ err }, "CreatePacket error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/packets/:id", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const [packet] = await db.select().from(brokerPacketsTable)
      .where(and(eq(brokerPacketsTable.id, Number(req.params.id)), eq(brokerPacketsTable.workspaceId, workspaceId ?? -1)))
      .limit(1);
    if (!packet) return res.status(404).json({ error: "Not found" });
    return res.json(packet);
  } catch (err) {
    req.log.error({ err }, "GetPacket error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/packets/:id", requireAuth, async (req: any, res) => {
  const parsed = UpdatePacketBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const updateData: Record<string, any> = {};
    for (const [key, val] of Object.entries(parsed.data)) {
      if (val !== undefined) updateData[key] = val;
    }

    const [packet] = await db.update(brokerPacketsTable)
      .set(updateData)
      .where(and(eq(brokerPacketsTable.id, Number(req.params.id)), eq(brokerPacketsTable.workspaceId, workspaceId ?? -1)))
      .returning();
    if (!packet) return res.status(404).json({ error: "Not found" });
    return res.json(packet);
  } catch (err) {
    req.log.error({ err }, "UpdatePacket error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
