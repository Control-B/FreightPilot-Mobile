import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MapPin, Navigation, Clock, Gauge } from "lucide-react";

interface RouteResult {
  originCity: string;
  originState: string;
  destinationCity: string;
  destinationState: string;
  estimatedMiles: number;
  estimatedDriveTime: number;
}

export default function RoutesPage() {
  const [origin, setOrigin] = useState({ city: "", state: "" });
  const [destination, setDestination] = useState({ city: "", state: "" });
  const [result, setResult] = useState<RouteResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calculate = async () => {
    if (!origin.city || !origin.state || !destination.city || !destination.state) {
      setError("Please fill in all fields.");
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      const token = localStorage.getItem("freightpilot_token");
      const res = await fetch("/api/routes/calculate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          originCity: origin.city,
          originState: origin.state,
          destinationCity: destination.city,
          destinationState: destination.state,
        }),
      });
      const data = await res.json();
      setResult(data);
    } catch {
      setError("Failed to calculate route. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const rpmEstimates = result ? [
    { label: "Conservative ($2.00/mi)", value: result.estimatedMiles * 2.0 },
    { label: "Market Rate ($2.50/mi)", value: result.estimatedMiles * 2.5 },
    { label: "Strong ($3.00/mi)", value: result.estimatedMiles * 3.0 },
    { label: "Premium ($3.50/mi)", value: result.estimatedMiles * 3.5 },
  ] : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Route Planner</h1>
        <p className="text-sm text-muted-foreground">Estimate miles, drive time, and rate targets for any lane</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Calculate Route</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <Label className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-primary" /> Origin
              </Label>
              <Input
                placeholder="City (e.g. Nashville)"
                value={origin.city}
                onChange={e => setOrigin(p => ({ ...p, city: e.target.value }))}
              />
              <Input
                placeholder="State (e.g. TN)"
                value={origin.state}
                maxLength={2}
                onChange={e => setOrigin(p => ({ ...p, state: e.target.value.toUpperCase() }))}
              />
            </div>
            <div className="space-y-3">
              <Label className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                <Navigation className="h-4 w-4 text-blue-500" /> Destination
              </Label>
              <Input
                placeholder="City (e.g. Atlanta)"
                value={destination.city}
                onChange={e => setDestination(p => ({ ...p, city: e.target.value }))}
              />
              <Input
                placeholder="State (e.g. GA)"
                value={destination.state}
                maxLength={2}
                onChange={e => setDestination(p => ({ ...p, state: e.target.value.toUpperCase() }))}
              />
            </div>
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button onClick={calculate} disabled={isLoading} className="w-full md:w-auto">
            {isLoading ? "Calculating..." : "Calculate Route"}
          </Button>
        </CardContent>
      </Card>

      {result && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="bg-primary/5 border-primary/20">
              <CardContent className="p-6 text-center">
                <Gauge className="h-8 w-8 text-primary mx-auto mb-2" />
                <div className="text-3xl font-bold text-primary">{result.estimatedMiles.toLocaleString()}</div>
                <div className="text-sm text-slate-600 mt-1">Estimated Miles</div>
                <div className="text-xs text-muted-foreground mt-0.5">Includes road factor</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-6 text-center">
                <Clock className="h-8 w-8 text-blue-500 mx-auto mb-2" />
                <div className="text-3xl font-bold text-slate-900">{result.estimatedDriveTime}h</div>
                <div className="text-sm text-slate-600 mt-1">Drive Time</div>
                <div className="text-xs text-muted-foreground mt-0.5">At 55 mph average</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-6 text-center">
                <MapPin className="h-8 w-8 text-green-500 mx-auto mb-2" />
                <div className="text-lg font-bold text-slate-900">{result.originCity}, {result.originState}</div>
                <div className="text-slate-400 my-1">→</div>
                <div className="text-lg font-bold text-slate-900">{result.destinationCity}, {result.destinationState}</div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Rate Targets for This Lane</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {rpmEstimates.map(r => (
                  <div key={r.label} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border">
                    <span className="text-sm text-slate-600">{r.label}</span>
                    <span className="text-base font-bold text-slate-900">${Math.round(r.value).toLocaleString()}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground mt-3">
                💡 Tip: Aim for $2.50+/mi for dry van and $3.00+/mi for reefer to maintain healthy margins.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Fuel Cost Estimate</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[{ mpg: 6, label: "6 MPG" }, { mpg: 7, label: "7 MPG" }, { mpg: 8, label: "8 MPG" }].map(({ mpg, label }) => (
                  <div key={mpg} className="p-3 rounded-lg bg-slate-50 border text-center">
                    <div className="text-xs text-slate-500 mb-1">{label}</div>
                    <div className="text-lg font-bold text-slate-900">${Math.round(result.estimatedMiles / mpg * 4.0).toLocaleString()}</div>
                    <div className="text-xs text-muted-foreground">at $4.00/gal</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {!result && (
        <div className="py-16 text-center text-muted-foreground border-2 border-dashed rounded-xl">
          <Navigation className="h-12 w-12 mx-auto mb-3 text-slate-300" />
          <p className="font-medium">Enter origin and destination to plan a route</p>
          <p className="text-sm mt-1">Get mileage estimates, drive times, and rate targets</p>
        </div>
      )}
    </div>
  );
}
