import { useParams } from "wouter";
import { Link } from "wouter";
import {
  useGetLoad,
  useUpdateLoadStatus,
  useListOutreachHistory,
  useListNotifications,
  useResendNotification,
  getListOutreachHistoryQueryKey,
  getListNotificationsQueryKey,
} from "@workspace/api-client-react";
import type { OutreachAttempt, Notification } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  ArrowLeft, DollarSign, Map, Calendar, Truck, User, Mail, MessageSquareText, Copy,
  ChevronRight, Bell, CheckCircle2, AlertCircle, XCircle, RotateCcw, MessageSquare,
} from "lucide-react";
import { format } from "date-fns";

const STATUS_OPTIONS = ["found", "offered", "negotiating", "booked", "dispatched", "delivered", "rejected"] as const;
const STATUS_COLOR: Record<string, string> = {
  found: "bg-slate-100 text-slate-700 border-slate-200",
  offered: "bg-sky-100 text-sky-700 border-sky-200",
  negotiating: "bg-yellow-100 text-yellow-700 border-yellow-200",
  booked: "bg-blue-100 text-blue-700 border-blue-200",
  dispatched: "bg-indigo-100 text-indigo-700 border-indigo-200",
  delivered: "bg-green-100 text-green-700 border-green-200",
  rejected: "bg-red-100 text-red-700 border-red-200",
};

const NOTIF_STATUS_META: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  queued: { label: "Queued", color: "bg-slate-100 text-slate-600 border-slate-200", icon: <Bell className="h-3.5 w-3.5" /> },
  sent: { label: "Sent", color: "bg-blue-100 text-blue-700 border-blue-200", icon: <Bell className="h-3.5 w-3.5" /> },
  confirmed: { label: "Confirmed", color: "bg-green-100 text-green-700 border-green-200", icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
  issue: { label: "Issue Flagged", color: "bg-amber-100 text-amber-700 border-amber-200", icon: <AlertCircle className="h-3.5 w-3.5" /> },
  failed: { label: "Failed", color: "bg-red-100 text-red-600 border-red-200", icon: <XCircle className="h-3.5 w-3.5" /> },
};

const OUTREACH_STATUS_META: Record<string, { label: string; color: string }> = {
  draft: { label: "Draft", color: "bg-slate-100 text-slate-700 border-slate-200" },
  sent: { label: "Sent", color: "bg-blue-100 text-blue-700 border-blue-200" },
  replied: { label: "Replied", color: "bg-amber-100 text-amber-700 border-amber-200" },
  booked: { label: "Booked!", color: "bg-green-100 text-green-700 border-green-200" },
  dismissed: { label: "Dismissed", color: "bg-red-100 text-red-600 border-red-200" },
};

function OutreachPreviewDialog({ attempt, open, onClose }: { attempt: OutreachAttempt; open: boolean; onClose: () => void }) {
  const { toast } = useToast();
  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-primary" />
            Outreach Draft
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
            <pre className="text-xs bg-slate-950 text-slate-100 rounded-lg p-4 whitespace-pre-wrap font-mono leading-relaxed max-h-72 overflow-y-auto">
              {attempt.draftContent}
            </pre>
            <Button size="sm" variant="ghost" className="absolute top-2 right-2 text-slate-400 hover:text-white"
              onClick={() => navigator.clipboard.writeText(attempt.draftContent).then(() => toast({ title: "Copied" }))}>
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

function OutreachAttemptRow({ attempt }: { attempt: OutreachAttempt }) {
  const [open, setOpen] = useState(false);
  const meta = OUTREACH_STATUS_META[attempt.status] ?? OUTREACH_STATUS_META.draft;
  return (
    <>
      <div className="flex items-center gap-3 py-3 border-b border-slate-100 last:border-0">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <Badge variant="outline" className={`text-xs ${meta.color}`}>{meta.label}</Badge>
            {attempt.matchScore != null && (
              <span className="text-xs text-muted-foreground">Score {attempt.matchScore}</span>
            )}
          </div>
          <p className="text-sm text-slate-700">
            Offer: ${attempt.rate.toLocaleString()} → Counter: ${attempt.counterRate.toLocaleString()}
            {attempt.counterRpm != null && <span className="text-muted-foreground"> (${attempt.counterRpm.toFixed(2)}/mi)</span>}
          </p>
          {attempt.simulatedReply && (
            <p className="text-xs text-amber-700 mt-0.5 truncate max-w-sm">💬 {attempt.simulatedReply}</p>
          )}
        </div>
        <div className="text-right shrink-0 space-y-0.5">
          <p className="text-xs text-muted-foreground">{new Date(attempt.createdAt).toLocaleDateString()}</p>
          {attempt.sentAt && <p className="text-xs text-blue-600">Sent</p>}
          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-muted-foreground" onClick={() => setOpen(true)}>
            View <ChevronRight className="h-3 w-3 ml-0.5" />
          </Button>
        </div>
      </div>
      <OutreachPreviewDialog attempt={attempt} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function NotificationRow({ notification, loadId }: { notification: Notification; loadId: number }) {
  const resendMutation = useResendNotification();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const meta = NOTIF_STATUS_META[notification.status] ?? NOTIF_STATUS_META.sent;
  const isEmail = notification.channel === "email";

  function handleResend() {
    resendMutation.mutate(
      { id: notification.id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListNotificationsQueryKey({ loadId }) });
          toast({ title: "Notification resent" });
        },
        onError: () => toast({ title: "Error", description: "Could not resend.", variant: "destructive" }),
      }
    );
  }

  return (
    <div className="flex items-start gap-3 py-3 border-b border-slate-100 last:border-0">
      <div className={`mt-0.5 h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${isEmail ? "bg-blue-50" : "bg-green-50"}`}>
        {isEmail ? <Mail className="h-3.5 w-3.5 text-blue-600" /> : <MessageSquare className="h-3.5 w-3.5 text-green-600" />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 mb-0.5">
          <span className="text-xs font-medium text-slate-700 capitalize">{notification.channel.toUpperCase()}</span>
          <Badge variant="outline" className={`gap-1 text-xs ${meta.color}`}>
            {meta.icon}
            {meta.label}
          </Badge>
          <span className="text-xs text-muted-foreground capitalize">{notification.templateType.replace("_", " ")}</span>
        </div>
        {notification.subject && (
          <p className="text-xs text-slate-600 font-medium truncate">{notification.subject}</p>
        )}
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground mt-1">
          {notification.sentAt && (
            <span>Sent {format(new Date(notification.sentAt), "MMM d, h:mm a")}</span>
          )}
          {notification.respondedAt && (
            <span className={notification.response === "confirmed" ? "text-green-700" : "text-amber-700"}>
              {notification.response === "confirmed" ? "✓ Driver confirmed" : "⚠ Issue flagged"} {format(new Date(notification.respondedAt), "MMM d, h:mm a")}
            </span>
          )}
        </div>
      </div>
      <Button
        size="sm"
        variant="ghost"
        className="shrink-0 h-7 px-2 text-xs text-muted-foreground gap-1"
        disabled={resendMutation.isPending}
        onClick={handleResend}
      >
        <RotateCcw className="h-3 w-3" />
        Resend
      </Button>
    </div>
  );
}

export default function LoadDetail() {
  const params = useParams<{ id: string }>();
  const loadId = Number(params.id);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: load, isLoading } = useGetLoad(loadId);
  const { data: outreachAttempts, isLoading: outreachLoading } = useListOutreachHistory({ loadId });
  const { data: notifications, isLoading: notifLoading } = useListNotifications({ loadId });
  const statusMutation = useUpdateLoadStatus();

  function handleStatusChange(status: string) {
    statusMutation.mutate({ id: loadId, data: { status: status as typeof STATUS_OPTIONS[number] } }, {
      onSuccess: () => {
        toast({ title: "Status updated", description: `Load marked as ${status}.` });
        queryClient.invalidateQueries({ queryKey: ["getLoad", loadId] });
        queryClient.invalidateQueries({ queryKey: ["listLoads"] });
        queryClient.invalidateQueries({ queryKey: getListOutreachHistoryQueryKey({ loadId }) });
        queryClient.invalidateQueries({ queryKey: getListNotificationsQueryKey({ loadId }) });
      },
      onError: () => toast({ title: "Error", description: "Could not update status.", variant: "destructive" }),
    });
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-lg" />)}
        </div>
        <Skeleton className="h-64 rounded-lg" />
      </div>
    );
  }

  if (!load) {
    return (
      <div className="text-center py-16">
        <p className="text-muted-foreground">Load not found.</p>
        <Link href="/loads">
          <Button variant="outline" className="mt-4">Back to Loads</Button>
        </Link>
      </div>
    );
  }

  const rpm = load.loadedMiles ? load.rate / load.loadedMiles : null;
  const statusColor = STATUS_COLOR[load.status] ?? "bg-slate-100 text-slate-700 border-slate-200";

  const confirmedCount = notifications?.filter(n => n.response === "confirmed").length ?? 0;
  const issueCount = notifications?.filter(n => n.status === "issue").length ?? 0;
  const sentCount = notifications?.filter(n => n.status === "sent").length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/loads">
          <Button variant="ghost" size="icon" className="h-8 w-8">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge variant="outline" className={`capitalize ${statusColor}`}>{load.status}</Badge>
            {load.score && (
              <Badge variant="secondary" className={
                load.score >= 85 ? "bg-green-100 text-green-800" :
                load.score >= 70 ? "bg-blue-100 text-blue-800" :
                load.score >= 50 ? "bg-yellow-100 text-yellow-800" :
                "bg-red-100 text-red-800"
              }>
                Score: {load.score}
              </Badge>
            )}
            {confirmedCount > 0 && (
              <Badge variant="outline" className="gap-1 bg-green-100 text-green-700 border-green-200 text-xs">
                <CheckCircle2 className="h-3 w-3" /> Driver Confirmed
              </Badge>
            )}
            {issueCount > 0 && (
              <Badge variant="outline" className="gap-1 bg-amber-100 text-amber-700 border-amber-200 text-xs">
                <AlertCircle className="h-3 w-3" /> Issue Flagged
              </Badge>
            )}
            {sentCount > 0 && confirmedCount === 0 && issueCount === 0 && (
              <Badge variant="outline" className="gap-1 bg-blue-100 text-blue-700 border-blue-200 text-xs">
                <Bell className="h-3 w-3" /> Notified
              </Badge>
            )}
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {load.originCity}, {load.originState} → {load.destinationCity}, {load.destinationState}
          </h1>
        </div>
        <Select value={load.status} onValueChange={handleStatusChange} disabled={statusMutation.isPending}>
          <SelectTrigger className="w-36 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map(s => (
              <SelectItem key={s} value={s} className="capitalize text-xs">{s}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground mb-1">
              <DollarSign className="h-4 w-4" /><span className="text-xs">Rate</span>
            </div>
            <p className="text-xl font-bold text-slate-900">${load.rate.toLocaleString()}</p>
            {rpm && <p className="text-xs text-muted-foreground">${rpm.toFixed(2)}/mi</p>}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground mb-1">
              <Map className="h-4 w-4" /><span className="text-xs">Miles</span>
            </div>
            <p className="text-xl font-bold text-slate-900">{load.loadedMiles?.toLocaleString() ?? "—"}</p>
            {load.deadheadMiles != null && <p className="text-xs text-muted-foreground">{load.deadheadMiles} mi deadhead</p>}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground mb-1">
              <Calendar className="h-4 w-4" /><span className="text-xs">Pickup</span>
            </div>
            <p className="text-lg font-bold text-slate-900">{format(new Date(load.pickupDate), "MMM d")}</p>
            {load.deliveryDate && <p className="text-xs text-muted-foreground">Del. {format(new Date(load.deliveryDate), "MMM d")}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-muted-foreground mb-1">
              <Truck className="h-4 w-4" /><span className="text-xs">Equipment</span>
            </div>
            <p className="text-lg font-bold text-slate-900 capitalize">{load.equipmentType.replace("_", " ")}</p>
            {load.weight != null && <p className="text-xs text-muted-foreground">{load.weight.toLocaleString()} lbs</p>}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="details">
        <TabsList>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="notifications" className="gap-2">
            <Bell className="h-3.5 w-3.5" />
            Notifications
            {notifications && notifications.length > 0 && (
              <Badge className="ml-1 h-5 px-1.5 text-xs bg-primary text-primary-foreground border-0">
                {notifications.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="outreach" className="gap-2">
            <Mail className="h-3.5 w-3.5" />
            Outreach
            {outreachAttempts && outreachAttempts.length > 0 && (
              <Badge className="ml-1 h-5 px-1.5 text-xs bg-primary text-primary-foreground border-0">
                {outreachAttempts.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="mt-4">
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Broker</h3>
                  <div className="space-y-1.5">
                    <p className="font-medium text-slate-900">{load.brokerName ?? "Unknown Broker"}</p>
                    {load.brokerPhone && <p className="text-sm text-muted-foreground">{load.brokerPhone}</p>}
                    {load.brokerEmail && <p className="text-sm text-muted-foreground">{load.brokerEmail}</p>}
                  </div>
                </div>
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wide">Driver</h3>
                  {(load as any).driver ? (
                    <div className="flex items-center gap-3">
                      <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <User className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-slate-900">{(load as any).driver.name}</p>
                        <p className="text-xs text-muted-foreground capitalize">{(load as any).driver.equipmentType?.replace("_", " ")}</p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No driver assigned</p>
                  )}
                </div>
              </div>
              {load.commodity && (
                <div className="border-t pt-4">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Commodity</p>
                  <p className="text-sm text-slate-700">{load.commodity}</p>
                </div>
              )}
              {load.notes && (
                <div className="border-t pt-4">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1">Notes</p>
                  <p className="text-sm text-slate-700">{load.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-slate-700">Driver Notifications</CardTitle>
                {notifications && notifications.length > 0 && (
                  <div className="flex gap-2 text-xs text-muted-foreground">
                    {confirmedCount > 0 && <span className="text-green-700 font-medium">{confirmedCount} confirmed</span>}
                    {issueCount > 0 && <span className="text-amber-700 font-medium">{issueCount} issue</span>}
                    {sentCount > 0 && confirmedCount === 0 && issueCount === 0 && <span className="text-blue-700 font-medium">{sentCount} awaiting</span>}
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {notifLoading && (
                <div className="space-y-3">
                  {[1, 2].map(i => <Skeleton key={i} className="h-14 w-full" />)}
                </div>
              )}
              {!notifLoading && (!notifications || notifications.length === 0) && (
                <div className="py-10 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
                  <Bell className="h-6 w-6 text-muted-foreground mx-auto mb-2 opacity-50" />
                  <p>No notifications sent for this load.</p>
                  <p className="text-xs mt-1">Notifications are sent automatically when a load is booked.</p>
                </div>
              )}
              {notifications && notifications.length > 0 && (
                <div>
                  {notifications.map(n => (
                    <NotificationRow key={n.id} notification={n} loadId={loadId} />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="outreach" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-slate-700">Outreach Attempts</CardTitle>
                <Link href="/outreach">
                  <Button variant="ghost" size="sm" className="text-xs gap-1 text-muted-foreground">
                    View All Outreach <ChevronRight className="h-3 w-3" />
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {outreachLoading && (
                <div className="space-y-3">
                  {[1, 2, 3].map(i => <Skeleton key={i} className="h-14 w-full" />)}
                </div>
              )}
              {!outreachLoading && (!outreachAttempts || outreachAttempts.length === 0) && (
                <div className="py-10 text-center text-sm text-muted-foreground border border-dashed rounded-lg">
                  <Mail className="h-6 w-6 text-muted-foreground mx-auto mb-2" />
                  <p>No outreach attempts for this load yet.</p>
                  <Link href="/outreach">
                    <Button variant="link" className="text-xs mt-1 h-auto p-0">Go to Outreach Queue</Button>
                  </Link>
                </div>
              )}
              {outreachAttempts && outreachAttempts.length > 0 && (
                <div>
                  {outreachAttempts.map(attempt => (
                    <OutreachAttemptRow key={attempt.id} attempt={attempt} />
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
