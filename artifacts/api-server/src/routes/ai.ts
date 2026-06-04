import { Router } from "express";
import { db, aiMessagesTable, loadsTable, driversTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";
import { AiChatBody } from "@workspace/api-zod";
import crypto from "crypto";

const router = Router();

function generateMockResponse(message: string, load: any | null, driver: any | null): string {
  const lm = message.toLowerCase();

  if (lm.includes("score") || lm.includes("good") || lm.includes("bad") || lm.includes("worth")) {
    if (load) {
      const rpm = load.loadedMiles ? (load.rate / load.loadedMiles).toFixed(2) : "N/A";
      return `Based on my analysis of load #${load.id} from ${load.originCity}, ${load.originState} to ${load.destinationCity}, ${load.destinationState}:\n\n**Rate Analysis:** $${load.rate.toLocaleString()} at ${rpm}/mi. ${Number(rpm) >= 2.5 ? "This is a solid rate for the current market." : "This rate is below market average — consider negotiating up."}\n\n**Recommendation:** ${load.score && load.score >= 70 ? "This load is worth taking. Book it." : "Consider negotiating a higher rate before committing."}\n\n**Key factors:** Equipment match (${load.equipmentType}), pickup feasibility, and broker reputation all factor into the final score.`;
    }
    return "Please select a specific load to analyze, or share the load details (origin, destination, rate, miles) and I'll score it for you.";
  }

  if (lm.includes("negotiate") || lm.includes("email") || lm.includes("broker")) {
    if (load) {
      return `Here's a negotiation angle for load #${load.id}:\n\n**Subject:** Rate Discussion - ${load.originCity} to ${load.destinationCity}\n\nHi ${load.brokerName || "there"},\n\nWe're interested in the ${load.originCity}→${load.destinationCity} load but need to work on the rate. Based on current fuel costs and market conditions, we'd need $${Math.round(load.rate * 1.08).toLocaleString()} to make this work profitably.\n\nOur driver is ready and experienced on this lane. We can guarantee on-time pickup.\n\nLet me know if we can make this work.\n\nFreightPilot Dispatch`;
    }
    return "Select a specific load to draft a negotiation email, or share the broker's offer and I'll help you craft a response.";
  }

  if (lm.includes("reload") || lm.includes("next load") || lm.includes("after")) {
    return "For optimal reload strategy, I recommend targeting loads within 150 miles of your delivery point. The Southeast corridor (Atlanta→Charlotte→Nashville) has strong outbound freight this week. Also check the Dallas→Houston backhaul — rates are running $2.80-3.20/mi with good brokers.";
  }

  if (lm.includes("revenue") || lm.includes("summary") || lm.includes("week")) {
    return "Based on your recent activity, your fleet is averaging $2.45/mi gross. Your top performer is running the Chicago-Atlanta corridor. To improve weekly revenue, focus on minimizing deadhead under 10% and targeting $3.00+ RPM loads. The Southeast market is currently the strongest for your equipment types.";
  }

  if (lm.includes("driver") || lm.includes("sms") || lm.includes("offer")) {
    if (driver) {
      return `Draft SMS for ${driver.name}:\n\n"Hey ${driver.name.split(" ")[0]}, we have a load for you. ${load ? `${load.originCity} → ${load.destinationCity}, pickup ${load.pickupDate}. Rate: $${load.rate.toLocaleString()}. Let me know if you can take it.` : "Check your load offers in the app. Reply YES to accept."}"`; 
    }
    return "Select a driver to draft a personalized load offer SMS.";
  }

  if (lm.includes("compliance") || lm.includes("document") || lm.includes("expir")) {
    return "Compliance Alert: Review your driver documents — insurance certificates expire 30 days from now for 2 drivers. Also, 1 driver is missing their W9 which is required for invoicing. I recommend addressing these before booking new loads to avoid broker issues.";
  }

  if (lm.includes("hello") || lm.includes("hi ") || lm.includes("help")) {
    return "Hello! I'm your FreightPilot AI assistant. I can help you:\n\n• **Analyze loads** — score them, compare rates\n• **Draft broker messages** — negotiation emails, counteroffers\n• **Reload strategy** — suggest next loads after delivery\n• **Driver communications** — SMS drafts, load offers\n• **Revenue insights** — weekly summaries, lane performance\n• **Compliance** — track expiring documents\n\nWhat would you like help with today?";
  }

  return `I understand you're asking about: "${message}"\n\nI can help with load analysis, broker negotiations, reload suggestions, revenue summaries, and driver communications. Try asking me to analyze a specific load, draft an email, or suggest a reload strategy after your current delivery.`;
}

router.post("/ai/chat", requireAuth, async (req: any, res) => {
  const parsed = AiChatBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const sessionId = parsed.data.sessionId || crypto.randomUUID();

    let load = null;
    if (parsed.data.loadId) {
      [load] = await db.select().from(loadsTable).where(eq(loadsTable.id, parsed.data.loadId)).limit(1);
    }
    let driver = null;
    if (parsed.data.driverId) {
      [driver] = await db.select().from(driversTable).where(eq(driversTable.id, parsed.data.driverId)).limit(1);
    }

    // Save user message
    await db.insert(aiMessagesTable).values({
      workspaceId,
      sessionId,
      role: "user",
      content: parsed.data.message,
      loadId: parsed.data.loadId ?? null,
      driverId: parsed.data.driverId ?? null,
    });

    const reply = generateMockResponse(parsed.data.message, load, driver);

    // Save assistant message
    await db.insert(aiMessagesTable).values({
      workspaceId,
      sessionId,
      role: "assistant",
      content: reply,
      loadId: parsed.data.loadId ?? null,
      driverId: parsed.data.driverId ?? null,
    });

    return res.json({ reply, sessionId });
  } catch (err) {
    req.log.error({ err }, "AiChat error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/ai/messages", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    let messages = await db.select().from(aiMessagesTable).where(eq(aiMessagesTable.workspaceId, workspaceId));
    if (req.query.sessionId) {
      messages = messages.filter(m => m.sessionId === req.query.sessionId);
    }
    return res.json(messages.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()));
  } catch (err) {
    req.log.error({ err }, "ListAiMessages error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
