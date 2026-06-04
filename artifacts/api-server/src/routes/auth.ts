import { Router } from "express";
import { db, usersTable, workspacesTable, workspaceMembersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { RegisterBody, LoginBody } from "@workspace/api-zod";

const router = Router();

// Simple in-memory token store (production would use Redis/DB)
const tokenStore = new Map<string, number>(); // token -> userId

export function getUserIdFromToken(token: string): number | null {
  return tokenStore.get(token) ?? null;
}

export function requireAuth(req: any, res: any, next: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const token = auth.slice(7);
  const userId = getUserIdFromToken(token);
  if (!userId) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
  req.userId = userId;
  next();
}

router.post("/auth/register", async (req, res) => {
  const parsed = RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed", details: parsed.error.issues });
  }
  const { email, password, name, role } = parsed.data;

  try {
    const existing = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
    if (existing.length > 0) {
      return res.status(400).json({ error: "Email already registered" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [user] = await db.insert(usersTable).values({
      email,
      passwordHash,
      name,
      role: role as string,
    }).returning();

    // Create default workspace if admin/dispatcher
    let workspace = null;
    if (role === "admin" || role === "dispatcher") {
      [workspace] = await db.insert(workspacesTable).values({
        name: `${name}'s Workspace`,
        ownerId: user.id,
        dispatchFeePercent: 10,
      }).returning();

      await db.update(usersTable).set({ workspaceId: workspace.id }).where(eq(usersTable.id, user.id));

      await db.insert(workspaceMembersTable).values({
        workspaceId: workspace.id,
        userId: user.id,
        role: role as string,
      });
    }

    const token = crypto.randomBytes(32).toString("hex");
    tokenStore.set(token, user.id);

    const { passwordHash: _, ...userOut } = user;
    return res.status(201).json({ user: { ...userOut, workspaceId: workspace?.id ?? null }, token });
  } catch (err) {
    req.log.error({ err }, "Register error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/auth/login", async (req, res) => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Validation failed" });
  }
  const { email, password } = parsed.data;

  try {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
    if (!user) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = crypto.randomBytes(32).toString("hex");
    tokenStore.set(token, user.id);

    const { passwordHash: _, ...userOut } = user;
    return res.json({ user: userOut, token });
  } catch (err) {
    req.log.error({ err }, "Login error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/auth/logout", requireAuth, async (req: any, res) => {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) {
    tokenStore.delete(auth.slice(7));
  }
  return res.json({ message: "Logged out" });
});

router.get("/auth/me", requireAuth, async (req: any, res) => {
  try {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId)).limit(1);
    if (!user) return res.status(401).json({ error: "User not found" });
    const { passwordHash: _, ...userOut } = user;
    return res.json(userOut);
  } catch (err) {
    req.log.error({ err }, "GetMe error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
