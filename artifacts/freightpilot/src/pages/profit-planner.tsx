import { useState } from "react";
import { useListDrivers, useGenerateProfitPlan } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarDays, Truck, Home, TrendingUp, AlertCircle, CheckCircle2, Info, Zap } from "lucide-react";
import { format, startOfWeek, addDays, parseISO } from "date-fns";

const HOME_TIME_CONFIG: Record<string, { color: string; icon: React.ReactNode; label: string }> = {
  excellent: { color: "text-green-700 bg-green-50 border-green-200", icon: <CheckCircle2 className="h-4 w-4 text-green-600" />, label: "Home weekends" },
  good: { color: "text-blue-700 bg-blue-50 border-blue-200", icon: <Info className="h-4 w-4 text-blue-600" />, label: "Good home time" },
  neutral: { color: "text-slate-700 bg-slate-50 border-slate-200", icon: <Info className="h-4 w-4 text-slate-500" />, label: "Neutral home time" },
  poor: { color: "text-red-700 bg-red-50 border-red-200", icon: <AlertCircle className="h-4 w-4 text-red-500" />, label: "Away most of week" },
};

const STRATEGY_CONFIG: Record<string, { label: string; desc: string; badge: string; icon: React.ReactNode }> = {
  best: { label: "Best Plan", desc: "Maximizes total gross revenue by RPM", badge: "bg-green-100 text-green-800 border-green-200", icon: <Zap className="h-4 w-4 text-green-600" /> },
  second: { label: "Second Best", desc: "Top scoring loads for balanced performance", badge: "bg-blue-100 text-blue-800 border-blue-200", icon: <TrendingUp className="h-4 w-4 text-blue-600" /> },
  risk_adjusted: { label: "Risk-Adjusted", desc: "Penalizes deadhead, prioritizes safety margin", badge: "bg-amber-100 text-amber-800 border-amber-200", icon: <CheckCircle2 className="h-4 w-4 text-amber-600" /> },
};

function DayRow({ day }: { day: any }) {
  const isOff = !day.origin;
  return (
    <div className={`flex items-center gap-3 px-4 py-3 border-b border-slate-100 last:border-0 ${isOff ? "opacity-50" : ""}`}>
      <div className="w-16 shrink-0">
        <p className="text-xs font-semibold text-slate-700">{day.day.slice(0, 3)}</p>
      </div>
      {isOff ? (
        <p className="text-sm text-muted-foreground italic flex-1">Off / Home Time</p>
      ) : (
        <>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">
              {day.origin} <span className="text-slate-400">→</span> {day.destination}
            </p>
            {day.loadRef && (
              <p className="text-xs text-muted-foreground">{day.loadRef}</p>
            )}
          </div>
          <div className="text-right shrink-0 space-y-0.5">
            <p className="text-sm font-bold text-green-700">${day.grossRevenue.toLocaleString()}</p>
            <p className="text-xs text-slate-500">
              −${day.fuelEstimate + day.tollEstimate + day.deadheadCost} costs
            </p>
            <p className="text-xs font-semibold text-slate-800">
              Net ${day.netProfit.toLocaleString()}
            </p>
          </div>
        </>
      )}
    </div>
  );
}

function PlanCard({ plan, selected, onSelect }: { plan: any; selected: boolean; onSelect: () => void }) {
  const cfg = STRATEGY_CONFIG[plan.strategy] ?? STRATEGY_CONFIG.best;
  const htCfg = HOME_TIME_CONFIG[plan.homeTimeImpact] ?? HOME_TIME_CONFIG.neutral;

  return (
    <Card
      className={`cursor-pointer transition-all border-2 ${selected ? "border-primary shadow-md" : "border-transparent hover:border-slate-200"}`}
      onClick={onSelect}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 mb-1">
              {cfg.icon}
              <CardTitle className="text-base font-semibold">{cfg.label}</CardTitle>
              {selected && <Badge className="text-xs bg-primary/10 text-primary border-primary/20">Selected</Badge>}
            </div>
            <p className="text-xs text-muted-foreground">{cfg.desc}</p>
          </div>
          <Badge variant="outline" className={`text-xs shrink-0 ${cfg.badge}`}>
            {plan.loadCount} load{plan.loadCount !== 1 ? "s" : ""}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Summary row */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="bg-slate-50 rounded-lg p-2">
            <p className="text-xs text-muted-foreground">Gross</p>
            <p className="text-sm font-bold text-slate-900">${plan.totalGrossRevenue.toLocaleString()}</p>
          </div>
          <div className="bg-red-50 rounded-lg p-2">
            <p className="text-xs text-muted-foreground">Costs</p>
            <p className="text-sm font-bold text-red-700">
              ${(plan.totalFuelEstimate + plan.totalTolls + plan.totalDeadheadCost + plan.totalDispatchFee).toLocaleString()}
            </p>
          </div>
          <div className="bg-green-50 rounded-lg p-2">
            <p className="text-xs text-muted-foreground">Net Profit</p>
            <p className="text-sm font-bold text-green-700">${plan.totalNetProfit.toLocaleString()}</p>
          </div>
        </div>

        {/* Home time */}
        <div className={`flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-md border ${htCfg.color}`}>
          {htCfg.icon}
          Home time: {htCfg.label}
        </div>
      </CardContent>
    </Card>
  );
}

function CostBreakdown({ plan }: { plan: any }) {
  const items = [
    { label: "Gross Revenue", value: plan.totalGrossRevenue, color: "bg-green-500" },
    { label: "Fuel", value: -plan.totalFuelEstimate, color: "bg-red-400" },
    { label: "Tolls", value: -plan.totalTolls, color: "bg-orange-400" },
    { label: "Deadhead", value: -plan.totalDeadheadCost, color: "bg-yellow-400" },
    { label: "Dispatch Fee (10%)", value: -plan.totalDispatchFee, color: "bg-blue-400" },
  ];
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-semibold">Cost Breakdown</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.map(item => (
          <div key={item.label} className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2">
              <div className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
              <span className="text-slate-600">{item.label}</span>
            </div>
            <span className={`font-semibold ${item.value >= 0 ? "text-green-700" : "text-red-600"}`}>
              {item.value >= 0 ? "+" : ""}${Math.abs(item.value).toLocaleString()}
            </span>
          </div>
        ))}
        <div className="pt-2 border-t flex items-center justify-between text-sm font-bold">
          <span>Net Profit</span>
          <span className={plan.totalNetProfit >= 0 ? "text-green-700" : "text-red-700"}>
            ${plan.totalNetProfit.toLocaleString()}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

export default function ProfitPlanner() {
  const { data: drivers } = useListDrivers();
  const generateMutation = useGenerateProfitPlan();
  const [driverId, setDriverId] = useState<string>("");
  const [selectedPlanIdx, setSelectedPlanIdx] = useState(0);

  const defaultWeekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd");
  const [weekStartDate, setWeekStartDate] = useState(defaultWeekStart);

  const parsedWeekStart = (() => { try { return parseISO(weekStartDate); } catch { return new Date(); } })();
  const weekLabel = `${format(parsedWeekStart, "MMM d")} – ${format(addDays(parsedWeekStart, 6), "MMM d, yyyy")}`;

  const handleGenerate = () => {
    if (!driverId) return;
    generateMutation.mutate({ data: { driverId: Number(driverId), weekStartDate } });
  };

  const result = generateMutation.data;
  const selectedPlan = result?.plans?.[selectedPlanIdx];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <CalendarDays className="h-6 w-6 text-primary" />
          Weekly Profit Planner
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          AI generates 3 optimized weekly plans with full P&L breakdown
        </p>
      </div>

      {/* Input */}
      <Card>
        <CardContent className="p-5">
          <div className="flex flex-col sm:flex-row gap-4 items-end">
            <div className="flex-1 space-y-1.5">
              <Label>Driver</Label>
              <Select value={driverId} onValueChange={setDriverId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a driver..." />
                </SelectTrigger>
                <SelectContent>
                  {drivers?.map(d => (
                    <SelectItem key={d.id} value={String(d.id)}>
                      {d.name} — {d.homeBaseCity ?? "No home base"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="week-picker">Week Starting</Label>
              <input
                id="week-picker"
                type="date"
                value={weekStartDate}
                onChange={(e) => {
                  const d = e.target.value;
                  if (d) setWeekStartDate(d);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <p className="text-xs text-muted-foreground">{weekLabel}</p>
            </div>
            <Button
              onClick={handleGenerate}
              disabled={!driverId || generateMutation.isPending}
              className="shrink-0 sm:w-auto w-full"
            >
              {generateMutation.isPending ? (
                <><div className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin mr-2" />Generating...</>
              ) : (
                <><Zap className="h-4 w-4 mr-2" />Generate Plans</>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {!result && !generateMutation.isPending && (
        <Card className="border-dashed">
          <CardContent className="p-12 text-center">
            <CalendarDays className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-slate-500 font-medium">Select a driver and generate your weekly plan</p>
            <p className="text-sm text-muted-foreground mt-1">
              AI will create 3 optimized plans using your available loads, showing full P&L for each day.
            </p>
          </CardContent>
        </Card>
      )}

      {generateMutation.isPending && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map(i => (
              <Card key={i}><CardContent className="p-5"><Skeleton className="h-32 w-full" /></CardContent></Card>
            ))}
          </div>
          <Card><CardContent className="p-5"><Skeleton className="h-48 w-full" /></CardContent></Card>
        </div>
      )}

      {result && result.plans.length > 0 && (
        <>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Truck className="h-4 w-4" />
            <span>Plans for <strong className="text-slate-900">{result.driverName}</strong></span>
            {result.homeBase && (
              <><Home className="h-3.5 w-3.5 ml-2" /><span>{result.homeBase}</span></>
            )}
          </div>

          {/* 3 plan cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {result.plans.map((plan, i) => (
              <PlanCard
                key={plan.strategy}
                plan={plan}
                selected={selectedPlanIdx === i}
                onSelect={() => setSelectedPlanIdx(i)}
              />
            ))}
          </div>

          {/* Day-by-day breakdown for selected plan */}
          {selectedPlan && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base font-semibold">
                      Day-by-Day Plan — {selectedPlan.label}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    {selectedPlan.days.map((day: any) => (
                      <DayRow key={day.day} day={day} />
                    ))}
                  </CardContent>
                </Card>
              </div>
              <div>
                <CostBreakdown plan={selectedPlan} />
              </div>
            </div>
          )}

          <Card className="bg-slate-50 border-slate-200">
            <CardContent className="p-4">
              <p className="text-xs text-slate-500 leading-relaxed">
                <strong className="text-slate-700">Cost assumptions:</strong> Fuel at $0.55/mi, tolls at $0.08/mi, 10% dispatch fee. Net profit figures are estimates — actual results vary by fuel prices, actual toll routes, and load changes.
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
