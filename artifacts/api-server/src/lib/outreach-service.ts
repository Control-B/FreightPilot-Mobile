import { db, outreachRulesTable, outreachAttemptsTable, loadBoardResultsTable } from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import { logger } from "./logger";

const LANE_CONTEXT: Record<string, string> = {
  "TX→CA": "strong westbound demand with limited capacity",
  "CA→TX": "competitive eastbound return corridor",
  "IL→TX": "high-volume industrial freight lane",
  "FL→NY": "busy northeast-bound seasonal market",
  "NY→FL": "southbound snowbird corridor",
  "GA→TX": "active southern freight market",
  "TN→FL": "strong southbound demand",
  "OH→TX": "growing industrial corridor",
  "TX→FL": "Gulf Coast distribution lane",
};

function getLaneContext(originState: string, destState: string): string {
  return LANE_CONTEXT[`${originState}→${destState}`] ?? "active freight market with available capacity";
}

export function generateOutreachDraft(result: {
  originCity: string; originState: string;
  destinationCity: string; destinationState: string;
  rate: number; loadedMiles: number | null;
  deadheadMiles: number | null; brokerName: string | null;
  pickupDate: string; equipmentType: string;
}): { subject: string; content: string; counterRate: number; counterRpm: number } {
  const miles = result.loadedMiles ?? 400;
  const rpm = miles > 0 ? result.rate / miles : 0;
  const multiplier = rpm < 2.0 ? 1.22 : rpm < 2.5 ? 1.18 : 1.15;
  const counterRate = Math.round(result.rate * multiplier / 50) * 50;
  const counterRpm = miles > 0 ? counterRate / miles : 0;
  const laneContext = getLaneContext(result.originState, result.destinationState);
  const broker = result.brokerName ?? "there";
  const lane = `${result.originCity}, ${result.originState} → ${result.destinationCity}, ${result.destinationState}`;

  const subject = `Rate Discussion — ${result.originCity} → ${result.destinationCity} | ${result.pickupDate}`;

  const content = `Subject: ${subject}

Hi ${broker},

Thank you for the load tender from ${result.originCity}, ${result.originState} to ${result.destinationCity}, ${result.destinationState}.

We'd like to move forward on this load but need to discuss the rate:

Current offer: $${result.rate.toLocaleString()} ($${rpm.toFixed(2)}/mi)
Our counter:   $${counterRate.toLocaleString()} ($${counterRpm.toFixed(2)}/mi)

Why this rate works:
• Driver currently positioned in ${result.originCity} — guaranteed on-time pickup
• ${laneContext.charAt(0).toUpperCase() + laneContext.slice(1)}
• ${result.deadheadMiles ? result.deadheadMiles + " mi deadhead accounted for in our cost structure" : "Minimal empty miles to get to shipper"}
• Clean safety record with real-time ELD tracking and signed BOL/POD within 24h of delivery

We can execute paperwork immediately at $${counterRate.toLocaleString()}. Can you get authorization?

Looking forward to working together on this one.

Best regards,
FreightPilot Dispatch
dispatch@freightpilot.ai`;

  return { subject, content, counterRate, counterRpm: parseFloat(counterRpm.toFixed(2)) };
}

const SIMULATED_REPLIES = [
  {
    text: (rate: number, counter: number) =>
      `Hi — we can move forward at $${counter.toLocaleString()}. Sending rate conf now, can you dispatch today?`,
    resultStatus: "booked" as const,
  },
  {
    text: (rate: number, counter: number) =>
      `Our rate is firm at $${rate.toLocaleString()}. If you can accept that, send the signed RC over.`,
    resultStatus: "replied" as const,
  },
  {
    text: (rate: number, counter: number) =>
      `I have another carrier at $${Math.round(rate * 1.05 / 50) * 50}. Can you match or come close?`,
    resultStatus: "replied" as const,
  },
  {
    text: (rate: number, counter: number) =>
      `Split the difference — I can do $${Math.round((rate + counter) / 2 / 50) * 50}. Does that work?`,
    resultStatus: "replied" as const,
  },
  {
    text: (rate: number, _counter: number) =>
      `Load's already covered — sorry. I'll keep your number for future loads out of this lane.`,
    resultStatus: "replied" as const,
  },
  {
    text: (rate: number, counter: number) =>
      `$${counter.toLocaleString()} works. Can you get the driver to the shipper by 08:00? Sending RC shortly.`,
    resultStatus: "booked" as const,
  },
];

export function getSimulatedReply(attemptId: number, rate: number, counter: number): { text: string; resultStatus: "booked" | "replied" } {
  const pick = SIMULATED_REPLIES[attemptId % SIMULATED_REPLIES.length];
  return { text: pick.text(rate, counter), resultStatus: pick.resultStatus };
}

export async function runOutreachEvaluation(workspaceId: number): Promise<void> {
  const rules = await db.select().from(outreachRulesTable)
    .where(and(eq(outreachRulesTable.workspaceId, workspaceId), eq(outreachRulesTable.active, true)));

  if (rules.length === 0) return;

  const results = await db.select().from(loadBoardResultsTable)
    .where(and(
      eq(loadBoardResultsTable.workspaceId, workspaceId),
      inArray(loadBoardResultsTable.status, ["new"]),
    ));

  let drafted = 0;
  let autoSent = 0;

  for (const rule of rules) {
    for (const result of results) {
      const rpm = result.loadedMiles && result.loadedMiles > 0 ? result.rate / result.loadedMiles : 0;
      const score = result.matchScore ?? 0;

      if (score < rule.minScore) continue;
      if (rpm < rule.minRpm) continue;
      if (rule.equipmentTypes.length > 0 && !rule.equipmentTypes.includes(result.equipmentType)) continue;

      // Check for duplicate attempt
      const existing = await db.select({ id: outreachAttemptsTable.id })
        .from(outreachAttemptsTable)
        .where(and(
          eq(outreachAttemptsTable.ruleId, rule.id),
          eq(outreachAttemptsTable.loadBoardResultId, result.id),
        )).limit(1);

      if (existing.length > 0) continue;

      const { subject, content, counterRate, counterRpm } = generateOutreachDraft(result);
      const status = rule.autoSend ? "sent" : "draft";

      await db.insert(outreachAttemptsTable).values({
        workspaceId,
        ruleId: rule.id,
        loadBoardResultId: result.id,
        lane: `${result.originCity}, ${result.originState} → ${result.destinationCity}, ${result.destinationState}`,
        brokerName: result.brokerName,
        rate: result.rate,
        counterRate,
        counterRpm,
        equipmentType: result.equipmentType,
        matchScore: result.matchScore,
        draftSubject: subject,
        draftContent: content,
        status,
        sentAt: rule.autoSend ? new Date() : null,
      });

      if (rule.autoSend) autoSent++; else drafted++;
    }
  }

  if (drafted + autoSent > 0) {
    logger.info({ workspaceId, drafted, autoSent }, "Outreach evaluation complete");
  }
}
