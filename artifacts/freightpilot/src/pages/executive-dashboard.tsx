import { useGetDashboardExecutive } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { TrendingUp, TrendingDown, Minus, DollarSign, Truck, BarChart3, MapPin, Users, Building2, Sparkles, Activity } from "lucide-react";

function StatCard({
  title,
  value,
  sub,
  icon: Icon,
  trend,
  trendValue,
  className = "",
}: {
  title: string;
  value: string;
  sub?: string;
  icon: React.ElementType;
  trend?: "up" | "down" | "neutral";
  trendValue?: string;
  className?: string;
}) {
  const TrendIcon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;
  const trendColor = trend === "up" ? "text-green-600" : trend === "down" ? "text-red-500" : "text-slate-400";

  return (
    <Card className={`relative overflow-hidden ${className}`}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{title}</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
            {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
            {trendValue && (
              <div className={`flex items-center gap-1 mt-1.5 text-xs font-medium ${trendColor}`}>
                <TrendIcon className="h-3 w-3" />
                {trendValue}
              </div>
            )}
          </div>
          <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <Icon className="h-5 w-5 text-primary" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function HealthScore({ score }: { score: number }) {
  const color = score >= 75 ? "text-green-600" : score >= 50 ? "text-amber-500" : "text-red-500";
  const bgColor = score >= 75 ? "bg-green-500" : score >= 50 ? "bg-amber-500" : "bg-red-500";
  const label = score >= 75 ? "Excellent" : score >= 50 ? "Good" : "Needs Attention";

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Business Health Score</p>
            <p className={`text-4xl font-bold mt-1 ${color}`}>{score}</p>
            <p className={`text-sm font-medium mt-0.5 ${color}`}>{label}</p>
          </div>
          <Activity className="h-8 w-8 text-muted-foreground/30" />
        </div>
        <div className="h-2 rounded-full bg-slate-100">
          <div
            className={`h-2 rounded-full ${bgColor} transition-all`}
            style={{ width: `${score}%` }}
          />
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Composite score based on RPM, utilization, compliance, and revenue growth
        </p>
      </CardContent>
    </Card>
  );
}

function TopTable<T extends Record<string, any>>({
  title,
  icon: Icon,
  rows,
  columns,
}: {
  title: string;
  icon: React.ElementType;
  rows: T[];
  columns: { label: string; key: keyof T; format?: (v: any) => string; badge?: boolean }[];
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Icon className="h-4 w-4 text-primary" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground p-4 text-center">No data yet</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {rows.map((row, i) => (
              <div key={i} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs text-muted-foreground w-4 shrink-0">{i + 1}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {String(row[columns[0].key])}
                    </p>
                    {columns[1] && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {columns[1].format ? columns[1].format(row[columns[1].key]) : String(row[columns[1].key])}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {columns.slice(2).map(col => (
                    <div key={String(col.key)} className="text-right">
                      <p className="text-xs text-muted-foreground">{col.label}</p>
                      <p className="text-sm font-semibold text-slate-800">
                        {col.format ? col.format(row[col.key]) : String(row[col.key])}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function ExecutiveDashboard() {
  const { data, isLoading } = useGetDashboardExecutive();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-primary" />
            Executive Dashboard
          </h1>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Card key={i}><CardContent className="p-5"><Skeleton className="h-16 w-full" /></CardContent></Card>
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const growthTrend = data.revenueGrowthPct > 5 ? "up" : data.revenueGrowthPct < -5 ? "down" : "neutral";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <BarChart3 className="h-6 w-6 text-primary" />
          Executive Dashboard
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">Your business at a glance — KPIs, performance rankings, and AI advisory</p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <StatCard
          title="Total Revenue"
          value={`$${data.totalRevenue.toLocaleString()}`}
          icon={DollarSign}
          trend={growthTrend}
          trendValue={`${data.revenueGrowthPct >= 0 ? "+" : ""}${data.revenueGrowthPct}% this week`}
        />
        <StatCard
          title="Net Profit"
          value={`$${data.netProfit.toLocaleString()}`}
          sub="After fuel, tolls & dispatch"
          icon={TrendingUp}
        />
        <StatCard
          title="Profit / Truck"
          value={`$${data.profitPerTruck.toLocaleString()}`}
          sub="Average per active truck"
          icon={Truck}
        />
        <StatCard
          title="Cost Per Mile"
          value={`$${data.costPerMile.toFixed(2)}`}
          sub="Fuel + tolls (loaded miles)"
          icon={MapPin}
        />
        <StatCard
          title="Fleet Utilization"
          value={`${data.utilizationPct}%`}
          sub="Active trucks vs capacity"
          icon={Activity}
          trend={data.utilizationPct >= 70 ? "up" : data.utilizationPct < 40 ? "down" : "neutral"}
          trendValue={data.utilizationPct >= 70 ? "Strong utilization" : data.utilizationPct < 40 ? "Low — find loads" : "Moderate"}
        />
        <HealthScore score={data.businessHealthScore} />
      </div>

      {/* AI Advisory */}
      {data.advisoryBullets.length > 0 && (
        <Card className="border-purple-200 bg-purple-50">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2 text-purple-900">
              <Sparkles className="h-4 w-4 text-purple-600" />
              AI Business Advisory
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {data.advisoryBullets.map((bullet, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-purple-900">
                  <span className="text-purple-400 mt-0.5 shrink-0">▸</span>
                  {bullet}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Top Lanes */}
      <TopTable
        title="Top Lanes by RPM"
        icon={MapPin}
        rows={data.topLanes}
        columns={[
          { label: "Lane", key: "lane" },
          { label: "Loads", key: "loadCount", format: v => `${v} loads` },
          { label: "Avg RPM", key: "avgRpm", format: v => `$${v.toFixed(2)}/mi` },
          { label: "Revenue", key: "totalRevenue", format: v => `$${Math.round(v).toLocaleString()}` },
        ]}
      />

      {/* Top Drivers */}
      <TopTable
        title="Top Drivers by Revenue"
        icon={Users}
        rows={data.topDrivers}
        columns={[
          { label: "Driver", key: "driverName" },
          { label: "Loads", key: "loadCount", format: v => `${v} loads · ${/* avg rpm */ ""}` },
          { label: "Avg RPM", key: "avgRpm", format: v => `$${v.toFixed(2)}/mi` },
          { label: "Gross", key: "grossRevenue", format: v => `$${Math.round(v).toLocaleString()}` },
        ]}
      />

      {/* Top Brokers */}
      <TopTable
        title="Top Brokers by Volume"
        icon={Building2}
        rows={data.topBrokers}
        columns={[
          { label: "Broker", key: "brokerName" },
          { label: "Loads", key: "loadCount", format: v => `${v} load${v !== 1 ? "s" : ""}` },
          { label: "Avg Rate", key: "avgRate", format: v => `$${Math.round(v).toLocaleString()}` },
          { label: "Total", key: "totalRevenue", format: v => `$${Math.round(v).toLocaleString()}` },
        ]}
      />
    </div>
  );
}
