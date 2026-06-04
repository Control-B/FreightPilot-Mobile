import { Router } from "express";
import { db, documentsTable, activityItemsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";
import { CreateDocumentBody, UpdateDocumentBody } from "@workspace/api-zod";

const router = Router();

router.get("/documents", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    let docs = await db.select().from(documentsTable).where(eq(documentsTable.workspaceId, workspaceId));

    if (req.query.driverId) docs = docs.filter(d => d.driverId === Number(req.query.driverId));
    if (req.query.docType) docs = docs.filter(d => d.docType === req.query.docType);

    return res.json(docs);
  } catch (err) {
    req.log.error({ err }, "ListDocuments error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/documents", requireAuth, async (req: any, res) => {
  const parsed = CreateDocumentBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const [doc] = await db.insert(documentsTable).values({
      ...parsed.data,
      workspaceId,
      status: "complete",
    }).returning();

    await db.insert(activityItemsTable).values({
      workspaceId,
      type: "document_uploaded",
      description: `Document uploaded: ${parsed.data.docType.replace(/_/g, " ")} for driver #${parsed.data.driverId}`,
      driverId: parsed.data.driverId,
    });

    return res.status(201).json(doc);
  } catch (err) {
    req.log.error({ err }, "CreateDocument error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/documents/:id", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const [doc] = await db.select().from(documentsTable)
      .where(and(eq(documentsTable.id, Number(req.params.id)), eq(documentsTable.workspaceId, workspaceId ?? -1)))
      .limit(1);
    if (!doc) return res.status(404).json({ error: "Not found" });
    return res.json(doc);
  } catch (err) {
    req.log.error({ err }, "GetDocument error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/documents/:id", requireAuth, async (req: any, res) => {
  const parsed = UpdateDocumentBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const updateData: Record<string, any> = {};
    for (const [key, val] of Object.entries(parsed.data)) {
      if (val !== undefined) updateData[key] = val;
    }

    const [doc] = await db.update(documentsTable)
      .set(updateData)
      .where(and(eq(documentsTable.id, Number(req.params.id)), eq(documentsTable.workspaceId, workspaceId ?? -1)))
      .returning();
    if (!doc) return res.status(404).json({ error: "Not found" });
    return res.json(doc);
  } catch (err) {
    req.log.error({ err }, "UpdateDocument error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/documents/:id", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    await db.delete(documentsTable)
      .where(and(eq(documentsTable.id, Number(req.params.id)), eq(documentsTable.workspaceId, workspaceId ?? -1)));
    return res.json({ message: "Document deleted" });
  } catch (err) {
    req.log.error({ err }, "DeleteDocument error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
