import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetLoadBoardConfig,
  useUpsertLoadBoardConfig,
  useListLoadBoardResults,
  useRefreshLoadBoard,
  usePromoteLoadBoardResult,
  useDismissLoadBoardResult,
  getListLoadBoardResultsQueryKey,
  getGetLoadBoardConfigQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import {
  RefreshCw,
  Loader2,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Filter,
  Settings,
  TrendingUp,
  Star,
  Zap,
  Clock,
} from "lucide-react";

const EQUIPMENT_LABELS: Record<string, string> = {
  dry_van: "Dry Van",
  reefer: "Reefer",
  flatbed: "Flatbed",
  step_deck: "Step Deck",
  box_truck: "Box Truck",
  power_only: "Power Only",
};

const EQUIPMENT_TYPES = ["dry_van", "reefer", "flatbed", "step_deck"];

const US_STATES = [
  "AL","AR","AZ","CA","CO","CT","FL","GA","IA","ID","IL","IN","KS","KY","LA",
  "MA","MD","MI","MN","MO","MS","MT","NC","NE","NJ","NM","NV","NY","OH","OK",
  "OR","PA","SC","TN","TX","UT","VA","WA","WI","WV",
];

function scoreBadge(score: number | null | undefined) {
  if (score === null || score === undefined) return null;
  if (score >= 85) return <Badge className="bg-green-600 text-white">{score} Excellent</Badge>;
  if (score >= 70) return <Badge className="bg-blue-600 text-white">{score} Good</Badge>;
  if (score >= 50) return <Badge variant="outline" className="border-yellow-500 text-yellow-600">{score} Weak</Badge>;
  return <Badge variant="outline" className="border-red-400 text-red-500">{score} Reject</Badge>;
}

function rpmFor(rate: number, miles: number | null | undefined) {
  if (!miles || miles === 0) return null;
  return (rate / miles).toFixed(2);
}

function formatDate(d: string | null | undefined) {
  if (!d) return "—";
  const [y, m, day] = d.split("-");
  return `${m}/${day}/${y?.slice(2)}`;
}

function formatLastSync(d: string | null | undefined) {
  if (!d) return "Never";
  const dt = new Date(d);
  const now = new Date();
  const diff = Math.floor((now.getTime() - dt.getTime()) / 60000);
  if (diff < 1) return "Just now";
  if (diff < 60) return `${diff}m ago`;
  return `${Math.floor(diff / 60)}h ago`;
}

type ConfigFormState = {
  equipmentTypes: string[];
  originStates: string[];
  destinationStates: string[];
  minRpm: number;
  maxDeadheadMiles: number;
  pollIntervalMinutes: 5 | 10 | 15 | 30;
  active: boolean;
};

function ConfigSheet({ onSaved }: { onSaved: () => void }) {
  const { data: config } = useGetLoadBoardConfig();
  const upsert = useUpsertLoadBoardConfig();
  const { toast } = useToast();

  const [form, setForm] = useState<ConfigFormState>({
    equipmentTypes: config?.equipmentTypes ?? [],
    originStates: config?.originStates ?? [],
    destinationStates: config?.destinationStates ?? [],
    minRpm: config?.minRpm ?? 1.5,
    maxDeadheadMiles: config?.maxDeadheadMiles ?? 150,
    pollIntervalMinutes: (config?.pollIntervalMinutes as any) ?? 10,
    active: config?.active ?? true,
  });

  const toggleItem = (arr: string[], item: string): string[] =>
    arr.includes(item) ? arr.filter(x => x !== item) : [...arr, item];

  const handleSave = () => {
    upsert.mutate({ data: form }, {
      onSuccess: () => {
        toast({ title: "Configuration saved", description: "Load board will start fetching shortly." });
        onSaved();
      },
      onError: () => toast({ title: "Error", description: "Failed to save configuration.", variant: "destructive" }),
    });
  };

  return (
    <div className="space-y-5 py-2">
      <div>
        <Label className="text-sm font-medium mb-2 block">Equipment Types (blank = all)</Label>
        <div className="flex flex-wrap gap-2">
          {EQUIPMENT_TYPES.map(e => (
            <button
              key={e}
              onClick={() => setForm(f => ({ ...f, equipmentTypes: toggleItem(f.equipmentTypes, e) }))}
              className={`px-3 py-1 rounded-full text-xs border transition-colors ${form.equipmentTypes.includes(e) ? "bg-primary text-primary-foreground border-primary" : "border-muted-foreground/30 text-muted-foreground hover:border-primary/60"}`}
            >
              {EQUIPMENT_LABELS[e]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label className="text-sm mb-1 block">Min RPM</Label>
          <Input
            type="number" step="0.10" min="0" max="10"
            value={form.minRpm}
            onChange={e => setForm(f => ({ ...f, minRpm: parseFloat(e.target.value) || 0 }))}
          />
        </div>
        <div>
          <Label className="text-sm mb-1 block">Max Deadhead (mi)</Label>
          <Input
            type="number" step="10" min="0" max="500"
            value={form.maxDeadheadMiles}
            onChange={e => setForm(f => ({ ...f, maxDeadheadMiles: parseFloat(e.target.value) || 0 }))}
          />
        </div>
      </div>

      <div>
        <Label className="text-sm mb-1 block">Poll Interval</Label>
        <Select
          value={String(form.pollIntervalMinutes)}
          onValueChange={v => setForm(f => ({ ...f, pollIntervalMinutes: Number(v) as any }))}
        >
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="5">Every 5 minutes</SelectItem>
            <SelectItem value="10">Every 10 minutes</SelectItem>
            <SelectItem value="15">Every 15 minutes</SelectItem>
            <SelectItem value="30">Every 30 minutes</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label className="text-sm font-medium mb-2 block">Origin States (blank = all)</Label>
        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
          {US_STATES.map(s => (
            <button
              key={s}
              onClick={() => setForm(f => ({ ...f, originStates: toggleItem(f.originStates, s) }))}
              className={`px-2 py-0.5 rounded text-xs border transition-colors ${form.originStates.includes(s) ? "bg-primary text-primary-foreground border-primary" : "border-muted-foreground/30 text-muted-foreground hover:border-primary/60"}`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div>
        <Label className="text-sm font-medium mb-2 block">Destination States (blank = all)</Label>
        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
          {US_STATES.map(s => (
            <button
              key={s}
              onClick={() => setForm(f => ({ ...f, destinationStates: toggleItem(f.destinationStates, s) }))}
              className={`px-2 py-0.5 rounded text-xs border transition-colors ${form.destinationStates.includes(s) ? "bg-primary text-primary-foreground border-primary" : "border-muted-foreground/30 text-muted-foreground hover:border-primary/60"}`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Switch
          checked={form.active}
          onCheckedChange={v => setForm(f => ({ ...f, active: v }))}
        />
        <Label className="text-sm">Auto-polling active</Label>
      </div>

      <Button className="w-full" onClick={handleSave} disabled={upsert.isPending}>
        {upsert.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
        Save Configuration
      </Button>
    </div>
  );
}

export default function LoadBoard() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [statusFilter, setStatusFilter] = useState<string>("new");
  const [equipFilter, setEquipFilter] = useState<string>("all");
  const [minScore, setMinScore] = useState<string>("0");
  const [configOpen, setConfigOpen] = useState(false);

  const { data: config } = useGetLoadBoardConfig();
  const { data: page, isLoading, refetch } = useListLoadBoardResults({
    status: statusFilter,
    equipment: equipFilter === "all" ? undefined : equipFilter,
    minScore: Number(minScore) > 0 ? Number(minScore) : undefined,
    limit: 100,
    page: 1,
  });

  const refresh = useRefreshLoadBoard();
  const promote = usePromoteLoadBoardResult();
  const dismiss = useDismissLoadBoardResult();

  const handleRefresh = () => {
    refresh.mutate(undefined, {
      onSuccess: (data) => {
        toast({ title: "Feed refreshed", description: `Found ${data.found} new loads, ${data.highScore} high-score matches.` });
        queryClient.invalidateQueries({ queryKey: getListLoadBoardResultsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetLoadBoardConfigQueryKey() });
      },
      onError: () => toast({ title: "Refresh failed", variant: "destructive" }),
    });
  };

  const handlePromote = (id: number) => {
    promote.mutate({ id }, {
      onSuccess: () => {
        toast({ title: "Load promoted!", description: "Added to your pipeline. Check the Loads page." });
        queryClient.invalidateQueries({ queryKey: getListLoadBoardResultsQueryKey() });
      },
      onError: () => toast({ title: "Promote failed", variant: "destructive" }),
    });
  };

  const handleDismiss = (id: number) => {
    dismiss.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListLoadBoardResultsQueryKey() });
      },
      onError: () => toast({ title: "Dismiss failed", variant: "destructive" }),
    });
  };

  const stats = page?.stats;
  const results = page?.results ?? [];
  const lastSynced = page?.lastSyncedAt;
  const hasConfig = !!config;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Load Board</h1>
          <p className="text-muted-foreground text-sm flex items-center gap-1.5 mt-0.5">
            <Clock className="h-3.5 w-3.5" />
            Last synced: {formatLastSync(lastSynced)}
            {config && (
              <span className="text-xs ml-1 text-muted-foreground/70">
                · auto every {config.pollIntervalMinutes}m
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Sheet open={configOpen} onOpenChange={setConfigOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm">
                <Settings className="h-4 w-4 mr-2" />
                Configure
              </Button>
            </SheetTrigger>
            <SheetContent className="overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Load Board Settings</SheetTitle>
                <SheetDescription>Set equipment types, lane preferences, RPM floor, and polling frequency.</SheetDescription>
              </SheetHeader>
              <ConfigSheet onSaved={() => {
                setConfigOpen(false);
                refetch();
              }} />
            </SheetContent>
          </Sheet>
          <Button size="sm" onClick={handleRefresh} disabled={refresh.isPending}>
            {refresh.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4 mr-2" />
            )}
            Fetch Now
          </Button>
        </div>
      </div>

      {/* First-time setup prompt */}
      {!hasConfig && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="flex items-center gap-4 pt-5">
            <Zap className="h-8 w-8 text-primary flex-shrink-0" />
            <div className="flex-1">
              <p className="font-semibold">Set up your load board feed</p>
              <p className="text-sm text-muted-foreground mt-0.5">Configure your equipment types, lane preferences, and RPM floor to start seeing matched loads.</p>
            </div>
            <Button size="sm" onClick={() => setConfigOpen(true)}>
              <Settings className="h-4 w-4 mr-2" />
              Configure
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Stats row */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground mb-1">
                <TrendingUp className="h-4 w-4" />
                <span className="text-xs">Total Found</span>
              </div>
              <p className="text-2xl font-bold">{stats.totalFound}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground mb-1">
                <RefreshCw className="h-4 w-4" />
                <span className="text-xs">New</span>
              </div>
              <p className="text-2xl font-bold">{stats.newCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground mb-1">
                <Star className="h-4 w-4 text-yellow-500" />
                <span className="text-xs">High-Score (75+)</span>
              </div>
              <p className="text-2xl font-bold text-yellow-600">{stats.highScoreCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground mb-1">
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                <span className="text-xs">Promoted</span>
              </div>
              <p className="text-2xl font-bold text-green-600">{stats.promotedCount}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <Filter className="h-4 w-4 text-muted-foreground" />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-32 h-8 text-xs">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="new">New</SelectItem>
            <SelectItem value="promoted">Promoted</SelectItem>
            <SelectItem value="dismissed">Dismissed</SelectItem>
          </SelectContent>
        </Select>
        <Select value={equipFilter} onValueChange={setEquipFilter}>
          <SelectTrigger className="w-36 h-8 text-xs">
            <SelectValue placeholder="Equipment" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Equipment</SelectItem>
            {EQUIPMENT_TYPES.map(e => (
              <SelectItem key={e} value={e}>{EQUIPMENT_LABELS[e]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={minScore} onValueChange={setMinScore}>
          <SelectTrigger className="w-36 h-8 text-xs">
            <SelectValue placeholder="Min Score" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">All Scores</SelectItem>
            <SelectItem value="50">50+ Score</SelectItem>
            <SelectItem value="70">70+ Score</SelectItem>
            <SelectItem value="85">85+ Excellent</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground ml-auto">
          {results.length} of {page?.total ?? 0} loads
        </span>
      </div>

      {/* Results Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center h-48">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-muted-foreground">
              <RefreshCw className="h-8 w-8 mb-3 opacity-40" />
              <p className="font-medium">No loads found</p>
              <p className="text-sm mt-1">
                {!hasConfig
                  ? "Configure the feed above to start auto-matching loads."
                  : "Click \"Fetch Now\" to pull the latest loads."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="text-xs">
                    <TableHead>Lane</TableHead>
                    <TableHead>Pickup</TableHead>
                    <TableHead>Equip</TableHead>
                    <TableHead className="text-right">Rate</TableHead>
                    <TableHead className="text-right">Miles</TableHead>
                    <TableHead className="text-right">RPM</TableHead>
                    <TableHead>Broker</TableHead>
                    <TableHead>Top Driver</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead className="w-24">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {results.map(r => {
                    const isPending =
                      (promote.isPending && (promote.variables as any)?.id === r.id) ||
                      (dismiss.isPending && (dismiss.variables as any)?.id === r.id);
                    return (
                      <TableRow key={r.id} className={`text-sm ${r.status === "dismissed" ? "opacity-40" : ""}`}>
                        <TableCell>
                          <div className="flex items-center gap-1.5 font-medium">
                            <span className="text-muted-foreground">{r.originCity}, {r.originState}</span>
                            <ArrowRight className="h-3 w-3 text-muted-foreground/50 flex-shrink-0" />
                            <span>{r.destinationCity}, {r.destinationState}</span>
                          </div>
                          {r.commodity && (
                            <p className="text-xs text-muted-foreground">{r.commodity}</p>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDate(r.pickupDate)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs whitespace-nowrap">
                            {EQUIPMENT_LABELS[r.equipmentType] ?? r.equipmentType}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          ${r.rate.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {r.loadedMiles ? Math.round(r.loadedMiles).toLocaleString() : "—"}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {rpmFor(r.rate, r.loadedMiles) ? `$${rpmFor(r.rate, r.loadedMiles)}` : "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-[120px] truncate">
                          {r.brokerName ?? "—"}
                        </TableCell>
                        <TableCell className="text-xs max-w-[110px] truncate">
                          {r.matchedDriverName ?? <span className="text-muted-foreground">No drivers</span>}
                        </TableCell>
                        <TableCell>
                          {r.status === "promoted" ? (
                            <Badge className="bg-green-600 text-white text-xs">Promoted</Badge>
                          ) : r.status === "dismissed" ? (
                            <Badge variant="outline" className="text-xs">Dismissed</Badge>
                          ) : (
                            scoreBadge(r.matchScore)
                          )}
                        </TableCell>
                        <TableCell>
                          {r.status === "new" && (
                            <div className="flex items-center gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 hover:text-green-600"
                                title="Promote to pipeline"
                                disabled={isPending}
                                onClick={() => handlePromote(r.id)}
                              >
                                {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 hover:text-red-500"
                                title="Dismiss"
                                disabled={isPending}
                                onClick={() => handleDismiss(r.id)}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
