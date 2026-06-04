import { Router } from "express";
import { db, workspacesTable, workspaceMembersTable, usersTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "./auth";
import { CreateWorkspaceBody, InviteToWorkspaceBody } from "@workspace/api-zod";

const router = Router();

async function getWorkspaceId(userId: number): Promise<number | null> {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  return user?.workspaceId ?? null;
}

router.get("/workspaces", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);
    const workspaces = await db.select().from(workspacesTable).where(eq(workspacesTable.id, workspaceId));
    return res.json(workspaces);
  } catch (err) {
    req.log.error({ err }, "ListWorkspaces error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/workspaces", requireAuth, async (req: any, res) => {
  const parsed = CreateWorkspaceBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const [workspace] = await db.insert(workspacesTable).values({
      ...parsed.data,
      ownerId: req.userId,
    }).returning();

    await db.insert(workspaceMembersTable).values({
      workspaceId: workspace.id,
      userId: req.userId,
      role: "admin",
    });
    await db.update(usersTable).set({ workspaceId: workspace.id }).where(eq(usersTable.id, req.userId));

    return res.status(201).json(workspace);
  } catch (err) {
    req.log.error({ err }, "CreateWorkspace error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/workspaces/:id", requireAuth, async (req: any, res) => {
  try {
    const [workspace] = await db.select().from(workspacesTable).where(eq(workspacesTable.id, Number(req.params.id))).limit(1);
    if (!workspace) return res.status(404).json({ error: "Not found" });
    return res.json(workspace);
  } catch (err) {
    req.log.error({ err }, "GetWorkspace error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/workspaces/:id/invite", requireAuth, async (req: any, res) => {
  const parsed = InviteToWorkspaceBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.email, parsed.data.email)).limit(1);
    if (!user) return res.status(404).json({ error: "User not found" });

    await db.insert(workspaceMembersTable).values({
      workspaceId: Number(req.params.id),
      userId: user.id,
      role: parsed.data.role,
    }).onConflictDoNothing();

    return res.json({ message: "Invited successfully" });
  } catch (err) {
    req.log.error({ err }, "InviteToWorkspace error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/workspaces/:id/members", requireAuth, async (req: any, res) => {
  try {
    const members = await db.select({
      id: workspaceMembersTable.id,
      userId: workspaceMembersTable.userId,
      workspaceId: workspaceMembersTable.workspaceId,
      role: workspaceMembersTable.role,
      user: {
        id: usersTable.id,
        email: usersTable.email,
        name: usersTable.name,
        role: usersTable.role,
        workspaceId: usersTable.workspaceId,
        createdAt: usersTable.createdAt,
      },
    })
    .from(workspaceMembersTable)
    .leftJoin(usersTable, eq(workspaceMembersTable.userId, usersTable.id))
    .where(eq(workspaceMembersTable.workspaceId, Number(req.params.id)));

    return res.json(members);
  } catch (err) {
    req.log.error({ err }, "ListWorkspaceMembers error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export { getWorkspaceId };
export default router;
