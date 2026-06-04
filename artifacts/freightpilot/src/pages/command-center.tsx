import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetCommandCenterSummary,
  useGetCommandCenterAttentionItems,
  usePauseAllAutomation,
  useResumeAllAutomation,
  useUpdateLoadStatus,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import {
  Terminal, AlertTriangle, Activity, Zap, Mail, Bell, CheckCircle2,
  Clock, ChevronRight, ChevronDown, Pause, Play, TrendingUp,
  Package, Phone, ExternalLink, BarChart3, RefreshCw, Users,
  Radio,
} from "lucide-react";
import { formatDistanceToNow, format, parseISO } from "date-fns";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

// ── KPI Bar ─────────────────────────────────────────────────

function KpiBar({
  kpis,
}: {
  kpis: {
    autoBookedToday: number;
    outreachSentToday: number;
    confirmationsReceived: number;
    timeSavedMinutes: number;
  };
}) {
  const items = [
    { label: "Auto-Booked Today", value: kpis.autoBookedToday, icon: Zap, color: "text-green-600" },
    { label: "Outreach Sent", value: kpis.outreachSentToday, icon: Mail, color: "text-blue-600" },
    { label: "Driver Confirmations", value: kpis.confirmationsReceived, icon: CheckCircle2, color: "text-emerald-600" },
    { label: "Est. Time Saved", value: `${kpis.timeSavedMinutes}m`, icon: Clock, color: "text-purple-600" },
  ];
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {items.map((item) => (
        <Card key={item.label}>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
              <item.icon className={`h-5 w-5 ${item.color}`} />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{item.value}</p>
              <p className="text-xs text-muted-foreground leading-tight">{item.label}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ── Health Panel ─────────────────────────────────────────────

type LbStatus = "active" | "paused" | "not_configured";

function healthCardStyle(s: "ok" | "warn" | "paused" | "off") {
  return {
    ok: "text-green-700 bg-green-50 border-green-200",
    warn: "text-amber-700 bg-amber-50 border-amber-200",
    paused: "text-slate-500 bg-slate-50 border-slate-200",
    off: "text-slate-400 bg-slate-50 border-slate-200",
  }[s];
}

function HealthPanel({
  health,
  onPauseAll,
  onResumeAll,
  isPausing,
  isResuming,
}: {
  health: {
    rulesActive: number;
    rulesTotal: number;
    outreachQueueDepth: number;
    notificationsPending: number;
    lastAutomationEvent: string | null;
    lastOutreach: string | null;
    automationPaused: boolean;
    loadBoard?: {
      status: string;
      lastRunAt?: string | null;
      loadsFoundLastRun: number;
      highScoreMatchesLastRun: number;
      totalResultsIngested: number;
    } | null;
  };
  onPauseAll: () => void;
  onResumeAll: () => void;
  isPausing: boolean;
  isResuming: boolean;
}) {
  const lb = health.loadBoard;
  const lbStatusCode: LbStatus = !lb ? "not_configured" : (lb.status as LbStatus);

  const cards = [
    {
      label: "Automation Rules",
      value: `${health.rulesActive} / ${health.rulesTotal} active`,
      styleKey: health.automationPaused ? "paused" : health.rulesActive > 0 ? "ok" : "warn",
      sub: health.lastAutomationEvent
        ? `Last fired ${formatDistanceToNow(parseISO(health.lastAutomationEvent), { addSuffix: true })}`
        : "No events yet",
      icon: Zap,
      href: "/automation",
    },
    {
      label: "Outreach Queue",
      value: `${health.outreachQueueDepth} draft${health.outreachQueueDepth !== 1 ? "s" : ""}`,
      styleKey: health.outreachQueueDepth > 10 ? "warn" : "ok",
      sub: health.lastOutreach
        ? `Last sent ${formatDistanceToNow(parseISO(health.lastOutreach), { addSuffix: true })}`
        : "No emails sent yet",
      icon: Mail,
      href: "/outreach",
    },
    {
      label: "Notifications",
      value: `${health.notificationsPending} pending`,
      styleKey: health.notificationsPending > 5 ? "warn" : "ok",
      sub: "Driver booking confirmations",
      icon: Bell,
      href: "/settings",
    },
    {
      label: "Load Board",
      value: lbStatusCode === "not_configured"
        ? "Not configured"
        : lbStatusCode === "paused"
        ? "Paused"
        : `${lb!.loadsFoundLastRun} found last run`,
      styleKey: lbStatusCode === "active" ? "ok" : lbStatusCode === "paused" ? "paused" : "off",
      sub: lb?.lastRunAt
        ? `Last run ${formatDistanceToNow(parseISO(lb.lastRunAt), { addSuffix: true })} · ${lb.totalResultsIngested} total ingested`
        : lbStatusCode === "not_configured" ? "Set up in Load Board settings" : "Never run",
      icon: Radio,
      href: "/load-board",
    },
  ] as const;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Activity className="h-4 w-4 text-primary" />
            Automation Health
          </CardTitle>
          {health.automationPaused ? (
            <Button
              size="sm"
              variant="outline"
              className="gap-2 border-green-300 text-green-700 hover:bg-green-50"
              onClick={onResumeAll}
              disabled={isResuming}
            >
              <Play className="h-3.5 w-3.5" />
              {isResuming ? "Resuming…" : "Resume All"}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="gap-2 border-red-300 text-red-600 hover:bg-red-50"
              onClick={onPauseAll}
              disabled={isPausing}
            >
              <Pause className="h-3.5 w-3.5" />
              {isPausing ? "Pausing…" : "Pause All"}
            </Button>
          )}
        </div>
        {health.automationPaused && (
          <div className="flex items-center gap-2 mt-2 p-2 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-800">
            <Pause className="h-4 w-4 shrink-0" />
            All automation is paused. Rules will not auto-book or send outreach until resumed.
          </div>
        )}
      </CardHeader>
      <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {cards.map((c) => (
          <a key={c.label} href={c.href}>
            <div className={`rounded-lg border p-3 cursor-pointer hover:opacity-90 transition-opacity ${healthCardStyle(c.styleKey as any)}`}>
              <div className="flex items-center gap-2 mb-1.5">
                <c.icon className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-wide">{c.label}</span>
              </div>
              <p className="text-sm font-bold">{c.value}</p>
              <p className="text-xs mt-0.5 opacity-80">{c.sub}</p>
            </div>
          </a>
        ))}
      </CardContent>
    </Card>
  );
}

// ── Activity Feed ────────────────────────────────────────────

type FeedFilter = "all" | "auto_book" | "outreach" | "notification";

const EVENT_ICON = {
  auto_book: Zap,
  outreach: Mail,
  notification: Bell,
  load_ingestion: Package,
};
const EVENT_COLOR: Record<string, string> = {
  auto_book: "text-green-600 bg-green-50",
  outreach: "text-blue-600 bg-blue-50",
  notification: "text-purple-600 bg-purple-50",
  load_ingestion: "text-slate-600 bg-slate-100",
};

function resolveEventLink(event: {
  type: string;
  loadId?: number | null | undefined;
  driverId?: number | null | undefined;
  ruleId?: number | null | undefined;
}): string | null {
  if (event.loadId) return `/loads/${event.loadId}`;
  if (event.type === "notification" && event.driverId) return `/drivers`;
  if (event.type === "auto_book" && event.ruleId) return `/automation`;
  if (event.type === "outreach") return `/outreach`;
  return null;
}

function ResultBadge({ result }: { result: string }) {
  if (result === "booked" || result === "confirmed")
    return <Badge className="bg-green-100 text-green-800 border-green-200 text-[10px]">✓ {result}</Badge>;
  if (result === "issue" || result === "rejected")
    return <Badge variant="destructive" className="text-[10px]">{result}</Badge>;
  if (result === "countered" || result === "counter")
    return <Badge className="bg-blue-100 text-blue-800 border-blue-200 text-[10px]">{result}</Badge>;
  if (result === "sent" || result === "replied")
    return <Badge className="bg-purple-100 text-purple-800 border-purple-200 text-[10px]">{result}</Badge>;
  return <Badge variant="outline" className="text-[10px]">{result}</Badge>;
}

function ActivityFeed({
  events,
}: {
  events: {
    id: string;
    type: string;
    title: string;
    description: string;
    loadId?: number | null;
    driverId?: number | null;
    ruleId?: number | null;
    result: string;
    createdAt: string;
  }[];
}) {
  const [filter, setFilter] = useState<FeedFilter>("all");
  const filtered = filter === "all" ? events : events.filter((e) => e.type === filter);

  const filters: { key: FeedFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "auto_book", label: "Auto-Book" },
    { key: "outreach", label: "Outreach" },
    { key: "notification", label: "Notifications" },
  ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Terminal className="h-4 w-4 text-primary" />
            Live Activity Feed
          </CardTitle>
          <div className="flex gap-1">
            {filters.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  filter === f.key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-slate-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            No activity yet — run some automation rules to see events here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
            {filtered.map((event) => {
              const Icon = EVENT_ICON[event.type as keyof typeof EVENT_ICON] ?? Activity;
              const colors = EVENT_COLOR[event.type] ?? "text-slate-600 bg-slate-100";
              const link = resolveEventLink(event);
              const Row = (
                <div className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer">
                  <div className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${colors}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-slate-900">{event.title}</p>
                      <ResultBadge result={event.result} />
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 truncate">{event.description}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDistanceToNow(parseISO(event.createdAt), { addSuffix: true })}
                    </span>
                    {link && <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />}
                  </div>
                </div>
              );
              return link ? (
                <a key={event.id} href={link} className="block">
                  {Row}
                </a>
              ) : (
                <div key={event.id}>{Row}</div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Attention Items ──────────────────────────────────────────

const ATTENTION_PRIORITY_CARD: Record<string, string> = {
  high: "border-red-200 bg-red-50",
  medium: "border-amber-200 bg-amber-50",
  low: "border-slate-200 bg-slate-50",
};
const ATTENTION_BADGE: Record<string, string> = {
  high: "bg-red-100 text-red-800 border-red-200",
  medium: "bg-amber-100 text-amber-800 border-amber-200",
  low: "bg-slate-100 text-slate-700 border-slate-200",
};

function AttentionItems({
  items,
}: {
  items: {
    id: string;
    type: string;
    priority: string;
    title: string;
    description: string;
    loadId?: number | null;
    driverId?: number | null;
    lane?: string | null;
    reason: string;
    createdAt: string;
  }[];
}) {
  const { toast } = useToast();
  const promoteLoad = useUpdateLoadStatus({
    mutation: {
      onSuccess: (_, vars) => {
        toast({ title: "Load promoted", description: `Load #${vars.id} status set to offered.` });
      },
      onError: () => {
        toast({ title: "Promote failed", description: "Could not update load status.", variant: "destructive" });
      },
    },
  });

  if (items.length === 0) {
    return (
      <Card>
        <CardContent className="p-6 flex flex-col items-center gap-2 text-center">
          <CheckCircle2 className="h-8 w-8 text-green-500" />
          <p className="text-sm font-medium text-slate-700">All clear — no items need attention right now.</p>
          <p className="text-xs text-muted-foreground">
            Items appear here when loads score below automation thresholds, outreach stalls, or drivers report issues.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-2">
      {items.map((item) => (
        <div
          key={item.id}
          className={`rounded-lg border p-4 ${ATTENTION_PRIORITY_CARD[item.priority] ?? "border-slate-200 bg-slate-50"}`}
        >
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <Badge className={`text-[10px] ${ATTENTION_BADGE[item.priority]}`}>
                  {item.priority.toUpperCase()}
                </Badge>
                <Badge variant="outline" className="text-[10px] capitalize">
                  {item.type.replace(/_/g, " ")}
                </Badge>
                {item.lane && (
                  <Badge variant="outline" className="text-[10px]">
                    {item.lane}
                  </Badge>
                )}
              </div>
              <p className="text-sm font-semibold text-slate-900 leading-snug">{item.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>
              <p className="text-xs text-slate-600 mt-1.5 italic">{item.reason}</p>
            </div>
            <div className="flex flex-col gap-1.5 shrink-0">
              {item.loadId && (
                <a href={`/loads/${item.loadId}`}>
                  <Button size="sm" variant="outline" className="gap-1.5 text-xs h-7 w-full">
                    <Package className="h-3 w-3" />
                    View Load
                  </Button>
                </a>
              )}
              {item.type === "low_score_load" && item.loadId && (
                <Button
                  size="sm"
                  variant="default"
                  className="gap-1.5 text-xs h-7 w-full bg-blue-600 hover:bg-blue-700"
                  disabled={promoteLoad.isPending}
                  onClick={() =>
                    promoteLoad.mutate({ id: item.loadId as number, data: { status: "offered" } })
                  }
                >
                  <TrendingUp className="h-3 w-3" />
                  Promote Load
                </Button>
              )}
              {item.type === "low_score_load" && (
                <a href="/outreach">
                  <Button size="sm" variant="outline" className="gap-1.5 text-xs h-7 w-full">
                    <Mail className="h-3 w-3" />
                    Manual Email
                  </Button>
                </a>
              )}
              {item.type === "stale_outreach" && (
                <a href="/outreach">
                  <Button size="sm" variant="outline" className="gap-1.5 text-xs h-7 w-full">
                    <Mail className="h-3 w-3" />
                    Follow Up
                  </Button>
                </a>
              )}
              {item.type === "driver_issue" && item.driverId && (
                <a href="/drivers">
                  <Button size="sm" variant="outline" className="gap-1.5 text-xs h-7 w-full">
                    <Phone className="h-3 w-3" />
                    Call Driver
                  </Button>
                </a>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Daily Summary Panel ──────────────────────────────────────

function DailySummaryPanel({
  dailySummary,
}: {
  dailySummary: {
    today: { autoHandled: number; manualHandled: number; autoRevenue: number };
    yesterday: { autoHandled: number; manualHandled: number; autoRevenue: number };
    weeklyBarChart: { date: string; autoHandled: number; manualHandled: number }[];
  };
}) {
  const [open, setOpen] = useState(false);
  const { today, yesterday, weeklyBarChart } = dailySummary;

  const totalToday = today.autoHandled + today.manualHandled;
  const autoPct = totalToday > 0 ? Math.round((today.autoHandled / totalToday) * 100) : 0;

  const chartData = weeklyBarChart.map((d) => ({
    ...d,
    date: (() => {
      try {
        return format(parseISO(d.date), "MMM d");
      } catch {
        return d.date;
      }
    })(),
  }));

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card>
        <CollapsibleTrigger asChild>
          <CardHeader className="pb-3 cursor-pointer hover:bg-slate-50 rounded-t-lg transition-colors">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                Daily / Weekly Performance Summary
              </CardTitle>
              <div className="flex items-center gap-3">
                <span className="text-sm text-muted-foreground">{autoPct}% automated today</span>
                {open ? (
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                )}
              </div>
            </div>
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="pt-0 space-y-5">
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: "Today", stats: today },
                { label: "Yesterday", stats: yesterday },
              ].map(({ label, stats }) => (
                <div key={label} className="rounded-lg border p-3 bg-slate-50">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">{label}</p>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-1.5">
                        <Zap className="h-3.5 w-3.5 text-green-600" /> Auto-handled
                      </span>
                      <span className="font-bold text-green-700">{stats.autoHandled}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-slate-500" /> Manual
                      </span>
                      <span className="font-medium">{stats.manualHandled}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="flex items-center gap-1.5">
                        <TrendingUp className="h-3.5 w-3.5 text-blue-600" /> Auto Revenue
                      </span>
                      <span className="font-bold text-blue-700">${stats.autoRevenue.toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {chartData.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">
                  Last 7 Days — Auto vs Manual Loads
                </p>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#94a3b8" }}
                      axisLine={false}
                      tickLine={false}
                      width={28}
                      allowDecimals={false}
                    />
                    <Tooltip contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e2e8f0" }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="autoHandled" name="Auto-Booked" fill="#22c55e" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="manualHandled" name="Manual" fill="#94a3b8" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

// ── Main Page ────────────────────────────────────────────────

export default function CommandCenter() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: summary, isLoading: summaryLoading, refetch: refetchSummary } = useGetCommandCenterSummary(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { query: { refetchInterval: 30_000, refetchIntervalInBackground: false } as any }
  );
  const { data: attentionItems = [], isLoading: attentionLoading, refetch: refetchAttention } =
    useGetCommandCenterAttentionItems(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { query: { refetchInterval: 30_000, refetchIntervalInBackground: false } as any }
    );

  const pauseAll = usePauseAllAutomation({
    mutation: {
      onSuccess: () => {
        toast({
          title: "Automation paused",
          description: "All rules have been paused. No auto-booking or outreach will run until resumed.",
        });
        queryClient.invalidateQueries({ queryKey: ["/api/command-center/summary"] });
        refetchSummary();
      },
      onError: () =>
        toast({ title: "Error", description: "Failed to pause automation.", variant: "destructive" }),
    },
  });

  const resumeAll = useResumeAllAutomation({
    mutation: {
      onSuccess: () => {
        toast({
          title: "Automation resumed",
          description: "All rules are now active and will run normally.",
        });
        queryClient.invalidateQueries({ queryKey: ["/api/command-center/summary"] });
        refetchSummary();
      },
      onError: () =>
        toast({ title: "Error", description: "Failed to resume automation.", variant: "destructive" }),
    },
  });

  const handleRefresh = () => {
    refetchSummary();
    refetchAttention();
  };

  if (summaryLoading || attentionLoading) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <Skeleton className="h-7 w-52 mb-1.5" />
            <Skeleton className="h-4 w-80" />
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <Skeleton className="h-14 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!summary) return null;

  const highCount = attentionItems.filter((i: any) => i.priority === "high").length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Terminal className="h-6 w-6 text-primary" />
            Command Center
            {highCount > 0 && (
              <Badge variant="destructive" className="ml-1 text-xs">
                {highCount} urgent
              </Badge>
            )}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Automation cockpit — live activity, health monitoring, and dispatcher attention queue
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-2" onClick={handleRefresh}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      {/* KPI Bar */}
      <KpiBar kpis={summary.kpis} />

      {/* Automation Health + Global Pause */}
      <HealthPanel
        health={{
          rulesActive: summary.health.rulesActive,
          rulesTotal: summary.health.rulesTotal,
          outreachQueueDepth: summary.health.outreachQueueDepth,
          notificationsPending: summary.health.notificationsPending,
          lastAutomationEvent: summary.health.lastAutomationEvent ?? null,
          lastOutreach: summary.health.lastOutreach ?? null,
          automationPaused: summary.health.automationPaused,
          loadBoard: summary.health.loadBoard ?? null,
        }}
        onPauseAll={() => pauseAll.mutate(undefined)}
        onResumeAll={() => resumeAll.mutate(undefined)}
        isPausing={pauseAll.isPending}
        isResuming={resumeAll.isPending}
      />

      {/* Needs Attention */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle
            className={`h-4 w-4 ${highCount > 0 ? "text-red-500" : "text-amber-500"}`}
          />
          <h2 className="text-sm font-semibold text-slate-800">
            Needs Attention
            {attentionItems.length > 0 && (
              <span className="ml-2 text-muted-foreground font-normal">
                ({attentionItems.length} item{attentionItems.length !== 1 ? "s" : ""})
              </span>
            )}
          </h2>
        </div>
        <AttentionItems items={attentionItems as any} />
      </div>

      {/* Activity Feed */}
      <ActivityFeed events={summary.activityFeed as any} />

      {/* Daily Summary */}
      <DailySummaryPanel dailySummary={summary.dailySummary as any} />
    </div>
  );
}
