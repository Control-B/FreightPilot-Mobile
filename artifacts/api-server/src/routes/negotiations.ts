import { Router } from "express";
import { db, loadsTable, driversTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";

const router = Router();

const STRONG_LANES: Record<string, string> = {
  "FL→GA": "strong outbound demand from Florida",
  "GA→TN": "consistent freight corridor with high outbound volume",
  "TN→GA": "solid backhaul market",
  "IL→TX": "high-volume industrial freight lane",
  "TX→CA": "strong westbound demand",
  "CA→TX": "competitive eastbound return rates",
  "OH→TX": "growing industrial corridor",
  "TN→FL": "strong southbound seasonal freight",
  "GA→FL": "dense outbound market",
};

function getLaneContext(originState: string, destState: string): string {
  const key = `${originState}→${destState}`;
  return STRONG_LANES[key] ?? "active freight market with available capacity";
}

function generateNegotiation(load: any, driver: any | null) {
  const rpm = load.loadedMiles ? load.rate / load.loadedMiles : 2.0;
  const laneContext = getLaneContext(load.originState ?? "", load.destinationState ?? "");
  const lane = `${load.originCity}, ${load.originState} → ${load.destinationCity}, ${load.destinationState}`;
  const miles = load.loadedMiles ?? 400;

  const currentOffer = load.rate;
  // Counter: 15-20% above current, rounded to nearest $50
  const counterMultiplier = rpm < 2.0 ? 1.22 : rpm < 2.5 ? 1.18 : 1.15;
  const suggestedCounterOffer = Math.round(currentOffer * counterMultiplier / 50) * 50;
  // First ask: 8% up from current
  const suggestedOffer = Math.round(currentOffer * 1.08 / 50) * 50;
  // Walk-away: driver minimum or 92% of current
  const walkAwayThreshold = driver?.minimumRpm
    ? Math.round(driver.minimumRpm * miles / 50) * 50
    : Math.round(currentOffer * 0.92 / 50) * 50;

  const currentRpm = rpm.toFixed(2);
  const counterRpm = (suggestedCounterOffer / miles).toFixed(2);

  const reasoning = `Current offer of $${currentOffer.toLocaleString()} ($${currentRpm}/mi) is below target for this ${miles}-mile run. ${laneContext.charAt(0).toUpperCase() + laneContext.slice(1)}. Minimal deadhead (${load.deadheadMiles ?? 0} mi), available equipment, and strong on-time history support a stronger rate. Counter at $${suggestedCounterOffer.toLocaleString()} ($${counterRpm}/mi) — your floor is $${walkAwayThreshold.toLocaleString()}.`;

  const callScript = `Hi, this is [Your Name] from [Company Name]. I'm calling about the load from ${load.originCity} to ${load.destinationCity} posted for ${load.pickupDate ?? "the listed pickup date"}.

We're very interested in moving this freight — I have a driver positioned in ${load.originCity} right now, so you'd get guaranteed on-time pickup, no capacity risk.

That said, we need to get to $${suggestedCounterOffer.toLocaleString()} to make the numbers work on our end. Here's why — we've got ${load.deadheadMiles ?? 0} miles of empty running to get there, plus our current costs on this corridor.

Can you get authorization for $${suggestedCounterOffer.toLocaleString()}? We can sign rate confirmation in the next 10 minutes.

[If they say no] — Okay, what's the best you can do? Our absolute floor is $${walkAwayThreshold.toLocaleString()}. Below that we can't cover operating costs and take care of our driver.

[If they meet you] — Perfect, send over the rate confirmation and we'll get the driver rolling.`;

  const emailDraft = `Subject: Rate Discussion — Load ${load.originCity} → ${load.destinationCity} | ${load.pickupDate ?? "Available"}

Hi ${load.brokerName ?? "there"},

Thank you for the load tender from ${load.originCity}, ${load.originState} to ${load.destinationCity}, ${load.destinationState}.

We'd like to move forward on this load but need to discuss the rate:

Current offer: $${currentOffer.toLocaleString()} ($${currentRpm}/mi)
Our counter: $${suggestedCounterOffer.toLocaleString()} ($${counterRpm}/mi)

Why this rate works:
• Driver is currently positioned in ${load.originCity} — guaranteed on-time pickup today
• ${laneContext.charAt(0).toUpperCase() + laneContext.slice(1)}
• Clean safety record with real-time ELD tracking provided
• Rate confirmation and signed BOL/POD within 24 hours of delivery

We can execute paperwork immediately at $${suggestedCounterOffer.toLocaleString()}. Can you get authorization?

Looking forward to working with you on this one.

Best regards,
FreightPilot Dispatch
dispatch@freightpilot.ai | [Phone Number]`;

  const smsDraft = `FreightPilot Dispatch re: ${load.originCity}→${load.destinationCity} (${load.pickupDate ?? "available"}). Your offer $${currentOffer.toLocaleString()} ($${currentRpm}/mi). Counter: $${suggestedCounterOffer.toLocaleString()} ($${counterRpm}/mi). Driver ready in ${load.originCity}. Call [phone] to confirm.`;

  return {
    loadId: load.id,
    lane,
    miles,
    currentOffer,
    currentRpm: parseFloat(currentRpm),
    suggestedOffer,
    suggestedCounterOffer,
    suggestedCounterRpm: parseFloat(counterRpm),
    walkAwayThreshold,
    reasoning,
    callScript,
    emailDraft,
    smsDraft,
  };
}

router.post("/loads/:id/negotiate", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const [load] = await db.select().from(loadsTable)
      .where(and(eq(loadsTable.id, Number(req.params.id)), eq(loadsTable.workspaceId, workspaceId ?? -1)))
      .limit(1);
    if (!load) return res.status(404).json({ error: "Load not found" });

    const driver = load.driverId
      ? (await db.select().from(driversTable).where(eq(driversTable.id, load.driverId)).limit(1))[0] ?? null
      : null;

    const result = generateNegotiation(load, driver);
    return res.json(result);
  } catch (err) {
    req.log.error({ err }, "NegotiateLoad error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
