import { db, loadBoardConfigsTable, loadBoardResultsTable, driversTable } from "@workspace/db";
import { runOutreachEvaluation } from "./outreach-service";
import { runAutomationEvaluation } from "./automation-service";
import { eq, and, lt, inArray } from "drizzle-orm";
import { logger } from "./logger";

interface City {
  city: string;
  state: string;
  lat: number;
  lon: number;
}

const CITIES: City[] = [
  { city: "Dallas", state: "TX", lat: 32.8, lon: -96.8 },
  { city: "Houston", state: "TX", lat: 29.8, lon: -95.4 },
  { city: "San Antonio", state: "TX", lat: 29.4, lon: -98.5 },
  { city: "El Paso", state: "TX", lat: 31.8, lon: -106.4 },
  { city: "Laredo", state: "TX", lat: 27.5, lon: -99.5 },
  { city: "Los Angeles", state: "CA", lat: 34.0, lon: -118.2 },
  { city: "San Francisco", state: "CA", lat: 37.8, lon: -122.4 },
  { city: "Sacramento", state: "CA", lat: 38.6, lon: -121.5 },
  { city: "Chicago", state: "IL", lat: 41.9, lon: -87.6 },
  { city: "Atlanta", state: "GA", lat: 33.7, lon: -84.4 },
  { city: "Miami", state: "FL", lat: 25.8, lon: -80.2 },
  { city: "Orlando", state: "FL", lat: 28.5, lon: -81.4 },
  { city: "Jacksonville", state: "FL", lat: 30.3, lon: -81.7 },
  { city: "New York", state: "NY", lat: 40.7, lon: -74.0 },
  { city: "Philadelphia", state: "PA", lat: 40.0, lon: -75.2 },
  { city: "Charlotte", state: "NC", lat: 35.2, lon: -80.8 },
  { city: "Nashville", state: "TN", lat: 36.2, lon: -86.8 },
  { city: "Memphis", state: "TN", lat: 35.1, lon: -90.0 },
  { city: "Columbus", state: "OH", lat: 40.0, lon: -83.0 },
  { city: "Cleveland", state: "OH", lat: 41.5, lon: -81.7 },
  { city: "Indianapolis", state: "IN", lat: 39.8, lon: -86.2 },
  { city: "Kansas City", state: "MO", lat: 39.1, lon: -94.6 },
  { city: "St. Louis", state: "MO", lat: 38.6, lon: -90.2 },
  { city: "Minneapolis", state: "MN", lat: 44.9, lon: -93.3 },
  { city: "Denver", state: "CO", lat: 39.7, lon: -104.9 },
  { city: "Phoenix", state: "AZ", lat: 33.4, lon: -112.1 },
  { city: "Las Vegas", state: "NV", lat: 36.2, lon: -115.1 },
  { city: "Seattle", state: "WA", lat: 47.6, lon: -122.3 },
  { city: "Portland", state: "OR", lat: 45.5, lon: -122.7 },
  { city: "Salt Lake City", state: "UT", lat: 40.8, lon: -111.9 },
  { city: "Louisville", state: "KY", lat: 38.3, lon: -85.8 },
  { city: "Detroit", state: "MI", lat: 42.3, lon: -83.0 },
  { city: "Baltimore", state: "MD", lat: 39.3, lon: -76.6 },
  { city: "Boston", state: "MA", lat: 42.4, lon: -71.1 },
  { city: "Raleigh", state: "NC", lat: 35.8, lon: -78.6 },
  { city: "Birmingham", state: "AL", lat: 33.5, lon: -86.8 },
  { city: "New Orleans", state: "LA", lat: 30.0, lon: -90.1 },
  { city: "Oklahoma City", state: "OK", lat: 35.5, lon: -97.5 },
  { city: "Omaha", state: "NE", lat: 41.3, lon: -96.0 },
  { city: "Pittsburgh", state: "PA", lat: 40.4, lon: -80.0 },
  { city: "Savannah", state: "GA", lat: 32.1, lon: -81.2 },
  { city: "Albuquerque", state: "NM", lat: 35.1, lon: -106.7 },
  { city: "Tulsa", state: "OK", lat: 36.2, lon: -95.9 },
  { city: "Little Rock", state: "AR", lat: 34.7, lon: -92.3 },
  { city: "Des Moines", state: "IA", lat: 41.6, lon: -93.6 },
  { city: "Milwaukee", state: "WI", lat: 43.0, lon: -87.9 },
  { city: "Richmond", state: "VA", lat: 37.5, lon: -77.5 },
  { city: "Greensboro", state: "NC", lat: 36.1, lon: -79.8 },
  { city: "Baton Rouge", state: "LA", lat: 30.4, lon: -91.2 },
  { city: "Harrisburg", state: "PA", lat: 40.3, lon: -76.9 },
];

const BROKERS = [
  "Coyote Logistics", "Echo Global Logistics", "TQL", "C.H. Robinson",
  "XPO Logistics", "Landstar System", "Transplace", "MoLo Solutions",
  "GlobalTranz", "Uber Freight", "Convoy", "Armstrong Transport",
  "Mode Transportation", "RXO", "Arrive Logistics", "Spot Freight",
  "AFN Logistics", "Circle Logistics", "FreightQuote", "Nolan Transportation",
];

const EQUIPMENT_WEIGHTS = [
  { type: "dry_van", weight: 60 },
  { type: "reefer", weight: 20 },
  { type: "flatbed", weight: 15 },
  { type: "step_deck", weight: 5 },
];

const COMMODITIES = [
  "Auto Parts", "Food & Beverage", "Electronics", "Retail Goods", "Building Materials",
  "Industrial Equipment", "Paper Products", "Household Goods", "Medical Supplies",
  "Agricultural Products", "Plastics", "Metal Products", "Textiles", "Frozen Foods",
  "Fresh Produce", "Lumber", "Steel Coils", "Machinery", "Chemical Products",
  "Consumer Goods",
];

function mulberry32(seed: number): () => number {
  let s = seed;
  return function () {
    s |= 0;
    s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T>(rand: () => number, items: Array<{ type: T; weight: number }>): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = rand() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item.type;
  }
  return items[items.length - 1].type;
}

function estimateMiles(a: City, b: City): number {
  const latDiff = (a.lat - b.lat) * 69;
  const lonDiff = (a.lon - b.lon) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180)) * 69;
  return Math.round(Math.sqrt(latDiff * latDiff + lonDiff * lonDiff));
}

function rpmForMiles(miles: number, rand: () => number): number {
  let baseMin: number, baseMax: number;
  if (miles < 300) { baseMin = 2.80; baseMax = 4.20; }
  else if (miles < 600) { baseMin = 2.30; baseMax = 3.40; }
  else if (miles < 1000) { baseMin = 1.90; baseMax = 2.90; }
  else { baseMin = 1.60; baseMax = 2.50; }
  return parseFloat((baseMin + rand() * (baseMax - baseMin)).toFixed(2));
}

function pickIndex(rand: () => number, arr: unknown[]): number {
  return Math.floor(rand() * arr.length);
}

function addDays(date: Date, days: number): string {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

interface RawLoad {
  externalId: string;
  originCity: string;
  originState: string;
  destinationCity: string;
  destinationState: string;
  pickupDate: string;
  deliveryDate: string;
  equipmentType: string;
  weight: number;
  rate: number;
  loadedMiles: number;
  deadheadMiles: number;
  brokerName: string;
  commodity: string;
}

function generateLoad(rand: () => number, idx: number, seed: number, today: Date): RawLoad {
  let originIdx = pickIndex(rand, CITIES);
  let destIdx = pickIndex(rand, CITIES);
  while (destIdx === originIdx || CITIES[destIdx].state === CITIES[originIdx].state) {
    destIdx = (destIdx + 1) % CITIES.length;
  }
  const origin = CITIES[originIdx];
  const dest = CITIES[destIdx];
  const miles = Math.max(100, estimateMiles(origin, dest));
  const rpm = rpmForMiles(miles, rand);
  const rate = Math.round((rpm * miles) / 50) * 50;
  const deadhead = Math.round(miles * (0.05 + rand() * 0.25));
  const weight = Math.round(15000 + rand() * 29000);
  const pickupDaysOut = Math.floor(rand() * 5);
  const pickupDate = addDays(today, pickupDaysOut);
  const transitDays = Math.max(1, Math.ceil(miles / 500));
  const deliveryDate = addDays(today, pickupDaysOut + transitDays);
  const equipmentType = pickWeighted(rand, EQUIPMENT_WEIGHTS);
  const brokerName = BROKERS[pickIndex(rand, BROKERS)];
  const commodity = COMMODITIES[pickIndex(rand, COMMODITIES)];

  return {
    externalId: `sim-${seed}-${idx}`,
    originCity: origin.city,
    originState: origin.state,
    destinationCity: dest.city,
    destinationState: dest.state,
    pickupDate,
    deliveryDate,
    equipmentType,
    weight,
    rate,
    loadedMiles: miles,
    deadheadMiles: deadhead,
    brokerName,
    commodity,
  };
}

function scoreLoad(load: RawLoad, driver: typeof driversTable.$inferSelect | null): number {
  const ratePerMile = load.loadedMiles > 0 ? load.rate / load.loadedMiles : 0;
  const rpmScore = Math.min(25, Math.max(0, (ratePerMile / 3) * 25));
  const deadheadRatio = load.loadedMiles > 0 ? load.deadheadMiles / load.loadedMiles : 0;
  const deadheadPenalty = Math.min(15, deadheadRatio * 15);
  const equipmentMatch = driver && driver.equipmentType === load.equipmentType ? 15 : 5;
  const driverMatch = driver && driver.minimumRpm
    ? (ratePerMile >= driver.minimumRpm ? 15 : Math.max(0, 15 - (driver.minimumRpm - ratePerMile) * 5))
    : 10;
  const total = Math.round(rpmScore + equipmentMatch + driverMatch + 10 + 10 + 5 + 5 + 5 - deadheadPenalty);
  return Math.min(100, Math.max(0, total));
}

export async function runIngestionForWorkspace(workspaceId: number): Promise<{ found: number; highScore: number }> {
  const now = new Date();

  const [config] = await db.select().from(loadBoardConfigsTable)
    .where(eq(loadBoardConfigsTable.workspaceId, workspaceId)).limit(1);

  const minRpm = config?.minRpm ?? 1.5;
  const maxDeadhead = config?.maxDeadheadMiles ?? 150;
  const equipmentFilter: string[] = config?.equipmentTypes ?? [];
  const originFilter: string[] = config?.originStates ?? [];
  const destFilter: string[] = config?.destinationStates ?? [];

  const drivers = await db.select().from(driversTable)
    .where(eq(driversTable.workspaceId, workspaceId));

  const hourSeed = (now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate()) * 100
    + now.getHours() + workspaceId * 7919;
  const rand = mulberry32(hourSeed);

  const GENERATE_COUNT = 250;
  const rawLoads: RawLoad[] = [];
  for (let i = 0; i < GENERATE_COUNT; i++) {
    rawLoads.push(generateLoad(rand, i, hourSeed, now));
  }

  const filtered = rawLoads.filter(l => {
    const rpm = l.loadedMiles > 0 ? l.rate / l.loadedMiles : 0;
    if (rpm < minRpm) return false;
    if (l.deadheadMiles > maxDeadhead) return false;
    if (equipmentFilter.length > 0 && !equipmentFilter.includes(l.equipmentType)) return false;
    if (originFilter.length > 0 && !originFilter.includes(l.originState)) return false;
    if (destFilter.length > 0 && !destFilter.includes(l.destinationState)) return false;
    return true;
  }).slice(0, 150);

  const existing = await db.select({ externalId: loadBoardResultsTable.externalId })
    .from(loadBoardResultsTable)
    .where(eq(loadBoardResultsTable.workspaceId, workspaceId));
  const existingIds = new Set(existing.map(r => r.externalId));

  const newLoads = filtered.filter(l => !existingIds.has(l.externalId));

  let highScore = 0;

  for (const load of newLoads) {
    let bestScore = 0;
    let bestDriver: typeof driversTable.$inferSelect | null = null;

    for (const driver of drivers) {
      const score = scoreLoad(load, driver);
      if (score > bestScore) {
        bestScore = score;
        bestDriver = driver;
      }
    }

    if (drivers.length === 0) {
      bestScore = scoreLoad(load, null);
    }

    if (bestScore >= 75) highScore++;

    await db.insert(loadBoardResultsTable).values({
      workspaceId,
      externalId: load.externalId,
      originCity: load.originCity,
      originState: load.originState,
      destinationCity: load.destinationCity,
      destinationState: load.destinationState,
      pickupDate: load.pickupDate,
      deliveryDate: load.deliveryDate,
      equipmentType: load.equipmentType,
      weight: load.weight,
      rate: load.rate,
      loadedMiles: load.loadedMiles,
      deadheadMiles: load.deadheadMiles,
      brokerName: load.brokerName,
      commodity: load.commodity,
      matchedDriverId: bestDriver?.id ?? null,
      matchedDriverName: bestDriver?.name ?? null,
      matchScore: bestScore,
      status: "new",
    }).onConflictDoNothing();
  }

  // Purge old "new" results older than 48h to keep DB clean
  const cutoff = new Date(now.getTime() - 48 * 60 * 60 * 1000);
  await db.delete(loadBoardResultsTable)
    .where(and(
      eq(loadBoardResultsTable.workspaceId, workspaceId),
      inArray(loadBoardResultsTable.status, ["new", "dismissed"]),
      lt(loadBoardResultsTable.createdAt, cutoff),
    ));

  if (config) {
    await db.update(loadBoardConfigsTable)
      .set({
        lastRunAt: now,
        loadsFoundLastRun: newLoads.length,
        highScoreMatchesLastRun: highScore,
      })
      .where(eq(loadBoardConfigsTable.workspaceId, workspaceId));
  }

  logger.info({ workspaceId, found: newLoads.length, highScore }, "Load board ingestion complete");
  return { found: newLoads.length, highScore };
}

async function runAllDueWorkspaces(): Promise<void> {
  const configs = await db.select().from(loadBoardConfigsTable)
    .where(eq(loadBoardConfigsTable.active, true));

  for (const config of configs) {
    const now = new Date();
    const lastRun = config.lastRunAt ? new Date(config.lastRunAt) : new Date(0);
    const minutesSince = (now.getTime() - lastRun.getTime()) / 60000;

    if (minutesSince >= config.pollIntervalMinutes) {
      await runIngestionForWorkspace(config.workspaceId).catch(err => {
        logger.error({ err, workspaceId: config.workspaceId }, "Load board workspace ingestion failed");
      });
      await runOutreachEvaluation(config.workspaceId).catch(err => {
        logger.error({ err, workspaceId: config.workspaceId }, "Outreach evaluation failed");
      });
      await runAutomationEvaluation(config.workspaceId).catch(err => {
        logger.error({ err, workspaceId: config.workspaceId }, "Automation evaluation failed");
      });
    }
  }
}

export function startLoadBoardScheduler(): void {
  // Run every 2 minutes, each workspace controls its own interval via pollIntervalMinutes
  setInterval(() => {
    runAllDueWorkspaces().catch(err => logger.error({ err }, "Load board scheduler tick failed"));
  }, 2 * 60 * 1000);

  // Seed initial data 4 seconds after startup
  setTimeout(() => {
    runAllDueWorkspaces().catch(err => logger.error({ err }, "Load board initial run failed"));
  }, 4000);
}
