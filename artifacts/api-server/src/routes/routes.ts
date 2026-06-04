import { Router } from "express";
import { requireAuth } from "./auth";
import { getWorkspaceId } from "./workspaces";
import { CalculateRouteBody } from "@workspace/api-zod";

const router = Router();

// Approximate lat/lng for major US cities (used for distance calculations)
const cityCoords: Record<string, [number, number]> = {
  "atlanta_ga": [33.749, -84.388],
  "chicago_il": [41.878, -87.630],
  "dallas_tx": [32.779, -96.808],
  "los_angeles_ca": [34.052, -118.244],
  "new_york_ny": [40.713, -74.006],
  "miami_fl": [25.762, -80.192],
  "houston_tx": [29.760, -95.370],
  "phoenix_az": [33.448, -112.074],
  "philadelphia_pa": [39.952, -75.165],
  "san_antonio_tx": [29.425, -98.495],
  "san_diego_ca": [32.716, -117.161],
  "nashville_tn": [36.162, -86.781],
  "charlotte_nc": [35.227, -80.843],
  "memphis_tn": [35.149, -90.048],
  "denver_co": [39.739, -104.984],
  "seattle_wa": [47.606, -122.332],
  "boston_ma": [42.358, -71.060],
  "detroit_mi": [42.331, -83.046],
  "portland_or": [45.523, -122.677],
  "las_vegas_nv": [36.175, -115.136],
};

function getCoords(city: string, state: string): [number, number] | null {
  const key = `${city.toLowerCase().replace(/\s+/g, "_")}_${state.toLowerCase()}`;
  return cityCoords[key] ?? null;
}

function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 3958.8; // miles
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function estimateMiles(originCity: string, originState: string, destCity: string, destState: string): number {
  const o = getCoords(originCity, originState);
  const d = getCoords(destCity, destState);
  if (o && d) {
    return Math.round(haversineDistance(o[0], o[1], d[0], d[1]) * 1.2);
  }
  // Fallback estimate
  return 500;
}

router.get("/routes", requireAuth, async (req: any, res) => {
  return res.json([]);
});

router.post("/routes/calculate", requireAuth, async (req: any, res) => {
  const parsed = CalculateRouteBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Validation failed" });

  const { originCity, originState, destinationCity, destinationState } = parsed.data;
  const miles = estimateMiles(originCity, originState, destinationCity, destinationState);
  const driveTimeHours = Math.round(miles / 55 * 10) / 10;

  const originCoords = getCoords(originCity, originState);
  const destCoords = getCoords(destinationCity, destinationState);

  return res.json({
    id: Date.now(),
    originCity,
    originState,
    destinationCity,
    destinationState,
    estimatedMiles: miles,
    estimatedDriveTime: driveTimeHours,
    originLat: originCoords?.[0] ?? null,
    originLng: originCoords?.[1] ?? null,
    destLat: destCoords?.[0] ?? null,
    destLng: destCoords?.[1] ?? null,
  });
});

export default router;
