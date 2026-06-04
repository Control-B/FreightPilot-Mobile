import { useState } from "react";
import { useListDrivers, useListNotifications } from "@workspace/api-client-react";
import type { Notification } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Plus, Search, MapPin, Truck, Phone, Mail, Bell,
  CheckCircle2, AlertCircle, XCircle, MessageSquare, Loader2,
} from "lucide-react";
import { format } from "date-fns";

const NOTIF_STATUS_META: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  queued: { label: "Queued", color: "bg-slate-100 text-slate-600 border-slate-200", icon: <Bell className="h-3.5 w-3.5" /> },
  sent: { label: "Sent", color: "bg-blue-100 text-blue-700 border-blue-200", icon: <Bell className="h-3.5 w-3.5" /> },
  confirmed: { label: "Confirmed", color: "bg-green-100 text-green-700 border-green-200", icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
  issue: { label: "Issue Flagged", color: "bg-amber-100 text-amber-700 border-amber-200", icon: <AlertCircle className="h-3.5 w-3.5" /> },
  failed: { label: "Failed", color: "bg-red-100 text-red-600 border-red-200", icon: <XCircle className="h-3.5 w-3.5" /> },
};

function DriverNotificationHistory({ driverId, driverName, open, onClose }: {
  driverId: number;
  driverName: string;
  open: boolean;
  onClose: () => void;
}) {
  const { data: notifications, isLoading } = useListNotifications({ driverId });

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            Notification History — {driverName}
          </DialogTitle>
        </DialogHeader>

        {isLoading && (
          <div className="py-8 flex justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {!isLoading && (!notifications || notifications.length === 0) && (
          <div className="py-10 text-center border border-dashed rounded-lg">
            <Bell className="h-7 w-7 text-muted-foreground mx-auto mb-2 opacity-40" />
            <p className="text-sm text-muted-foreground">No notifications sent to this driver yet.</p>
            <p className="text-xs text-muted-foreground mt-1">Notifications are sent automatically when a load is booked.</p>
          </div>
        )}

        {notifications && notifications.length > 0 && (
          <div className="space-y-0">
            {notifications.map(n => {
              const meta = NOTIF_STATUS_META[n.status] ?? NOTIF_STATUS_META.sent;
              const isEmail = n.channel === "email";
              return (
                <div key={n.id} className="flex items-start gap-3 py-3 border-b border-slate-100 last:border-0">
                  <div className={`mt-0.5 h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${isEmail ? "bg-blue-50" : "bg-green-50"}`}>
                    {isEmail
                      ? <Mail className="h-3.5 w-3.5 text-blue-600" />
                      : <MessageSquare className="h-3.5 w-3.5 text-green-600" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-0.5">
                      <span className="text-xs font-medium text-slate-700 uppercase">{n.channel}</span>
                      <Badge variant="outline" className={`gap-1 text-xs ${meta.color}`}>
                        {meta.icon}
                        {meta.label}
                      </Badge>
                      <span className="text-xs text-muted-foreground capitalize">
                        {n.templateType.replace("_", " ")}
                      </span>
                    </div>
                    {n.subject && (
                      <p className="text-xs font-medium text-slate-700 truncate">{n.subject}</p>
                    )}
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground mt-1">
                      {n.sentAt && <span>Sent {format(new Date(n.sentAt), "MMM d, h:mm a")}</span>}
                      {n.respondedAt && (
                        <span className={n.response === "confirmed" ? "text-green-700 font-medium" : "text-amber-700 font-medium"}>
                          {n.response === "confirmed" ? "✓ Confirmed" : "⚠ Issue flagged"}{" "}
                          {format(new Date(n.respondedAt), "MMM d, h:mm a")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Drivers() {
  const { data: drivers, isLoading } = useListDrivers();
  const { data: allNotifications } = useListNotifications();
  const [searchTerm, setSearchTerm] = useState("");
  const [historyDriverId, setHistoryDriverId] = useState<number | null>(null);
  const [historyDriverName, setHistoryDriverName] = useState("");

  const filteredDrivers = drivers?.filter(d =>
    d.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    d.equipmentType.toLowerCase().includes(searchTerm.toLowerCase()) ||
    d.homeBaseCity.toLowerCase().includes(searchTerm.toLowerCase())
  ) || [];

  const notifCountByDriver = new Map<number, { total: number; issues: number; confirmed: number }>();
  if (allNotifications) {
    for (const n of allNotifications) {
      const existing = notifCountByDriver.get(n.driverId) ?? { total: 0, issues: 0, confirmed: 0 };
      notifCountByDriver.set(n.driverId, {
        total: existing.total + 1,
        issues: existing.issues + (n.status === "issue" ? 1 : 0),
        confirmed: existing.confirmed + (n.response === "confirmed" ? 1 : 0),
      });
    }
  }

  const historyDriver = historyDriverId !== null ? drivers?.find(d => d.id === historyDriverId) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Drivers</h1>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          Add Driver
        </Button>
      </div>

      <div className="flex items-center gap-2 max-w-md">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search drivers..."
            className="pl-9"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Card key={i} className="animate-pulse">
              <CardHeader className="pb-2">
                <Skeleton className="h-5 w-32 mb-1" />
                <Skeleton className="h-4 w-24" />
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredDrivers.map(driver => {
            const notifStats = notifCountByDriver.get(driver.id);
            return (
              <Card key={driver.id} className="hover-elevate cursor-pointer h-full transition-all">
                <CardHeader className="pb-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <CardTitle className="text-lg">{driver.name}</CardTitle>
                      <div className="text-sm text-muted-foreground flex items-center mt-1">
                        <MapPin className="h-3 w-3 mr-1" />
                        {driver.homeBaseCity}, {driver.homeBaseState}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20 capitalize">
                        {driver.equipmentType.replace('_', ' ')}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center text-slate-600">
                      <Phone className="h-4 w-4 mr-2 text-slate-400" />
                      {driver.phone}
                    </div>
                    <div className="flex items-center text-slate-600">
                      <Mail className="h-4 w-4 mr-2 text-slate-400" />
                      {driver.email}
                    </div>
                    {driver.currentLocation && (
                      <div className="flex items-center text-slate-600">
                        <Truck className="h-4 w-4 mr-2 text-slate-400" />
                        Current: <span className="font-medium ml-1 text-slate-900">{driver.currentLocation}</span>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    {notifStats ? (
                      <div className="flex items-center gap-2">
                        {notifStats.issues > 0 ? (
                          <Badge variant="outline" className="gap-1 text-xs bg-amber-100 text-amber-700 border-amber-200">
                            <AlertCircle className="h-3 w-3" /> {notifStats.issues} issue{notifStats.issues > 1 ? "s" : ""}
                          </Badge>
                        ) : notifStats.confirmed > 0 ? (
                          <Badge variant="outline" className="gap-1 text-xs bg-green-100 text-green-700 border-green-200">
                            <CheckCircle2 className="h-3 w-3" /> {notifStats.confirmed} confirmed
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="gap-1 text-xs bg-blue-100 text-blue-700 border-blue-200">
                            <Bell className="h-3 w-3" /> {notifStats.total} sent
                          </Badge>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">No notifications</span>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs gap-1 text-muted-foreground hover:text-slate-900"
                      onClick={() => {
                        setHistoryDriverId(driver.id);
                        setHistoryDriverName(driver.name);
                      }}
                    >
                      <Bell className="h-3.5 w-3.5" />
                      History
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          {filteredDrivers.length === 0 && (
            <div className="col-span-full py-12 text-center text-muted-foreground bg-slate-50 rounded-xl border border-dashed">
              No drivers found matching your search.
            </div>
          )}
        </div>
      )}

      {historyDriver && (
        <DriverNotificationHistory
          driverId={historyDriver.id}
          driverName={historyDriverName}
          open={historyDriverId !== null}
          onClose={() => setHistoryDriverId(null)}
        />
      )}
    </div>
  );
}
