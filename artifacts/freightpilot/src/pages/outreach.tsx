import { useState } from "react";
import {
  useListOutreachRules,
  useCreateOutreachRule,
  useUpdateOutreachRule,
  useDeleteOutreachRule,
  useGetOutreachQueue,
  useListOutreachHistory,
  useSendOutreachAttempt,
  useDismissOutreachAttempt,
  useSimulateOutreachReply,
  useUpdateOutreachAttempt,
  getGetOutreachQueueQueryKey,
  getListOutreachHistoryQueryKey,
  getListOutreachRulesQueryKey,
} from "@workspace/api-client-react";
import type { OutreachAttempt, OutreachRule } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import {
  Mail, Send, X, Bot, Settings2, Plus, Trash2, ChevronDown, ChevronUp,
  Clock, MessageSquareText, Handshake, Copy, RefreshCw, Zap, Pencil,
} from "lucide-react";

const EQUIPMENT_OPTIONS = ["dry_van", "reefer", "flatbed", "step_deck", "lowboy"];

const STATUS_META: Record<string, { label: string; color: string }> = {
  draft: { label: "Draft", color: "bg-slate-100 text-slate-700 border-slate-200" },
  sent: { label: "Sent", color: "bg-blue-100 text-blue-700 border-blue-200" },
  replied: { label: "Replied", color: "bg-amber-100 text-amber-700 border-amber-200" },
  booked: { label: "Booked!", color: "bg-green-100 text-green-700 border-green-200" },
  dismissed: { label: "Dismissed", color: "bg-red-100 text-red-600 border-red-200" },
};

function StatsBar({ stats }: { stats: { drafts: number; sent: number; replied: number; booked: number } | null }) {
  const items = [
    { label: "Drafts Ready", value: stats?.drafts ?? 0, icon: Mail, color: "text-slate-600" },
    { label: "Sent", value: stats?.sent ?? 0, icon: Send, color: "text-blue-600" },
    { label: "Replied", value: stats?.replied ?? 0, icon: MessageSquareText, color: "text-amber-600" },
    { label: "Booked", value: stats?.booked ?? 0, icon: Handshake, color: "text-green-600" },
  ];
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {items.map(({ label, value, icon: Icon, color }) => (
        <Card key={label} className="border border-slate-200">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="p-2 rounded-lg bg-slate-50">
              <Icon className={`h-5 w-5 ${color}`} />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900">{value}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function EditDraftDialog({ attempt, open, onClose }: { attempt: OutreachAttempt; open: boolean; onClose: () => void }) {
  const [subject, setSubject] = useState(attempt.draftSubject ?? "");
  const [content, setContent] = useState(attempt.draftContent);
  const [counterRate, setCounterRate] = useState(String(attempt.counterRate));
  const updateMutation = useUpdateOutreachAttempt();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  function handleSave() {
    updateMutation.mutate({ id: attempt.id, data: {
      draftSubject: subject,
      draftContent: content,
      counterRate: Number(counterRate),
    }}, {
      onSuccess: () => {
        toast({ title: "Draft saved", description: "Your edits have been saved." });
        queryClient.invalidateQueries({ queryKey: getGetOutreachQueueQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListOutreachHistoryQueryKey() });
        onClose();
      },
      onError: () => toast({ title: "Error", description: "Could not save draft.", variant: "destructive" }),
    });
  }

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-primary" />
            Edit Draft
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Subject Line</Label>
            <Input value={subject} onChange={e => setSubject(e.target.value)} className="text-sm" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Counter Rate ($)</Label>
            <Input type="number" step={50} value={counterRate} onChange={e => setCounterRate(e.target.value)} className="text-sm" />
            <p className="text-xs text-muted-foreground">This is the rate you'll ask for in the email.</p>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Email Body</Label>
            <Textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              rows={14}
              className="font-mono text-xs resize-none"
            />
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" disabled={updateMutation.isPending} onClick={handleSave}>
              {updateMutation.isPending ? "Saving..." : "Save Draft"}
            </Button>
            <Button variant="outline" onClick={onClose}>Cancel</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EmailPreviewDialog({ attempt, open, onClose }: { attempt: OutreachAttempt; open: boolean; onClose: () => void }) {
  const { toast } = useToast();
  function copy() {
    navigator.clipboard.writeText(attempt.draftContent).then(() =>
      toast({ title: "Email copied", description: "Draft copied to clipboard." })
    );
  }
  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-primary" />
            Email Draft
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {attempt.draftSubject && (
            <div className="bg-slate-50 rounded-lg p-3 border border-slate-200">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Subject</p>
              <p className="text-sm font-medium text-slate-900">{attempt.draftSubject}</p>
            </div>
          )}
          <div className="relative">
            <pre className="text-xs bg-slate-950 text-slate-100 rounded-lg p-4 whitespace-pre-wrap font-mono leading-relaxed max-h-96 overflow-y-auto">
              {attempt.draftContent}
            </pre>
            <Button
              size="sm"
              variant="ghost"
              className="absolute top-2 right-2 text-slate-400 hover:text-white"
              onClick={copy}
            >
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
          {attempt.simulatedReply && (
            <div className={`rounded-lg border p-4 ${attempt.status === "booked" ? "bg-green-50 border-green-200" : "bg-amber-50 border-amber-200"}`}>
              <p className={`text-xs font-semibold uppercase tracking-wide mb-1.5 flex items-center gap-1.5 ${attempt.status === "booked" ? "text-green-800" : "text-amber-800"}`}>
                <MessageSquareText className="h-3.5 w-3.5" /> Broker Reply
              </p>
              <p className={`text-sm leading-relaxed ${attempt.status === "booked" ? "text-green-900" : "text-amber-900"}`}>
                {attempt.simulatedReply}
              </p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AttemptCard({ attempt }: { attempt: OutreachAttempt }) {
  const [expanded, setExpanded] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const sendMutation = useSendOutreachAttempt();
  const dismissMutation = useDismissOutreachAttempt();
  const replyMutation = useSimulateOutreachReply();

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: getGetOutreachQueueQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListOutreachHistoryQueryKey() });
  }

  function handleSend() {
    sendMutation.mutate({ id: attempt.id }, {
      onSuccess: () => { toast({ title: "Email sent", description: "Marked as sent to broker." }); invalidate(); },
      onError: () => toast({ title: "Error", description: "Could not mark as sent.", variant: "destructive" }),
    });
  }

  function handleDismiss() {
    dismissMutation.mutate({ id: attempt.id }, {
      onSuccess: () => { toast({ title: "Dismissed" }); invalidate(); },
      onError: () => toast({ title: "Error", description: "Could not dismiss.", variant: "destructive" }),
    });
  }

  function handleSimulateReply() {
    replyMutation.mutate({ id: attempt.id }, {
      onSuccess: (data) => {
        const status = (data as OutreachAttempt).status;
        toast({
          title: status === "booked" ? "🎉 Broker booked!" : "Broker replied",
          description: status === "booked"
            ? "The broker accepted your counter rate. Activity logged."
            : "Broker responded to your email.",
        });
        invalidate();
      },
      onError: () => toast({ title: "Error", description: "Simulation failed.", variant: "destructive" }),
    });
  }

  const meta = STATUS_META[attempt.status] ?? STATUS_META.draft;
  const previewLines = attempt.draftContent.split("\n").slice(0, 4).join("\n");

  return (
    <>
      <Card className="border border-slate-200 hover:border-slate-300 transition-all">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <Badge variant="outline" className={`text-xs ${meta.color}`}>{meta.label}</Badge>
                {attempt.matchScore != null && (
                  <Badge variant="secondary" className={
                    attempt.matchScore >= 85 ? "bg-green-100 text-green-800" :
                    attempt.matchScore >= 70 ? "bg-blue-100 text-blue-800" :
                    "bg-yellow-100 text-yellow-800"
                  }>Score: {attempt.matchScore}</Badge>
                )}
                {attempt.equipmentType && (
                  <span className="text-xs text-muted-foreground capitalize">{attempt.equipmentType.replace("_", " ")}</span>
                )}
              </div>
              <p className="font-bold text-slate-900">{attempt.lane}</p>
              <p className="text-sm text-muted-foreground mt-0.5">
                {attempt.brokerName ?? "Unknown Broker"} &nbsp;·&nbsp;
                Offer: <span className="font-medium text-slate-700">${attempt.rate.toLocaleString()}</span>
                &nbsp;·&nbsp;
                Counter: <span className="font-semibold text-blue-700">${attempt.counterRate.toLocaleString()}</span>
                {attempt.counterRpm != null && (
                  <span className="text-xs text-muted-foreground"> (${attempt.counterRpm.toFixed(2)}/mi)</span>
                )}
              </p>
            </div>
          </div>

          <div
            className="bg-slate-50 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-100 transition-colors"
            onClick={() => setExpanded(e => !e)}
          >
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide truncate max-w-xs">
                {attempt.draftSubject ?? "Email Draft"}
              </p>
              {expanded ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground shrink-0" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
            </div>
            <pre className={`text-xs text-slate-700 font-mono leading-relaxed whitespace-pre-wrap ${expanded ? "" : "line-clamp-3"}`}>
              {expanded ? attempt.draftContent : previewLines}
            </pre>
          </div>

          {attempt.simulatedReply && (
            <div className={`rounded-lg border p-3 ${attempt.status === "booked" ? "bg-green-50 border-green-200" : "bg-amber-50 border-amber-200"}`}>
              <p className={`text-xs font-semibold uppercase tracking-wide mb-1 flex items-center gap-1.5 ${attempt.status === "booked" ? "text-green-800" : "text-amber-800"}`}>
                <MessageSquareText className="h-3 w-3" /> Broker Reply
              </p>
              <p className={`text-sm leading-relaxed ${attempt.status === "booked" ? "text-green-900" : "text-amber-900"}`}>
                {attempt.simulatedReply}
              </p>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <Button
              size="sm"
              variant="ghost"
              className="gap-1.5 text-muted-foreground text-xs"
              onClick={() => setPreviewOpen(true)}
            >
              <Mail className="h-3.5 w-3.5" /> View Draft
            </Button>
            <div className="flex-1" />
            {attempt.status === "draft" && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-muted-foreground border-slate-200 hover:bg-slate-50 text-xs"
                  onClick={() => setEditOpen(true)}
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-red-600 border-red-200 hover:bg-red-50 text-xs"
                  disabled={dismissMutation.isPending}
                  onClick={handleDismiss}
                >
                  <X className="h-3.5 w-3.5" /> Dismiss
                </Button>
                <Button
                  size="sm"
                  className="gap-1.5 text-xs"
                  disabled={sendMutation.isPending}
                  onClick={handleSend}
                >
                  <Send className="h-3.5 w-3.5" /> Send
                </Button>
              </>
            )}
            {attempt.status === "sent" && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-red-600 border-red-200 hover:bg-red-50 text-xs"
                  disabled={dismissMutation.isPending}
                  onClick={handleDismiss}
                >
                  <X className="h-3.5 w-3.5" /> Dismiss
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-amber-600 border-amber-200 hover:bg-amber-50 text-xs"
                  disabled={replyMutation.isPending}
                  onClick={handleSimulateReply}
                >
                  <Bot className="h-3.5 w-3.5" /> Simulate Reply
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <EmailPreviewDialog attempt={attempt} open={previewOpen} onClose={() => setPreviewOpen(false)} />
      {attempt.status === "draft" && (
        <EditDraftDialog attempt={attempt} open={editOpen} onClose={() => setEditOpen(false)} />
      )}
    </>
  );
}

function HistoryRow({ attempt }: { attempt: OutreachAttempt }) {
  const meta = STATUS_META[attempt.status] ?? STATUS_META.draft;
  const [previewOpen, setPreviewOpen] = useState(false);
  return (
    <>
      <div className="flex items-center gap-3 py-3 border-b border-slate-100 last:border-0">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <Badge variant="outline" className={`text-xs ${meta.color}`}>{meta.label}</Badge>
            <span className="text-sm font-medium text-slate-900 truncate">{attempt.lane}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {attempt.brokerName ?? "Unknown"} · $
            {attempt.rate.toLocaleString()} → $
            {attempt.counterRate.toLocaleString()}
            {attempt.matchScore != null && ` · Score ${attempt.matchScore}`}
          </p>
          {attempt.simulatedReply && (
            <p className="text-xs text-amber-700 mt-0.5 truncate max-w-sm">
              💬 {attempt.simulatedReply}
            </p>
          )}
        </div>
        <div className="text-right shrink-0">
          <p className="text-xs text-muted-foreground">
            {new Date(attempt.createdAt).toLocaleDateString()}
          </p>
          {attempt.sentAt && (
            <p className="text-xs text-blue-600">
              Sent {new Date(attempt.sentAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs text-muted-foreground mt-0.5"
            onClick={() => setPreviewOpen(true)}
          >
            View
          </Button>
        </div>
      </div>
      <EmailPreviewDialog attempt={attempt} open={previewOpen} onClose={() => setPreviewOpen(false)} />
    </>
  );
}

function RulesSheet() {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [minScore, setMinScore] = useState("75");
  const [minRpm, setMinRpm] = useState("2.0");
  const [autoSend, setAutoSend] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState<string[]>([]);

  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: rules, isLoading } = useListOutreachRules();
  const createMutation = useCreateOutreachRule();
  const updateMutation = useUpdateOutreachRule();
  const deleteMutation = useDeleteOutreachRule();

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: getListOutreachRulesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetOutreachQueueQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListOutreachHistoryQueryKey() });
  }

  function handleCreate() {
    if (!name.trim()) { toast({ title: "Name is required", variant: "destructive" }); return; }
    createMutation.mutate({ data: {
      name: name.trim(),
      minScore: Number(minScore),
      minRpm: Number(minRpm),
      equipmentTypes: selectedEquipment,
      autoSend,
    }}, {
      onSuccess: () => {
        toast({ title: "Rule created", description: "Outreach rule is now active." });
        invalidateAll();
        setCreating(false);
        setName(""); setMinScore("75"); setMinRpm("2.0"); setAutoSend(false); setSelectedEquipment([]);
      },
      onError: () => toast({ title: "Error", description: "Could not create rule.", variant: "destructive" }),
    });
  }

  function handleToggle(rule: OutreachRule) {
    updateMutation.mutate({ id: rule.id, data: { active: !rule.active } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListOutreachRulesQueryKey() });
        toast({ title: rule.active ? "Rule paused" : "Rule activated" });
      },
    });
  }

  function handleDelete(rule: OutreachRule) {
    deleteMutation.mutate({ id: rule.id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListOutreachRulesQueryKey() });
        toast({ title: "Rule deleted" });
      },
    });
  }

  function toggleEquipment(eq: string) {
    setSelectedEquipment(prev =>
      prev.includes(eq) ? prev.filter(e => e !== eq) : [...prev, eq]
    );
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" className="gap-2">
          <Settings2 className="h-4 w-4" />
          Configure Rules
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-primary" />
            Outreach Rules
          </SheetTitle>
        </SheetHeader>
        <p className="text-sm text-muted-foreground mt-2 mb-5">
          Rules evaluate each load board result and auto-draft outreach emails for matching loads.
        </p>

        <div className="space-y-3 mb-5">
          {isLoading && [1, 2].map(i => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}
          {!isLoading && rules?.length === 0 && (
            <div className="py-8 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
              No rules yet. Create your first one below.
            </div>
          )}
          {rules?.map(rule => (
            <div key={rule.id} className="border border-slate-200 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Switch checked={rule.active} onCheckedChange={() => handleToggle(rule)} />
                  <span className={`text-sm font-medium ${rule.active ? "text-slate-900" : "text-muted-foreground"}`}>
                    {rule.name}
                  </span>
                  {rule.autoSend && (
                    <Badge className="bg-blue-100 text-blue-700 text-xs border-0">Auto-send</Badge>
                  )}
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-muted-foreground hover:text-red-600"
                  onClick={() => handleDelete(rule)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span>Min score: <span className="font-medium text-slate-700">{rule.minScore}</span></span>
                <span>Min RPM: <span className="font-medium text-slate-700">${rule.minRpm.toFixed(2)}</span></span>
                {rule.equipmentTypes.length > 0 && (
                  <span>Equipment: <span className="font-medium text-slate-700 capitalize">{rule.equipmentTypes.join(", ").replace(/_/g, " ")}</span></span>
                )}
              </div>
            </div>
          ))}
        </div>

        <Separator className="mb-5" />

        {!creating ? (
          <Button variant="outline" className="w-full gap-2" onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" />
            Add Rule
          </Button>
        ) : (
          <div className="space-y-4 border border-slate-200 rounded-lg p-4 bg-slate-50">
            <p className="text-sm font-semibold text-slate-900">New Rule</p>

            <div className="space-y-1.5">
              <Label className="text-xs">Rule Name</Label>
              <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. High Score Dry Van" className="h-8 text-sm" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Min Score (0–100)</Label>
                <Input type="number" min={0} max={100} value={minScore} onChange={e => setMinScore(e.target.value)} className="h-8 text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Min RPM ($)</Label>
                <Input type="number" step={0.1} min={0} value={minRpm} onChange={e => setMinRpm(e.target.value)} className="h-8 text-sm" />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">Equipment Types (leave empty for all)</Label>
              <div className="flex flex-wrap gap-2">
                {EQUIPMENT_OPTIONS.map(eq => (
                  <button
                    key={eq}
                    type="button"
                    onClick={() => toggleEquipment(eq)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors capitalize ${
                      selectedEquipment.includes(eq)
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    {eq.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Switch checked={autoSend} onCheckedChange={setAutoSend} id="auto-send" />
              <Label htmlFor="auto-send" className="text-xs cursor-pointer">
                Auto-send (skip draft review)
              </Label>
            </div>

            <div className="flex gap-2">
              <Button size="sm" className="flex-1" disabled={createMutation.isPending} onClick={handleCreate}>
                {createMutation.isPending ? "Creating..." : "Create Rule"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => { setCreating(false); setName(""); setMinScore("75"); setMinRpm("2.0"); setAutoSend(false); setSelectedEquipment([]); }}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function Outreach() {
  const { data: queueData, isLoading: queueLoading } = useGetOutreachQueue();
  const { data: history, isLoading: historyLoading } = useListOutreachHistory();
  const queryClient = useQueryClient();

  const items = queueData?.items ?? [];
  const stats = queueData?.stats ?? null;
  const draftItems = items.filter(i => i.status === "draft");
  const sentItems = items.filter(i => i.status === "sent");

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Outreach Queue</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            AI-drafted emails for load board matches — review, edit, send, and track responses.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              queryClient.invalidateQueries({ queryKey: getGetOutreachQueueQueryKey() });
              queryClient.invalidateQueries({ queryKey: getListOutreachHistoryQueryKey() });
            }}
          >
            <RefreshCw className="h-4 w-4" />
          </Button>
          <RulesSheet />
        </div>
      </div>

      <StatsBar stats={stats} />

      <Tabs defaultValue="queue">
        <TabsList>
          <TabsTrigger value="queue" className="gap-2">
            <Mail className="h-4 w-4" />
            Queue
            {stats && stats.drafts + stats.sent > 0 && (
              <Badge className="ml-1 h-5 px-1.5 text-xs bg-primary text-primary-foreground border-0">
                {stats.drafts + stats.sent}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-2">
            <Clock className="h-4 w-4" />
            History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="queue" className="mt-4 space-y-4">
          {queueLoading && [1, 2, 3].map(i => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-4">
                <Skeleton className="h-5 w-2/3 mb-3" />
                <Skeleton className="h-4 w-full mb-2" />
                <Skeleton className="h-16 w-full" />
              </CardContent>
            </Card>
          ))}

          {!queueLoading && items.length === 0 && (
            <Card className="border border-dashed">
              <CardContent className="py-16 text-center space-y-3">
                <div className="mx-auto h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center">
                  <Mail className="h-6 w-6 text-muted-foreground" />
                </div>
                <div>
                  <p className="font-medium text-slate-900">No outreach drafts yet</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Create an outreach rule to auto-draft emails when load board matches arrive.
                  </p>
                </div>
                <RulesSheet />
              </CardContent>
            </Card>
          )}

          {draftItems.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-slate-400" />
                <p className="text-sm font-semibold text-slate-700">Drafts Ready to Send ({draftItems.length})</p>
              </div>
              {draftItems.map(attempt => (
                <AttemptCard key={attempt.id} attempt={attempt} />
              ))}
            </div>
          )}

          {sentItems.length > 0 && (
            <div className="space-y-3 mt-4">
              <div className="flex items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-blue-500" />
                <p className="text-sm font-semibold text-slate-700">Awaiting Reply ({sentItems.length})</p>
              </div>
              {sentItems.map(attempt => (
                <AttemptCard key={attempt.id} attempt={attempt} />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-slate-700">All Outreach Attempts</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {historyLoading && (
                <div className="space-y-3">
                  {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-14 w-full" />)}
                </div>
              )}
              {!historyLoading && (!history || history.length === 0) && (
                <div className="py-10 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
                  No outreach history yet.
                </div>
              )}
              {history && history.length > 0 && (
                <div>
                  {history.map(attempt => (
                    <HistoryRow key={attempt.id} attempt={attempt} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
