import { useState } from "react";
import { useListLoads, useListDrivers } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrendingUp, Star, AlertTriangle, ThumbsDown } from "lucide-react";

function gradeColor(grade: string) {
  switch (grade) {
    case "Excellent": return "bg-green-100 text-green-800 border-green-200";
    case "Good": return "bg-blue-100 text-blue-800 border-blue-200";
    case "Weak": return "bg-yellow-100 text-yellow-800 border-yellow-200";
    case "Reject": return "bg-red-100 text-red-800 border-red-200";
    default: return "bg-slate-100 text-slate-800";
  }
}

function gradeIcon(grade: string) {
  switch (grade) {
    case "Excellent": return <Star className="h-4 w-4 text-green-600" />;
    case "Good": return <TrendingUp className="h-4 w-4 text-blue-600" />;
    case "Weak": return <AlertTriangle className="h-4 w-4 text-yellow-600" />;
    case "Reject": return <ThumbsDown className="h-4 w-4 text-red-600" />;
    default: return null;
  }
}

function scoreGrade(score: number | null): string {
  if (score === null) return "Unknown";
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Good";
  if (score >= 50) return "Weak";
  return "Reject";
}

function ScoreBar({ score }: { score: number }) {
  const pct = Math.min(100, Math.max(0, score));
  const color = pct >= 85 ? "bg-green-500" : pct >= 70 ? "bg-blue-500" : pct >= 50 ? "bg-yellow-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-sm font-bold w-8 text-right">{score}</span>
    </div>
  );
}

export default function Scoring() {
  const { data: loads, isLoading } = useListLoads();
  const { data: drivers } = useListDrivers();
  const [filterGrade, setFilterGrade] = useState("all");

  const scoredLoads = (loads || [])
    .filter(l => l.status !== "rejected")
    .map(l => ({ ...l, grade: scoreGrade(l.score ?? null) }))
    .filter(l => filterGrade === "all" || l.grade === filterGrade)
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  const driverMap = new Map((drivers || []).map(d => [d.id, d]));

  const avgScore = scoredLoads.length > 0
    ? Math.round(scoredLoads.reduce((s, l) => s + (l.score ?? 0), 0) / scoredLoads.length)
    : null;

  const gradeCounts = {
    Excellent: scoredLoads.filter(l => l.grade === "Excellent").length,
    Good: scoredLoads.filter(l => l.grade === "Good").length,
    Weak: scoredLoads.filter(l => l.grade === "Weak").length,
    Reject: scoredLoads.filter(l => l.grade === "Reject").length,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Load Scoring</h1>
          <p className="text-sm text-muted-foreground">100-point load quality breakdown</p>
        </div>
        <Select value={filterGrade} onValueChange={setFilterGrade}>
          <SelectTrigger className="w-44">
            <SelectValue placeholder="Filter by grade" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Grades</SelectItem>
            <SelectItem value="Excellent">Excellent (85+)</SelectItem>
            <SelectItem value="Good">Good (70-84)</SelectItem>
            <SelectItem value="Weak">Weak (50-69)</SelectItem>
            <SelectItem value="Reject">Reject (&lt;50)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Summary row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-primary">{avgScore ?? "—"}</div>
            <div className="text-xs text-muted-foreground mt-1">Avg Score</div>
          </CardContent>
        </Card>
        {(["Excellent", "Good", "Weak", "Reject"] as const).map(g => (
          <Card key={g}>
            <CardContent className="p-4 text-center">
              <div className={`text-2xl font-bold ${g === "Excellent" ? "text-green-700" : g === "Good" ? "text-blue-700" : g === "Weak" ? "text-yellow-600" : "text-red-600"}`}>
                {gradeCounts[g]}
              </div>
              <div className="text-xs text-muted-foreground mt-1">{g}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Load cards */}
      {isLoading ? (
        <div className="space-y-4">
          {[1,2,3].map(i => <Card key={i}><CardContent className="h-24 animate-pulse bg-slate-50" /></Card>)}
        </div>
      ) : scoredLoads.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground border-2 border-dashed rounded-xl">
          No loads match this filter.
        </div>
      ) : (
        <div className="space-y-4">
          {scoredLoads.map(load => {
            const rpm = load.loadedMiles ? (load.rate / load.loadedMiles).toFixed(2) : null;
            const driver = load.driverId ? driverMap.get(load.driverId) : null;
            const grade = scoreGrade(load.score ?? null);
            return (
              <Card key={load.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-4 md:p-6">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <Badge variant="outline" className={`${gradeColor(grade)} flex items-center gap-1`}>
                          {gradeIcon(grade)}
                          {grade}
                        </Badge>
                        <Badge variant="secondary" className="capitalize">{load.equipmentType.replace("_", " ")}</Badge>
                        <Badge variant="outline" className="capitalize text-slate-500">{load.status}</Badge>
                      </div>
                      <div className="text-lg font-bold text-slate-900 mb-1">
                        {load.originCity}, {load.originState} → {load.destinationCity}, {load.destinationState}
                      </div>
                      <div className="flex flex-wrap gap-4 text-sm text-slate-500">
                        <span>Rate: <strong className="text-slate-700">${load.rate.toLocaleString()}</strong></span>
                        {rpm && <span>RPM: <strong className="text-slate-700">${rpm}/mi</strong></span>}
                        {load.loadedMiles && <span>Miles: <strong className="text-slate-700">{load.loadedMiles}</strong></span>}
                        {load.deadheadMiles && <span>Deadhead: <strong className="text-slate-700">{load.deadheadMiles} mi</strong></span>}
                        {driver && <span>Driver: <strong className="text-slate-700">{driver.name}</strong></span>}
                      </div>
                    </div>
                    <div className="md:w-48 flex-shrink-0">
                      <div className="text-xs text-muted-foreground mb-2 font-medium">Load Score</div>
                      <ScoreBar score={load.score ?? 0} />
                      <div className="mt-3 grid grid-cols-2 gap-1 text-xs text-slate-500">
                        <div>Broker: <span className="font-medium">{load.brokerName || "N/A"}</span></div>
                        <div>Equip: <span className="font-medium capitalize">{load.equipmentType.replace("_", " ")}</span></div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
