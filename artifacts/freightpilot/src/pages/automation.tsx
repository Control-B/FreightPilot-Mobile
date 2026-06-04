import { useState } from "react";
import {
  useListAutomationRules,
  useCreateAutomationRule,
  useUpdateAutomationRule,
  useDeleteAutomationRule,
  usePauseAutomationRule,
  useResumeAutomationRule,
  useListAutomationEvents,
  useRunAutomationDryRun,
  useListDrivers,
  getListAutomationRulesQueryKey,
  getListAutomationEventsQueryKey,
} from "@workspace/api-client-react";
import type { AutomationRule, AutomationEvent } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  Zap, Plus, Trash2, Pencil, Play, Pause, Bot, CheckCircle2, RefreshCw,
  ChevronRight, BookOpen, ArrowRightLeft, FlaskConical, Activity,
  BookmarkCheck, TrendingUp, Layers,
} from "lucide-react";

const EQUIPMENT_OPTIONS = ["dry_van", "reefer", "flatbed", "step_deck", "lowboy"];
const US_STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"];

const EVENT_META: Record<string, { label: string; color: string; icon: typeof Zap }> = {
  auto_book:     { label: "Auto-Booked",    color: "bg-green-100 text-green-700 border-green-200",  icon: BookmarkCheck },
  auto_counter:  { label: "Counter Queued", color: "bg-blue-100 text-blue-700 border-blue-200",    icon: ArrowRightLeft },
  dry_run_book:  { label: "Dry Run (book)", color: "bg-slate-100 text-slate-600 border-slate-200", icon: FlaskConical },
  dry_run_counter:{ label: "Dry Run (counter)", color: "bg-slate-100 text-slate-600 border-slate-200", icon: FlaskConical },
};

const RESULT_META: Record<string, { label: string; color: string }> = {
  booked:        { label: "Booked",        color: "text-green-700" },
  counter_queued:{ label: "Counter Queued",color: "text-blue-700" },
  dry_run:       { label: "Dry Run",       color: "text-slate-500" },
  skipped:       { label: "Skipped",       color: "text-muted-foreground" },
};

// ── Stats ───────────────────────────────────────────────────

function StatsBar({ rules, events }: {
  rules: AutomationRule[] | undefined;
  events: AutomationEvent[] | undefined;
}) {
  const active = rules?.filter(r => r.active).length ?? 0;
  const total = rules?.length ?? 0;
  const autoBooks = events?.filter(e => e.actionTaken === "auto_book").length ?? 0;
  const counters = events?.filter(e => e.actionTaken === "auto_counter").length ?? 0;

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {[
        { label: "Active Rules", value: active, sub: `of ${total} total`, icon: Zap, color: "text-primary" },
        { label: "Auto-Booked", value: autoBooks, sub: "total loads", icon: BookmarkCheck, color: "text-green-600" },
        { label: "Counters Sent", value: counters, sub: "total queued", icon: ArrowRightLeft, color: "text-blue-600" },
        { label: "Total Events", value: events?.length ?? 0, sub: "activity log", icon: Activity, color: "text-amber-600" },
      ].map(({ label, value, sub, icon: Icon, color }) => (
        <Card key={label} className="border border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-slate-50">
              <Icon className={`h-5 w-5 ${color}`} />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{value}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-xs text-muted-foreground">{sub}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ── Rule Builder Sheet ──────────────────────────────────────

interface RuleFormState {
  name: string;
  action: "auto_book" | "auto_counter";
  minRpm: string;
  maxDeadheadMiles: string;
  counterRpmTarget: string;
  equipmentTypes: string[];
  originStates: string[];
  destinationStates: string[];
  brokerWhitelist: string;
  brokerBlacklist: string;
  active: boolean;
  dryRun: boolean;
  driverId: string;
}

const DEFAULT_FORM: RuleFormState = {
  name: "",
  action: "auto_counter",
  minRpm: "2.5",
  maxDeadheadMiles: "",
  counterRpmTarget: "",
  equipmentTypes: [],
  originStates: [],
  destinationStates: [],
  brokerWhitelist: "",
  brokerBlacklist: "",
  active: true,
  dryRun: false,
  driverId: "",
};

function ruleToForm(rule: AutomationRule): RuleFormState {
  return {
    name: rule.name,
    action: rule.action as "auto_book" | "auto_counter",
    minRpm: String(rule.minRpm),
    maxDeadheadMiles: rule.maxDeadheadMiles != null ? String(rule.maxDeadheadMiles) : "",
    counterRpmTarget: rule.counterRpmTarget != null ? String(rule.counterRpmTarget) : "",
    equipmentTypes: rule.equipmentTypes,
    originStates: rule.originStates,
    destinationStates: rule.destinationStates,
    brokerWhitelist: rule.brokerWhitelist.join(", "),
    brokerBlacklist: rule.brokerBlacklist.join(", "),
    active: rule.active,
    dryRun: rule.dryRun,
    driverId: rule.driverId != null ? String(rule.driverId) : "",
  };
}

function RuleBuilderSheet({
  editingRule,
  onClose,
}: {
  editingRule?: AutomationRule | null;
  onClose?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<RuleFormState>(editingRule ? ruleToForm(editingRule) : DEFAULT_FORM);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const createMutation = useCreateAutomationRule();
  const updateMutation = useUpdateAutomationRule();
  const { data: drivers } = useListDrivers();
  const isEditing = Boolean(editingRule);

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: getListAutomationRulesQueryKey() });
  }

  function parseList(s: string): string[] {
    return s.split(",").map(x => x.trim()).filter(Boolean);
  }

  function handleSubmit() {
    if (!form.name.trim()) { toast({ title: "Name is required", variant: "destructive" }); return; }
    const data = {
      name: form.name.trim(),
      action: form.action,
      minRpm: Number(form.minRpm),
      maxDeadheadMiles: form.maxDeadheadMiles ? Number(form.maxDeadheadMiles) : null,
      counterRpmTarget: form.counterRpmTarget ? Number(form.counterRpmTarget) : null,
      equipmentTypes: form.equipmentTypes,
      originStates: form.originStates,
      destinationStates: form.destinationStates,
      brokerWhitelist: parseList(form.brokerWhitelist),
      brokerBlacklist: parseList(form.brokerBlacklist),
      active: form.active,
      dryRun: form.dryRun,
      driverId: form.driverId ? Number(form.driverId) : null,
    };

    if (isEditing && editingRule) {
      updateMutation.mutate({ id: editingRule.id, data }, {
        onSuccess: () => {
          toast({ title: "Rule updated" });
          invalidateAll();
          setOpen(false);
          onClose?.();
        },
        onError: () => toast({ title: "Error", description: "Could not update rule.", variant: "destructive" }),
      });
    } else {
      createMutation.mutate({ data }, {
        onSuccess: () => {
          toast({ title: "Rule created", description: "Automation rule is now active." });
          invalidateAll();
          setForm(DEFAULT_FORM);
          setOpen(false);
        },
        onError: () => toast({ title: "Error", description: "Could not create rule.", variant: "destructive" }),
      });
    }
  }

  function toggleArr(arr: string[], val: string): string[] {
    return arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val];
  }

  const isPending = createMutation.isPending || updateMutation.isPending;

  const trigger = isEditing ? (
    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => { setForm(ruleToForm(editingRule!)); setOpen(true); }}>
      <Pencil className="h-3.5 w-3.5" />
    </Button>
  ) : (
    <Button className="gap-2">
      <Plus className="h-4 w-4" />
      New Rule
    </Button>
  );

  return (
    <Sheet open={open} onOpenChange={v => { if (!v) { onClose?.(); } setOpen(v); }}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-primary" />
            {isEditing ? "Edit Rule" : "Create Automation Rule"}
          </SheetTitle>
        </SheetHeader>
        <p className="text-sm text-muted-foreground mt-2 mb-5">
          Define when and how loads should be auto-processed after each ingestion cycle.
        </p>

        <div className="space-y-5">
          <div className="space-y-1.5">
            <Label className="text-xs">Target Driver <span className="text-muted-foreground font-normal">(empty = global — applies to all drivers)</span></Label>
            <Select value={form.driverId} onValueChange={v => setForm(f => ({ ...f, driverId: v === "_global" ? "" : v }))}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue placeholder="Global (all drivers)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_global" className="text-sm text-muted-foreground">Global — all drivers</SelectItem>
                {drivers?.map(driver => (
                  <SelectItem key={driver.id} value={String(driver.id)} className="text-sm">
                    {driver.name} {driver.equipmentType ? `(${driver.equipmentType.replace("_", " ")})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Rule Name</Label>
            <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Auto-counter TX → CA dry van" className="h-8 text-sm" />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Action</Label>
            <Select value={form.action} onValueChange={v => setForm(f => ({ ...f, action: v as "auto_book" | "auto_counter" }))}>
              <SelectTrigger className="h-8 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto_counter" className="text-sm">Auto-Counter — queue a counter offer email</SelectItem>
                <SelectItem value="auto_book" className="text-sm">Auto-Book — move load straight to booked</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Min RPM ($)</Label>
              <Input type="number" step={0.1} value={form.minRpm} onChange={e => setForm(f => ({ ...f, minRpm: e.target.value }))} className="h-8 text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Max Deadhead (mi)</Label>
              <Input type="number" step={10} placeholder="No limit" value={form.maxDeadheadMiles} onChange={e => setForm(f => ({ ...f, maxDeadheadMiles: e.target.value }))} className="h-8 text-sm" />
            </div>
          </div>

          {form.action === "auto_counter" && (
            <div className="space-y-1.5">
              <Label className="text-xs">Counter RPM Target ($) <span className="text-muted-foreground font-normal">— leave blank for auto (1.18× offer)</span></Label>
              <Input type="number" step={0.1} placeholder="e.g. 3.00" value={form.counterRpmTarget} onChange={e => setForm(f => ({ ...f, counterRpmTarget: e.target.value }))} className="h-8 text-sm" />
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-xs">Equipment Types <span className="text-muted-foreground font-normal">(empty = all)</span></Label>
            <div className="flex flex-wrap gap-1.5">
              {EQUIPMENT_OPTIONS.map(eq => (
                <button
                  key={eq}
                  type="button"
                  onClick={() => setForm(f => ({ ...f, equipmentTypes: toggleArr(f.equipmentTypes, eq) }))}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium border capitalize transition-colors ${
                    form.equipmentTypes.includes(eq)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                  }`}
                >
                  {eq.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Origin States <span className="text-muted-foreground font-normal">(empty = all)</span></Label>
            <div className="flex flex-wrap gap-1">
              {US_STATES.map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setForm(f => ({ ...f, originStates: toggleArr(f.originStates, st) }))}
                  className={`px-1.5 py-0.5 rounded text-xs font-medium border transition-colors ${
                    form.originStates.includes(st)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Destination States <span className="text-muted-foreground font-normal">(empty = all)</span></Label>
            <div className="flex flex-wrap gap-1">
              {US_STATES.map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setForm(f => ({ ...f, destinationStates: toggleArr(f.destinationStates, st) }))}
                  className={`px-1.5 py-0.5 rounded text-xs font-medium border transition-colors ${
                    form.destinationStates.includes(st)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Broker Whitelist <span className="text-muted-foreground font-normal">(comma-separated, empty = all)</span></Label>
              <Input value={form.brokerWhitelist} onChange={e => setForm(f => ({ ...f, brokerWhitelist: e.target.value }))} placeholder="e.g. Echo, Coyote" className="h-8 text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Broker Blacklist <span className="text-muted-foreground font-normal">(comma-separated)</span></Label>
              <Input value={form.brokerBlacklist} onChange={e => setForm(f => ({ ...f, brokerBlacklist: e.target.value }))} placeholder="e.g. Acme Logistics" className="h-8 text-sm" />
            </div>
          </div>

          <Separator />

          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Switch checked={form.active} onCheckedChange={v => setForm(f => ({ ...f, active: v }))} id="rule-active" />
              <Label htmlFor="rule-active" className="text-sm cursor-pointer">Active (run on every ingestion cycle)</Label>
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={form.dryRun} onCheckedChange={v => setForm(f => ({ ...f, dryRun: v }))} id="rule-dry-run" />
              <Label htmlFor="rule-dry-run" className="text-sm cursor-pointer">
                Dry Run mode <span className="text-xs text-muted-foreground">(log matches but don't execute)</span>
              </Label>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button className="flex-1" disabled={isPending} onClick={handleSubmit}>
              {isPending ? "Saving..." : isEditing ? "Save Changes" : "Create Rule"}
            </Button>
            <Button variant="outline" onClick={() => { setOpen(false); onClose?.(); }}>Cancel</Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ── Rule Card ───────────────────────────────────────────────

function RuleCard({ rule, driverName }: { rule: AutomationRule; driverName?: string }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const pauseMutation = usePauseAutomationRule();
  const resumeMutation = useResumeAutomationRule();
  const deleteMutation = useDeleteAutomationRule();

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: getListAutomationRulesQueryKey() });
  }

  function handleToggle() {
    const mutation = rule.active ? pauseMutation : resumeMutation;
    mutation.mutate({ id: rule.id }, {
      onSuccess: () => {
        toast({ title: rule.active ? "Rule paused" : "Rule resumed" });
        invalidate();
      },
    });
  }

  function handleDelete() {
    deleteMutation.mutate({ id: rule.id }, {
      onSuccess: () => { toast({ title: "Rule deleted" }); invalidate(); },
    });
  }

  const actionColor = rule.action === "auto_book"
    ? "bg-green-100 text-green-700 border-green-200"
    : "bg-blue-100 text-blue-700 border-blue-200";

  return (
    <Card className={`border transition-all ${rule.active ? "border-slate-200" : "border-slate-100 opacity-70"}`}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Switch
              checked={rule.active}
              onCheckedChange={handleToggle}
              disabled={pauseMutation.isPending || resumeMutation.isPending}
            />
            <span className={`font-semibold text-sm ${rule.active ? "text-slate-900" : "text-muted-foreground"}`}>
              {rule.name}
            </span>
            <Badge variant="outline" className={`text-xs capitalize ${actionColor}`}>
              {rule.action === "auto_book" ? "Auto-Book" : "Auto-Counter"}
            </Badge>
            {rule.dryRun && (
              <Badge variant="secondary" className="text-xs bg-slate-100 text-slate-600">Dry Run</Badge>
            )}
            {driverName && (
              <Badge variant="secondary" className="text-xs bg-indigo-50 text-indigo-700 border border-indigo-200">
                {driverName}
              </Badge>
            )}
            {!rule.driverId && (
              <span className="text-xs text-muted-foreground">Global</span>
            )}
            {!rule.active && (
              <Badge variant="secondary" className="text-xs bg-slate-100 text-slate-500">Paused</Badge>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <RuleBuilderSheet editingRule={rule} />
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-muted-foreground hover:text-red-600"
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
          <span>Min RPM: <span className="font-medium text-slate-700">${rule.minRpm.toFixed(2)}</span></span>
          {rule.maxDeadheadMiles != null && (
            <span>Max deadhead: <span className="font-medium text-slate-700">{rule.maxDeadheadMiles} mi</span></span>
          )}
          {rule.action === "auto_counter" && rule.counterRpmTarget != null && (
            <span>Counter RPM: <span className="font-medium text-blue-700">${rule.counterRpmTarget.toFixed(2)}</span></span>
          )}
          {rule.action === "auto_counter" && rule.counterRpmTarget == null && (
            <span className="text-slate-400">Counter: auto (1.18×)</span>
          )}
        </div>

        {(rule.equipmentTypes.length > 0 || rule.originStates.length > 0 || rule.destinationStates.length > 0 || rule.brokerWhitelist.length > 0 || rule.brokerBlacklist.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {rule.equipmentTypes.map(eq => (
              <span key={eq} className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs rounded-full capitalize">{eq.replace("_", " ")}</span>
            ))}
            {rule.originStates.length > 0 && (
              <span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs rounded-full">From: {rule.originStates.join(", ")}</span>
            )}
            {rule.destinationStates.length > 0 && (
              <span className="px-2 py-0.5 bg-purple-50 text-purple-700 text-xs rounded-full">To: {rule.destinationStates.join(", ")}</span>
            )}
            {rule.brokerWhitelist.length > 0 && (
              <span className="px-2 py-0.5 bg-green-50 text-green-700 text-xs rounded-full">✓ {rule.brokerWhitelist.join(", ")}</span>
            )}
            {rule.brokerBlacklist.length > 0 && (
              <span className="px-2 py-0.5 bg-red-50 text-red-700 text-xs rounded-full">✗ {rule.brokerBlacklist.join(", ")}</span>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Activity Log ────────────────────────────────────────────

function EventRow({ event }: { event: AutomationEvent }) {
  const meta = EVENT_META[event.actionTaken];
  const resultMeta = RESULT_META[event.result];
  const Icon = meta?.icon ?? Activity;
  return (
    <div className="flex items-start gap-3 py-3 border-b border-slate-100 last:border-0">
      <div className={`mt-0.5 p-1.5 rounded-lg shrink-0 ${meta?.color ?? "bg-slate-100 text-slate-600"}`}>
        <Icon className="h-3.5 w-3.5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5 flex-wrap">
          <Badge variant="outline" className={`text-xs ${meta?.color}`}>{meta?.label ?? event.actionTaken}</Badge>
          <span className="text-sm font-medium text-slate-900 truncate">{event.lane}</span>
        </div>
        <p className="text-xs text-muted-foreground">
          Rule: <span className="font-medium text-slate-700">{event.ruleName}</span>
          {" · "}Offer: ${event.rate.toLocaleString()}
          {event.counterRate != null && <> · Counter: <span className="text-blue-700 font-medium">${event.counterRate.toLocaleString()}</span></>}
          {event.driverName && <> · {event.driverName}</>}
        </p>
        {event.notes && <p className="text-xs text-slate-500 mt-0.5">{event.notes}</p>}
        {event.loadId && (
          <Link href={`/loads/${event.loadId}`}>
            <Button variant="link" className="h-auto p-0 text-xs mt-0.5 gap-0.5 text-primary">
              View load <ChevronRight className="h-3 w-3" />
            </Button>
          </Link>
        )}
      </div>
      <div className="text-right shrink-0 space-y-0.5">
        <p className={`text-xs font-medium ${resultMeta?.color ?? "text-muted-foreground"}`}>{resultMeta?.label ?? event.result}</p>
        <p className="text-xs text-muted-foreground">{new Date(event.createdAt).toLocaleDateString()}</p>
        <p className="text-xs text-muted-foreground">{new Date(event.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>
      </div>
    </div>
  );
}

// ── Dry Run Panel ───────────────────────────────────────────

function DryRunPanel({ rules }: { rules: AutomationRule[] | undefined }) {
  const [selectedRuleIds, setSelectedRuleIds] = useState<number[]>([]);
  const [windowHours, setWindowHours] = useState(24);
  const [results, setResults] = useState<{
    totalScanned: number;
    matches: Array<{
      ruleId: number; ruleName: string; resultId: number; lane: string;
      brokerName: string | null; rate: number; counterRate: number | null;
      action: string; matchScore: number | null;
    }>;
  } | null>(null);
  const { toast } = useToast();
  const dryRunMutation = useRunAutomationDryRun();

  function handleRun() {
    dryRunMutation.mutate({ data: {
      ruleIds: selectedRuleIds.length > 0 ? selectedRuleIds : undefined,
      windowHours,
    }}, {
      onSuccess: (data) => {
        setResults(data as typeof results);
        toast({
          title: `Dry run complete`,
          description: `Scanned ${(data as any).totalScanned} results, found ${(data as any).matches.length} matches.`,
        });
      },
      onError: () => toast({ title: "Error", description: "Dry run failed.", variant: "destructive" }),
    });
  }

  function toggleRule(id: number) {
    setSelectedRuleIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  return (
    <div className="space-y-5">
      <Card className="border border-amber-200 bg-amber-50">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <FlaskConical className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-amber-900">Dry Run Mode</p>
              <p className="text-xs text-amber-700 mt-0.5">
                Simulate rule execution against recent load board results without actually booking or queuing anything.
                Useful for validating rules before going live.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label className="text-xs">Lookback Window</Label>
          <Select value={String(windowHours)} onValueChange={v => setWindowHours(Number(v))}>
            <SelectTrigger className="w-48 h-8 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="6">Last 6 hours</SelectItem>
              <SelectItem value="12">Last 12 hours</SelectItem>
              <SelectItem value="24">Last 24 hours</SelectItem>
              <SelectItem value="48">Last 48 hours</SelectItem>
              <SelectItem value="168">Last 7 days</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label className="text-xs">Rules to Simulate <span className="text-muted-foreground font-normal">(empty = all active)</span></Label>
          <div className="flex flex-wrap gap-2">
            {!rules?.length && <p className="text-xs text-muted-foreground">No rules created yet.</p>}
            {rules?.map(rule => (
              <button
                key={rule.id}
                type="button"
                onClick={() => toggleRule(rule.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                  selectedRuleIds.includes(rule.id)
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                }`}
              >
                {rule.name}
              </button>
            ))}
          </div>
        </div>

        <Button onClick={handleRun} disabled={dryRunMutation.isPending} className="gap-2">
          <FlaskConical className="h-4 w-4" />
          {dryRunMutation.isPending ? "Simulating..." : "Run Simulation"}
        </Button>
      </div>

      {results && (
        <Card className="border border-slate-200">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold text-slate-700 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Simulation Results
              </CardTitle>
              <div className="flex gap-3 text-xs text-muted-foreground">
                <span>Scanned: <span className="font-medium text-slate-700">{results.totalScanned}</span></span>
                <span>Matches: <span className="font-medium text-primary">{results.matches.length}</span></span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {results.matches.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
                No matches found in this window. Try relaxing the rule criteria or extending the lookback.
              </div>
            ) : (
              <div className="space-y-0">
                {results.matches.map((m, i) => (
                  <div key={i} className="flex items-start gap-3 py-3 border-b border-slate-100 last:border-0">
                    <div className={`mt-0.5 p-1.5 rounded-lg shrink-0 ${m.action === "auto_book" ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}>
                      {m.action === "auto_book" ? <BookmarkCheck className="h-3.5 w-3.5" /> : <ArrowRightLeft className="h-3.5 w-3.5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <Badge variant="outline" className={`text-xs ${m.action === "auto_book" ? "bg-green-100 text-green-700 border-green-200" : "bg-blue-100 text-blue-700 border-blue-200"}`}>
                          {m.action === "auto_book" ? "Would Auto-Book" : "Would Counter"}
                        </Badge>
                        <span className="text-sm font-medium text-slate-900">{m.lane}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Rule: <span className="font-medium text-slate-700">{m.ruleName}</span>
                        {" · "}Offer: ${m.rate.toLocaleString()}
                        {m.counterRate != null && <> · Counter: <span className="text-blue-700 font-medium">${m.counterRate.toLocaleString()}</span></>}
                        {m.matchScore != null && <> · Score: {m.matchScore}</>}
                        {m.brokerName && <> · {m.brokerName}</>}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ── Main Page ───────────────────────────────────────────────

export default function Automation() {
  const { data: rules, isLoading: rulesLoading } = useListAutomationRules();
  const { data: events, isLoading: eventsLoading } = useListAutomationEvents({ limit: 100 });
  const { data: drivers } = useListDrivers();
  const queryClient = useQueryClient();

  const driverNameById = Object.fromEntries((drivers ?? []).map(d => [d.id, d.name]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Zap className="h-6 w-6 text-primary" />
            Automation Engine
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Define rules to auto-book or auto-counter loads after each ingestion cycle — zero dispatcher action required.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              queryClient.invalidateQueries({ queryKey: getListAutomationRulesQueryKey() });
              queryClient.invalidateQueries({ queryKey: getListAutomationEventsQueryKey() });
            }}
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <RuleBuilderSheet />
        </div>
      </div>

      <StatsBar rules={rules} events={events} />

      <Tabs defaultValue="rules">
        <TabsList>
          <TabsTrigger value="rules" className="gap-2">
            <Layers className="h-4 w-4" />
            Rules
            {rules && rules.length > 0 && (
              <Badge className="ml-1 h-5 px-1.5 text-xs bg-primary text-primary-foreground border-0">
                {rules.filter(r => r.active).length}/{rules.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="log" className="gap-2">
            <Activity className="h-4 w-4" />
            Activity Log
            {events && events.length > 0 && (
              <Badge className="ml-1 h-5 px-1.5 text-xs bg-slate-200 text-slate-700 border-0">
                {events.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="dryrun" className="gap-2">
            <FlaskConical className="h-4 w-4" />
            Dry Run
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rules" className="mt-4 space-y-4">
          {rulesLoading && [1, 2].map(i => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-4">
                <Skeleton className="h-5 w-1/2 mb-3" />
                <Skeleton className="h-4 w-full" />
              </CardContent>
            </Card>
          ))}

          {!rulesLoading && (!rules || rules.length === 0) && (
            <Card className="border border-dashed">
              <CardContent className="py-16 text-center space-y-3">
                <div className="mx-auto h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center">
                  <Zap className="h-6 w-6 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-medium text-slate-900">No automation rules yet</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Create your first rule to auto-book or auto-counter loads that match your criteria.
                  </p>
                </div>
                <RuleBuilderSheet />
              </CardContent>
            </Card>
          )}

          {rules?.map(rule => (
            <RuleCard
              key={rule.id}
              rule={rule}
              driverName={rule.driverId != null ? driverNameById[rule.driverId] : undefined}
            />
          ))}
        </TabsContent>

        <TabsContent value="log" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-slate-700 flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary" />
                  Rule Execution Log
                </span>
                <span className="text-xs font-normal text-muted-foreground">Last 100 events</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {eventsLoading && (
                <div className="space-y-3">
                  {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-14 w-full" />)}
                </div>
              )}
              {!eventsLoading && (!events || events.length === 0) && (
                <div className="py-10 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
                  <Bot className="h-6 w-6 text-muted-foreground mx-auto mb-2" />
                  <p>No automation events yet.</p>
                  <p className="text-xs mt-1">Events appear here after each load board ingestion cycle.</p>
                </div>
              )}
              {events && events.length > 0 && (
                <div>
                  {events.map(event => (
                    <EventRow key={event.id} event={event} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="dryrun" className="mt-4">
          <DryRunPanel rules={rules} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
