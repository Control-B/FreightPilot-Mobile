import { Router } from "express";
import { db, loadsTable, driversTable, revenueRecordsTable, activityItemsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";
import {
  CreateLoadBody, UpdateLoadBody, UpdateLoadStatusBody, GenerateBrokerMessageBody
} from "@workspace/api-zod";
import { triggerNotificationForLoad } from "../lib/notification-service";

const router = Router();

function scoreLoad(load: any, driver: any | null): {
  totalScore: number;
  grade: string;
  breakdown: any;
} {
  const ratePerMile = load.loadedMiles && load.loadedMiles > 0
    ? load.rate / load.loadedMiles
    : 0;

  const rpmScore = Math.min(25, Math.max(0, (ratePerMile / 3) * 25));

  const deadheadRatio = load.deadheadMiles && load.loadedMiles
    ? load.deadheadMiles / load.loadedMiles
    : 0;
  const deadheadPenalty = Math.min(15, deadheadRatio * 15);

  const equipmentMatch = driver && driver.equipmentType === load.equipmentType ? 15 : 5;

  const driverMatch = driver && driver.minimumRpm
    ? (ratePerMile >= driver.minimumRpm ? 15 : Math.max(0, 15 - (driver.minimumRpm - ratePerMile) * 5))
    : 10;

  const pickupFeasibility = 10;
  const deliveryFeasibility = 10;
  const reloadPotential = 5;
  const brokerReputation = 5;
  const estimatedFuelCost = load.loadedMiles ? Math.min(5, 5 - (load.loadedMiles * 0.55) / load.rate * 5) : 5;

  const total = Math.round(
    rpmScore + equipmentMatch + driverMatch + pickupFeasibility +
    deliveryFeasibility + reloadPotential + brokerReputation + estimatedFuelCost - deadheadPenalty
  );

  const totalScore = Math.min(100, Math.max(0, total));
  let grade = "Reject";
  if (totalScore >= 85) grade = "Excellent";
  else if (totalScore >= 70) grade = "Good";
  else if (totalScore >= 50) grade = "Weak";

  return {
    totalScore,
    grade,
    breakdown: {
      ratePerMile,
      deadheadPenalty,
      driverMatch,
      equipmentMatch,
      pickupFeasibility,
      deliveryFeasibility,
      reloadPotential,
      brokerReputation,
      estimatedFuelCost,
    },
  };
}

function generateBrokerDraft(messageType: string, load: any): { subject: string | null; content: string } {
  const lane = `${load.originCity}, ${load.originState} to ${load.destinationCity}, ${load.destinationState}`;
  const rate = `$${load.rate.toLocaleString()}`;
  const rpm = load.loadedMiles ? `$${(load.rate / load.loadedMiles).toFixed(2)}/mi` : "N/A";

  switch (messageType) {
    case "negotiation_email":
      return {
        subject: `Load Inquiry - ${lane}`,
        content: `Hi ${load.brokerName || "there"},\n\nWe reviewed the load from ${lane} on ${load.pickupDate}.\n\nCurrent rate: ${rate} (${rpm})\n\nWe believe this lane warrants a stronger rate given current market conditions. We'd like to discuss moving this to ${rate} + 10%. Our driver is available and ready.\n\nPlease let me know if we can move forward.\n\nBest,\nFreightPilot Dispatch`,
      };
    case "counteroffer":
      return {
        subject: `Counter Offer - ${lane}`,
        content: `Hi ${load.brokerName || "there"},\n\nThank you for the offer on the ${lane} load. We'd like to counter at $${Math.round(load.rate * 1.08).toLocaleString()} flat. Our driver is experienced on this lane and we guarantee on-time pickup.\n\nLet me know if we have a deal.\n\nBest,\nFreightPilot Dispatch`,
      };
    case "driver_sms":
      return {
        subject: null,
        content: `New load offered: ${lane}. Pickup: ${load.pickupDate}. Rate: ${rate} (${rpm}). Equipment: ${load.equipmentType}. Weight: ${load.weight ? load.weight.toLocaleString() + " lbs" : "TBD"}. Reply YES to accept.`,
      };
    case "check_call":
      return {
        subject: null,
        content: `Check call update for load ${load.id}: Driver is currently en route from ${load.originCity}, ${load.originState} to ${load.destinationCity}, ${load.destinationState}. On schedule for delivery. No issues to report.`,
      };
    case "pod_request":
      return {
        subject: `POD Request - Load ${load.id}`,
        content: `Hi ${load.brokerName || "there"},\n\nLoad ${load.id} (${lane}) has been delivered. Please send the signed Proof of Delivery (POD) and rate confirmation to: dispatch@freightpilot.ai\n\nWe require the POD within 24 hours of delivery to process payment.\n\nThank you,\nFreightPilot Dispatch`,
      };
    default:
      return { subject: null, content: "Message generated." };
  }
}

router.get("/loads", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.json([]);

    let loads = await db.select().from(loadsTable).where(eq(loadsTable.workspaceId, workspaceId));

    // Filter by status or driverId
    if (req.query.status) {
      loads = loads.filter(l => l.status === req.query.status);
    }
    if (req.query.driverId) {
      loads = loads.filter(l => l.driverId === Number(req.query.driverId));
    }

    // Enrich with driver
    const drivers = await db.select().from(driversTable).where(eq(driversTable.workspaceId, workspaceId));
    const driverMap = new Map(drivers.map(d => [d.id, d]));

    return res.json(loads.map(l => ({ ...l, driver: l.driverId ? driverMap.get(l.driverId) ?? null : null })));
  } catch (err) {
    req.log.error({ err }, "ListLoads error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/loads", requireAuth, async (req: any, res) => {
  const parsed = CreateLoadBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed", details: parsed.error.issues });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace found" });

    const driver = parsed.data.driverId
      ? (await db.select().from(driversTable).where(eq(driversTable.id, parsed.data.driverId)).limit(1))[0] ?? null
      : null;

    const { totalScore } = scoreLoad(parsed.data, driver);

    const [load] = await db.insert(loadsTable).values({
      ...parsed.data,
      workspaceId,
      score: totalScore,
    }).returning();

    await db.insert(activityItemsTable).values({
      workspaceId,
      type: "load_created",
      description: `New load added: ${load.originCity}, ${load.originState} → ${load.destinationCity}, ${load.destinationState}`,
      loadId: load.id,
    });

    return res.status(201).json({ ...load, driver });
  } catch (err) {
    req.log.error({ err }, "CreateLoad error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/loads/:id", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const [load] = await db.select().from(loadsTable)
      .where(and(eq(loadsTable.id, Number(req.params.id)), eq(loadsTable.workspaceId, workspaceId ?? -1)))
      .limit(1);
    if (!load) return res.status(404).json({ error: "Load not found" });

    const driver = load.driverId
      ? (await db.select().from(driversTable).where(eq(driversTable.id, load.driverId)).limit(1))[0] ?? null
      : null;

    return res.json({ ...load, driver });
  } catch (err) {
    req.log.error({ err }, "GetLoad error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/loads/:id", requireAuth, async (req: any, res) => {
  const parsed = UpdateLoadBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const updateData: Record<string, any> = {};
    for (const [key, val] of Object.entries(parsed.data)) {
      if (val !== undefined) updateData[key] = val;
    }

    const [load] = await db.update(loadsTable)
      .set(updateData)
      .where(and(eq(loadsTable.id, Number(req.params.id)), eq(loadsTable.workspaceId, workspaceId ?? -1)))
      .returning();

    if (!load) return res.status(404).json({ error: "Load not found" });
    const driver = load.driverId
      ? (await db.select().from(driversTable).where(eq(driversTable.id, load.driverId)).limit(1))[0] ?? null
      : null;
    return res.json({ ...load, driver });
  } catch (err) {
    req.log.error({ err }, "UpdateLoad error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.delete("/loads/:id", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    await db.delete(loadsTable)
      .where(and(eq(loadsTable.id, Number(req.params.id)), eq(loadsTable.workspaceId, workspaceId ?? -1)));
    return res.json({ message: "Load deleted" });
  } catch (err) {
    req.log.error({ err }, "DeleteLoad error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/loads/:id/score", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const [load] = await db.select().from(loadsTable)
      .where(and(eq(loadsTable.id, Number(req.params.id)), eq(loadsTable.workspaceId, workspaceId ?? -1)))
      .limit(1);
    if (!load) return res.status(404).json({ error: "Load not found" });

    const driver = load.driverId
      ? (await db.select().from(driversTable).where(eq(driversTable.id, load.driverId)).limit(1))[0] ?? null
      : null;

    const { totalScore, grade, breakdown } = scoreLoad(load, driver);
    return res.json({ loadId: load.id, totalScore, grade, breakdown });
  } catch (err) {
    req.log.error({ err }, "ScoreLoad error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/loads/:id/status", requireAuth, async (req: any, res) => {
  const parsed = UpdateLoadStatusBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const [load] = await db.update(loadsTable)
      .set({ status: parsed.data.status })
      .where(and(eq(loadsTable.id, Number(req.params.id)), eq(loadsTable.workspaceId, workspaceId ?? -1)))
      .returning();

    if (!load) return res.status(404).json({ error: "Load not found" });

    // If delivered, create revenue record
    if (parsed.data.status === "delivered" || parsed.data.status === "paid") {
      const dispatchFeePercent = 10;
      const dispatchFee = load.rate * (dispatchFeePercent / 100);
      const netRevenue = load.rate - dispatchFee;
      const ratePerMile = load.loadedMiles ? load.rate / load.loadedMiles : null;
      const weekEnding = new Date().toISOString().split("T")[0];

      await db.insert(revenueRecordsTable).values({
        workspaceId: workspaceId ?? -1,
        loadId: load.id,
        driverId: load.driverId,
        grossRevenue: load.rate,
        dispatchFee,
        netRevenue,
        loadedMiles: load.loadedMiles,
        ratePerMile,
        weekEnding,
      }).onConflictDoNothing();

      await db.insert(activityItemsTable).values({
        workspaceId: workspaceId ?? -1,
        type: "load_delivered",
        description: `Load delivered: ${load.originCity}, ${load.originState} → ${load.destinationCity}, ${load.destinationState}. Revenue: $${load.rate.toLocaleString()}`,
        loadId: load.id,
      });
    }

    if (parsed.data.status === "booked") {
      await db.insert(activityItemsTable).values({
        workspaceId: workspaceId ?? -1,
        type: "load_booked",
        description: `Load booked: ${load.originCity}, ${load.originState} → ${load.destinationCity}, ${load.destinationState} at $${load.rate.toLocaleString()}`,
        loadId: load.id,
      });
      await triggerNotificationForLoad(load.id, workspaceId ?? -1, "booked");
    }

    if (parsed.data.status === "dispatched") {
      await triggerNotificationForLoad(load.id, workspaceId ?? -1, "in_transit");
    }

    if (parsed.data.status === "delivered" || parsed.data.status === "paid") {
      await triggerNotificationForLoad(load.id, workspaceId ?? -1, "delivered");
    }

    const driver = load.driverId
      ? (await db.select().from(driversTable).where(eq(driversTable.id, load.driverId)).limit(1))[0] ?? null
      : null;
    return res.json({ ...load, driver });
  } catch (err) {
    req.log.error({ err }, "UpdateLoadStatus error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/loads/:id/broker-messages", requireAuth, async (req: any, res) => {
  const parsed = GenerateBrokerMessageBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  try {
    const workspaceId = await getWorkspaceId(req.userId);
    const [load] = await db.select().from(loadsTable)
      .where(and(eq(loadsTable.id, Number(req.params.id)), eq(loadsTable.workspaceId, workspaceId ?? -1)))
      .limit(1);
    if (!load) return res.status(404).json({ error: "Load not found" });

    const draft = generateBrokerDraft(parsed.data.messageType, load);
    return res.json({ messageType: parsed.data.messageType, ...draft });
  } catch (err) {
    req.log.error({ err }, "GenerateBrokerMessage error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
