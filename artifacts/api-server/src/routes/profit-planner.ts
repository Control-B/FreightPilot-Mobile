import { Router } from "express";
import { db, loadsTable, driversTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";

const router = Router();

const FUEL_COST_PER_MILE = 0.55;
const TOLL_COST_PER_MILE = 0.08;
const DISPATCH_FEE_PCT = 0.10;

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// Day index slots for each plan type (which days get loads)
const PLAN_DAY_SLOTS: Record<string, number[]> = {
  best: [0, 1, 3, 4],         // Mon, Tue, Thu, Fri
  second: [0, 2, 3, 4],       // Mon, Wed, Thu, Fri
  risk_adjusted: [0, 1, 2, 3], // Mon, Tue, Wed, Thu (home Thu night)
};

function estimateHomeTimeImpact(driver: any, days: any[]): "excellent" | "good" | "neutral" | "poor" {
  const loadedDays = days.filter(d => d.origin);
  if (loadedDays.length === 0) return "excellent";
  const lastLoadedDay = loadedDays[loadedDays.length - 1];
  const endsHome = lastLoadedDay?.destination?.toLowerCase()
    .includes((driver.homeBaseCity ?? "").toLowerCase().split(",")[0]);
  const hasWeekendOff = !days.find(d => (d.day === "Saturday" || d.day === "Sunday") && d.origin);
  if (endsHome && hasWeekendOff) return "excellent";
  if (endsHome || hasWeekendOff) return "good";
  if (loadedDays.length >= 5) return "poor";
  return "neutral";
}

function buildPlan(
  loads: any[],
  driver: any,
  strategy: "best" | "second" | "risk_adjusted",
): any {
  const eligibleLoads = loads.filter(l =>
    ["found", "offered", "booked"].includes(l.status) &&
    (!l.driverId || l.driverId === driver.id)
  );

  let sorted = [...eligibleLoads];
  if (strategy === "best") {
    sorted.sort((a, b) => {
      const rpmA = a.loadedMiles ? a.rate / a.loadedMiles : 0;
      const rpmB = b.loadedMiles ? b.rate / b.loadedMiles : 0;
      return rpmB - rpmA;
    });
  } else if (strategy === "second") {
    sorted.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  } else {
    // Risk-adjusted: balance score with deadhead penalty, avoid low-RPM loads
    sorted.sort((a, b) => {
      const scoreA = (a.score ?? 50) - ((a.deadheadMiles ?? 0) / 50);
      const scoreB = (b.score ?? 50) - ((b.deadheadMiles ?? 0) / 50);
      return scoreB - scoreA;
    });
  }

  const slots = PLAN_DAY_SLOTS[strategy];
  const weekLoads = sorted.slice(0, slots.length);

  const dayPlans: any[] = [];
  let totalGross = 0;
  let totalFuel = 0;
  let totalTolls = 0;
  let totalDeadhead = 0;

  for (let i = 0; i < DAYS.length; i++) {
    const day = DAYS[i];
    const slotIndex = slots.indexOf(i);

    if (slotIndex !== -1 && slotIndex < weekLoads.length) {
      const load = weekLoads[slotIndex];
      const miles = load.loadedMiles ?? 400;
      const gross = load.rate;
      const fuel = Math.round(miles * FUEL_COST_PER_MILE);
      const tolls = Math.round(miles * TOLL_COST_PER_MILE);
      const deadheadCost = Math.round((load.deadheadMiles ?? 0) * FUEL_COST_PER_MILE);
      const dispatchFee = Math.round(gross * DISPATCH_FEE_PCT);
      const net = gross - fuel - tolls - deadheadCost - dispatchFee;

      totalGross += gross;
      totalFuel += fuel;
      totalTolls += tolls;
      totalDeadhead += deadheadCost;

      dayPlans.push({
        day,
        origin: `${load.originCity}, ${load.originState}`,
        destination: `${load.destinationCity}, ${load.destinationState}`,
        loadId: load.id,
        loadRef: `Load #${load.id}`,
        grossRevenue: gross,
        fuelEstimate: fuel,
        tollEstimate: tolls,
        deadheadCost,
        netProfit: net,
      });
    } else {
      dayPlans.push({
        day,
        origin: null,
        destination: null,
        loadId: null,
        loadRef: null,
        grossRevenue: 0,
        fuelEstimate: 0,
        tollEstimate: 0,
        deadheadCost: 0,
        netProfit: 0,
      });
    }
  }

  const totalDispatch = Math.round(totalGross * DISPATCH_FEE_PCT);
  const totalNet = totalGross - totalFuel - totalTolls - totalDeadhead - totalDispatch;

  return {
    label: strategy === "best" ? "Best Plan" : strategy === "second" ? "Second Best" : "Risk-Adjusted",
    strategy,
    days: dayPlans,
    totalGrossRevenue: totalGross,
    totalFuelEstimate: totalFuel,
    totalTolls,
    totalDeadheadCost: totalDeadhead,
    totalDispatchFee: totalDispatch,
    totalNetProfit: totalNet,
    homeTimeImpact: estimateHomeTimeImpact(driver, dayPlans),
    loadCount: weekLoads.length,
  };
}

router.post("/profit-planner/generate", requireAuth, async (req: any, res) => {
  try {
    const workspaceId = await getWorkspaceId(req.userId);
    if (!workspaceId) return res.status(400).json({ error: "No workspace" });

    const { driverId, weekStartDate } = req.body;
    if (!driverId || !weekStartDate) {
      return res.status(400).json({ error: "driverId and weekStartDate are required" });
    }

    const [driver] = await db.select().from(driversTable)
      .where(and(eq(driversTable.id, Number(driverId)), eq(driversTable.workspaceId, workspaceId)))
      .limit(1);
    if (!driver) return res.status(404).json({ error: "Driver not found" });

    const loads = await db.select().from(loadsTable).where(eq(loadsTable.workspaceId, workspaceId));

    const plans = [
      buildPlan(loads, driver, "best"),
      buildPlan(loads, driver, "second"),
      buildPlan(loads, driver, "risk_adjusted"),
    ];

    return res.json({
      driverId: driver.id,
      driverName: driver.name,
      homeBase: driver.homeBaseCity,
      weekStartDate,
      plans,
    });
  } catch (err) {
    req.log.error({ err }, "GenerateProfitPlan error");
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
