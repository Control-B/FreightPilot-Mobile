import { useGetRevenueSummary, useGetRevenueByWeek, useGetRevenueByDriver } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DollarSign, TrendingUp, Package, Percent } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts";
import { format, parseISO } from "date-fns";

export default function Revenue() {
  const { data: summary, isLoading: loadingSummary } = useGetRevenueSummary();
  const { data: byWeek, isLoading: loadingWeek } = useGetRevenueByWeek();
  const { data: byDriver, isLoading: loadingDriver } = useGetRevenueByDriver();

  const weekChartData = (byWeek || []).map(w => ({
    week: (() => { try { return format(parseISO(w.weekEnding), "MMM d"); } catch { return w.weekEnding; } })(),
    Gross: Math.round(w.grossRevenue),
    Dispatch: Math.round(w.dispatchRevenue),
  }));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Revenue Dashboard</h1>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Gross Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${(summary?.totalGrossRevenue || 0).toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">All time</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Dispatch Revenue</CardTitle>
            <Percent className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${(summary?.totalDispatchRevenue || 0).toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">10% dispatch fee</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Avg Rate Per Mile</CardTitle>
            <TrendingUp className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${(summary?.averageRpm || 0).toFixed(2)}</div>
            <p className="text-xs text-muted-foreground mt-1">Fleet average</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pending Payment</CardTitle>
            <Package className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${(summary?.pendingPayment || 0).toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">Awaiting invoice</p>
          </CardContent>
        </Card>
      </div>

      {/* Best Lane */}
      {summary?.bestLane && (
        <Card className="bg-primary/5 border-primary/20">
          <CardContent className="p-4 flex items-center gap-3">
            <TrendingUp className="h-5 w-5 text-primary" />
            <div>
              <p className="text-sm font-medium text-slate-900">Best Performing Lane</p>
              <p className="text-lg font-bold text-primary">{summary.bestLane}</p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Weekly Revenue Chart */}
        <Card>
          <CardHeader>
            <CardTitle>Revenue by Week</CardTitle>
          </CardHeader>
          <CardContent>
            {weekChartData.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">
                No weekly data yet. Complete some loads to see revenue trends.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={weekChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="week" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `$${(v/1000).toFixed(0)}k`} />
                  <Tooltip formatter={(value: number) => [`$${value.toLocaleString()}`, '']} />
                  <Bar dataKey="Gross" fill="#6366f1" radius={[4,4,0,0]} />
                  <Bar dataKey="Dispatch" fill="#a5b4fc" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Revenue by Driver */}
        <Card>
          <CardHeader>
            <CardTitle>Revenue by Driver</CardTitle>
          </CardHeader>
          <CardContent>
            {!byDriver || byDriver.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">
                No driver revenue data yet.
              </div>
            ) : (
              <div className="space-y-4">
                {byDriver.map(d => (
                  <div key={d.driverId} className="flex items-center gap-4">
                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-sm flex-shrink-0">
                      {d.driverName?.charAt(0) || "?"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-sm font-medium text-slate-900 truncate">{d.driverName}</p>
                        <span className="text-sm font-bold text-slate-700 ml-2">${d.grossRevenue.toLocaleString()}</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${byDriver.length > 0 ? (d.grossRevenue / Math.max(...byDriver.map(x => x.grossRevenue))) * 100 : 0}%` }}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{d.loadCount} load{d.loadCount !== 1 ? 's' : ''} · Dispatch: ${d.dispatchRevenue.toLocaleString()}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-blue-700">{summary?.bookedLoads || 0}</div>
            <div className="text-xs font-medium text-slate-500 uppercase mt-1">Booked</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-green-700">{summary?.deliveredLoads || 0}</div>
            <div className="text-xs font-medium text-slate-500 uppercase mt-1">Delivered</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-slate-700">${(summary?.totalNetRevenue || 0).toLocaleString()}</div>
            <div className="text-xs font-medium text-slate-500 uppercase mt-1">Net Revenue</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-primary">{summary?.bestLane || "—"}</div>
            <div className="text-xs font-medium text-slate-500 uppercase mt-1">Top Lane</div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
