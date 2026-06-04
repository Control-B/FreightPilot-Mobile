import { useListComplianceItems, useGetComplianceSummary } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, AlertTriangle, XCircle, Clock, CheckCircle } from "lucide-react";
import { format, parseISO } from "date-fns";

function statusBadge(status: string) {
  switch (status) {
    case "complete": return <Badge className="bg-green-100 text-green-800 border-green-200"><CheckCircle className="h-3 w-3 mr-1" />Complete</Badge>;
    case "expiring_soon": return <Badge className="bg-yellow-100 text-yellow-800 border-yellow-200"><Clock className="h-3 w-3 mr-1" />Expiring Soon</Badge>;
    case "expired": return <Badge className="bg-red-100 text-red-800 border-red-200"><XCircle className="h-3 w-3 mr-1" />Expired</Badge>;
    case "missing": return <Badge className="bg-slate-100 text-slate-800 border-slate-200"><AlertTriangle className="h-3 w-3 mr-1" />Missing</Badge>;
    default: return <Badge variant="outline">{status}</Badge>;
  }
}

export default function Compliance() {
  const { data: items, isLoading } = useListComplianceItems();
  const { data: summary } = useGetComplianceSummary();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Compliance Tracker</h1>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-green-700">{summary?.complete || 0}</div>
            <div className="text-xs font-medium text-slate-500 uppercase mt-1">Complete</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-yellow-600">{summary?.expiringSoon || 0}</div>
            <div className="text-xs font-medium text-slate-500 uppercase mt-1">Expiring Soon</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-red-600">{summary?.expired || 0}</div>
            <div className="text-xs font-medium text-slate-500 uppercase mt-1">Expired</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 text-center">
            <div className="text-2xl font-bold text-slate-500">{summary?.missing || 0}</div>
            <div className="text-xs font-medium text-slate-500 uppercase mt-1">Missing</div>
          </CardContent>
        </Card>
      </div>

      {/* Urgent items */}
      {summary?.urgentItems && summary.urgentItems.length > 0 && (
        <Card className="border-red-200 bg-red-50">
          <CardHeader className="pb-2">
            <CardTitle className="text-red-800 text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              Urgent — Requires Immediate Attention
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {summary.urgentItems.map((item: any) => (
                <li key={item.id} className="flex items-center justify-between text-sm">
                  <span className="font-medium text-red-900">{((item as any).itemType || (item as any).documentType || "Document").replace(/_/g, " ")} — Driver #{item.driverId}</span>
                  {item.expirationDate && (
                    <span className="text-red-600 text-xs">
                      {item.status === "expired" ? "Expired" : "Expires"} {format(parseISO(item.expirationDate), "MMM d, yyyy")}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* All items */}
      <Card>
        <CardHeader>
          <CardTitle>All Compliance Items</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {[1,2,3].map(i => <div key={i} className="h-14 bg-slate-100 rounded-lg animate-pulse" />)}
            </div>
          ) : !items || items.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
              <ShieldCheck className="h-10 w-10 mx-auto mb-3 text-slate-300" />
              <p>No compliance items tracked yet.</p>
              <p className="text-sm mt-1">Compliance items are created automatically when drivers are added.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map(item => (
                <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-lg border bg-white hover:bg-slate-50 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5">{statusBadge(item.status)}</div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 capitalize">
                        {((item as any).itemType || (item as any).documentType || "Document").replace(/_/g, " ")}
                      </p>
                      <p className="text-xs text-muted-foreground">Driver #{item.driverId}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    {(item as any).expirationDate && (
                      <p className="text-xs text-slate-500">
                        Expires: {format(parseISO((item as any).expirationDate), "MMM d, yyyy")}
                      </p>
                    )}
                    {(item as any).notes && (
                      <p className="text-xs text-muted-foreground mt-0.5">{(item as any).notes}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
