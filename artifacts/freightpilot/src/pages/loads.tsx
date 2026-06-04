import { useState } from "react";
import { Link } from "wouter";
import { useListLoads, useNegotiateLoad, useUpdateLoadStatus } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Search, Calendar, DollarSign, HandshakeIcon, Copy, Phone, Mail, MessageSquare, CheckCircle2, XCircle, ArrowRightLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";

const NEGOTIABLE_STATUSES = ["found", "offered", "negotiating"];

function NegotiateModal({ loadId, open, onClose }: { loadId: number; open: boolean; onClose: () => void }) {
  const negotiateMutation = useNegotiateLoad();
  const statusMutation = useUpdateLoadStatus();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [fetched, setFetched] = useState(false);
  const [actionDone, setActionDone] = useState<string | null>(null);

  if (open && !fetched && !negotiateMutation.isPending && !negotiateMutation.data) {
    setFetched(true);
    negotiateMutation.mutate({ id: loadId });
  }

  const data = negotiateMutation.data;

  function copyText(text: string, label: string) {
    navigator.clipboard.writeText(text).then(() => {
      toast({ title: `${label} copied`, description: "Paste it wherever you need." });
    });
  }

  function handleAction(status: "booked" | "negotiating" | "rejected", label: string) {
    statusMutation.mutate(
      { id: loadId, data: { status } },
      {
        onSuccess: () => {
          setActionDone(status);
          queryClient.invalidateQueries({ queryKey: ["listLoads"] });
          toast({ title: `Load ${label}`, description: `Status updated to ${status}.` });
          setTimeout(() => onClose(), 1200);
        },
        onError: () => {
          toast({ title: "Error", description: "Could not update load status.", variant: "destructive" });
        },
      }
    );
  }

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HandshakeIcon className="h-5 w-5 text-primary" />
            AI Negotiation Assistant
          </DialogTitle>
        </DialogHeader>

        {negotiateMutation.isPending && (
          <div className="space-y-3 py-4">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-32 w-full mt-4" />
          </div>
        )}

        {data && (
          <div className="space-y-5">
            {/* Rate summary */}
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                <p className="text-xs font-medium text-muted-foreground mb-1">Current Offer</p>
                <p className="text-lg font-bold text-slate-900">${data.currentOffer.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">${(data.currentRpm ?? 0).toFixed(2)}/mi</p>
              </div>
              <div className="bg-blue-50 rounded-xl p-3 border border-blue-200">
                <p className="text-xs font-medium text-muted-foreground mb-1">Counter Offer</p>
                <p className="text-lg font-bold text-blue-700">${data.suggestedCounterOffer.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">${(data.suggestedCounterRpm ?? 0).toFixed(2)}/mi</p>
              </div>
              <div className="bg-red-50 rounded-xl p-3 border border-red-200">
                <p className="text-xs font-medium text-muted-foreground mb-1">Walk Away</p>
                <p className="text-lg font-bold text-red-600">${data.walkAwayThreshold.toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">Floor</p>
              </div>
            </div>

            {/* Reasoning */}
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
              <p className="text-xs font-semibold text-amber-800 uppercase tracking-wide mb-1.5">AI Reasoning</p>
              <p className="text-sm text-amber-900 leading-relaxed">{data.reasoning}</p>
            </div>

            {/* Scripts */}
            <div>
              <p className="text-sm font-semibold text-slate-900 mb-3">Negotiation Scripts</p>
              <Tabs defaultValue="call">
                <TabsList className="w-full">
                  <TabsTrigger value="call" className="flex-1 gap-2">
                    <Phone className="h-3.5 w-3.5" /> Call Script
                  </TabsTrigger>
                  <TabsTrigger value="email" className="flex-1 gap-2">
                    <Mail className="h-3.5 w-3.5" /> Email Draft
                  </TabsTrigger>
                  <TabsTrigger value="sms" className="flex-1 gap-2">
                    <MessageSquare className="h-3.5 w-3.5" /> SMS
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="call">
                  <div className="relative mt-2">
                    <pre className="text-xs bg-slate-950 text-slate-100 rounded-lg p-4 whitespace-pre-wrap font-mono leading-relaxed max-h-56 overflow-y-auto">
                      {data.callScript}
                    </pre>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="absolute top-2 right-2 text-slate-400 hover:text-white"
                      onClick={() => copyText(data.callScript, "Call script")}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TabsContent>
                <TabsContent value="email">
                  <div className="relative mt-2">
                    <pre className="text-xs bg-slate-950 text-slate-100 rounded-lg p-4 whitespace-pre-wrap font-mono leading-relaxed max-h-56 overflow-y-auto">
                      {data.emailDraft}
                    </pre>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="absolute top-2 right-2 text-slate-400 hover:text-white"
                      onClick={() => copyText(data.emailDraft, "Email draft")}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TabsContent>
                <TabsContent value="sms">
                  <div className="relative mt-2">
                    <pre className="text-xs bg-slate-950 text-slate-100 rounded-lg p-4 whitespace-pre-wrap font-mono leading-relaxed max-h-56 overflow-y-auto">
                      {data.smsDraft}
                    </pre>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="absolute top-2 right-2 text-slate-400 hover:text-white"
                      onClick={() => copyText(data.smsDraft, "SMS draft")}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TabsContent>
              </Tabs>
            </div>

            {/* Action buttons */}
            <div className="border-t pt-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Take Action on This Load</p>
              {actionDone ? (
                <div className="flex items-center justify-center gap-2 py-3 text-sm font-medium text-green-700 bg-green-50 rounded-lg border border-green-200">
                  <CheckCircle2 className="h-4 w-4" />
                  Status updated — closing...
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  <Button
                    className="bg-green-600 hover:bg-green-700 text-white gap-2"
                    disabled={statusMutation.isPending}
                    onClick={() => handleAction("booked", "Accepted")}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Accept
                  </Button>
                  <Button
                    variant="outline"
                    className="border-blue-300 text-blue-700 hover:bg-blue-50 gap-2"
                    disabled={statusMutation.isPending}
                    onClick={() => handleAction("negotiating", "Countered")}
                  >
                    <ArrowRightLeft className="h-4 w-4" />
                    Counter
                  </Button>
                  <Button
                    variant="outline"
                    className="border-red-300 text-red-700 hover:bg-red-50 gap-2"
                    disabled={statusMutation.isPending}
                    onClick={() => handleAction("rejected", "Rejected")}
                  >
                    <XCircle className="h-4 w-4" />
                    Reject
                  </Button>
                </div>
              )}
              <Button variant="ghost" size="sm" className="w-full mt-2 text-muted-foreground" onClick={onClose}>
                Close without action
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Loads() {
  const { data: loads, isLoading } = useListLoads();
  const [searchTerm, setSearchTerm] = useState("");
  const [negotiateLoadId, setNegotiateLoadId] = useState<number | null>(null);

  const filteredLoads = loads?.filter(l =>
    l.originCity.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.destinationCity.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (l.brokerName && l.brokerName.toLowerCase().includes(searchTerm.toLowerCase()))
  ) || [];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'delivered': return 'bg-green-100 text-green-800 border-green-200';
      case 'dispatched': return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      case 'booked': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'negotiating': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'rejected': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Loads</h1>
        <Button>
          <Plus className="h-4 w-4 mr-2" />
          Add Load
        </Button>
      </div>

      <div className="flex items-center gap-2 max-w-md">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by city or broker..."
            className="pl-9"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3, 4].map(i => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6">
                <Skeleton className="h-6 w-full max-w-md mb-4" />
                <Skeleton className="h-4 w-full max-w-sm" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredLoads.map(load => (
            <Card key={load.id} className="hover-elevate transition-all">
              <CardContent className="p-4 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <Link href={`/loads/${load.id}`} className="flex-1 min-w-0">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <Badge variant="outline" className={`capitalize ${getStatusColor(load.status)}`}>
                        {load.status}
                      </Badge>
                      {load.score && (
                        <Badge variant="secondary" className={
                          load.score >= 85 ? 'bg-green-100 text-green-800' :
                          load.score >= 70 ? 'bg-blue-100 text-blue-800' :
                          load.score >= 50 ? 'bg-yellow-100 text-yellow-800' :
                          'bg-red-100 text-red-800'
                        }>
                          Score: {load.score}
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground capitalize">
                        {load.equipmentType.replace('_', ' ')}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-lg font-bold text-slate-900 mb-1">
                      <span>{load.originCity}, {load.originState}</span>
                      <span className="text-slate-400">→</span>
                      <span>{load.destinationCity}, {load.destinationState}</span>
                    </div>

                    <div className="flex flex-wrap gap-4 text-sm text-slate-500 mt-2">
                      <div className="flex items-center">
                        <Calendar className="h-4 w-4 mr-1.5 text-slate-400" />
                        {format(new Date(load.pickupDate), 'MMM d')}
                        {load.deliveryDate && ` - ${format(new Date(load.deliveryDate), 'MMM d')}`}
                      </div>
                      <div className="flex items-center">
                        <DollarSign className="h-4 w-4 mr-1 text-slate-400" />
                        <span className="font-semibold text-slate-700">${load.rate.toLocaleString()}</span>
                        {load.loadedMiles && (
                          <span className="ml-1 text-xs">(${(load.rate / load.loadedMiles).toFixed(2)}/mi)</span>
                        )}
                      </div>
                    </div>
                  </div>
                </Link>

                <div className="md:text-right flex flex-row md:flex-col items-center md:items-end justify-between border-t md:border-t-0 md:border-l pt-4 md:pt-0 md:pl-6 gap-3">
                  <div className="text-sm">
                    <p className="font-medium text-slate-900">{load.brokerName || 'Unknown Broker'}</p>
                    {load.driver && (
                      <p className="text-muted-foreground text-xs mt-0.5">Driver: {load.driver.name}</p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Link href={`/loads/${load.id}`}>
                      <Button variant="ghost" size="sm" className="hidden md:inline-flex">View Details</Button>
                    </Link>
                    {NEGOTIABLE_STATUSES.includes(load.status) && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs gap-1.5 border-primary/30 text-primary hover:bg-primary/5"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setNegotiateLoadId(load.id);
                        }}
                      >
                        <HandshakeIcon className="h-3.5 w-3.5" />
                        Negotiate
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
          {filteredLoads.length === 0 && (
            <div className="py-12 text-center text-muted-foreground bg-slate-50 rounded-xl border border-dashed">
              No loads found matching your search.
            </div>
          )}
        </div>
      )}

      {negotiateLoadId !== null && (
        <NegotiateModal
          loadId={negotiateLoadId}
          open={true}
          onClose={() => setNegotiateLoadId(null)}
        />
      )}
    </div>
  );
}
