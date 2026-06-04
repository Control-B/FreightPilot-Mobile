import { useState } from "react";
import { useListPackets, useListDrivers } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FileText, Plus, Building, Phone, Mail, X } from "lucide-react";

export default function Packets() {
  const { data: packets, isLoading, refetch } = useListPackets();
  const { data: drivers } = useListDrivers();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    companyName: "", mcNumber: "", dotNumber: "", contactName: "",
    contactPhone: "", contactEmail: "", insuranceCarrier: "",
    insurancePolicyNumber: "", paymentTerms: "quick_pay", notes: "",
    driverId: "",
  });
  const [saving, setSaving] = useState(false);

  const savePacket = async () => {
    setSaving(true);
    try {
      const token = localStorage.getItem("freightpilot_token");
      await fetch("/api/packets", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          ...form,
          driverId: form.driverId ? Number(form.driverId) : undefined,
        }),
      });
      setShowForm(false);
      setForm({ companyName: "", mcNumber: "", dotNumber: "", contactName: "", contactPhone: "", contactEmail: "", insuranceCarrier: "", insurancePolicyNumber: "", paymentTerms: "quick_pay", notes: "", driverId: "" });
      refetch();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Broker Packets</h1>
          <p className="text-sm text-muted-foreground">Carrier packets for broker onboarding</p>
        </div>
        <Button onClick={() => setShowForm(v => !v)}>
          {showForm ? <><X className="h-4 w-4 mr-2" />Cancel</> : <><Plus className="h-4 w-4 mr-2" />New Packet</>}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Create Broker Packet</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>Company Name *</Label>
                <Input className="mt-1" value={form.companyName} onChange={e => setForm(p => ({ ...p, companyName: e.target.value }))} placeholder="ABC Trucking LLC" />
              </div>
              <div>
                <Label>MC Number</Label>
                <Input className="mt-1" value={form.mcNumber} onChange={e => setForm(p => ({ ...p, mcNumber: e.target.value }))} placeholder="MC-123456" />
              </div>
              <div>
                <Label>DOT Number</Label>
                <Input className="mt-1" value={form.dotNumber} onChange={e => setForm(p => ({ ...p, dotNumber: e.target.value }))} placeholder="DOT-1234567" />
              </div>
              <div>
                <Label>Contact Name</Label>
                <Input className="mt-1" value={form.contactName} onChange={e => setForm(p => ({ ...p, contactName: e.target.value }))} />
              </div>
              <div>
                <Label>Contact Phone</Label>
                <Input className="mt-1" type="tel" value={form.contactPhone} onChange={e => setForm(p => ({ ...p, contactPhone: e.target.value }))} />
              </div>
              <div>
                <Label>Contact Email</Label>
                <Input className="mt-1" type="email" value={form.contactEmail} onChange={e => setForm(p => ({ ...p, contactEmail: e.target.value }))} />
              </div>
              <div>
                <Label>Insurance Carrier</Label>
                <Input className="mt-1" value={form.insuranceCarrier} onChange={e => setForm(p => ({ ...p, insuranceCarrier: e.target.value }))} />
              </div>
              <div>
                <Label>Insurance Policy #</Label>
                <Input className="mt-1" value={form.insurancePolicyNumber} onChange={e => setForm(p => ({ ...p, insurancePolicyNumber: e.target.value }))} />
              </div>
              <div>
                <Label>Payment Terms</Label>
                <Select value={form.paymentTerms} onValueChange={v => setForm(p => ({ ...p, paymentTerms: v }))}>
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="quick_pay">Quick Pay</SelectItem>
                    <SelectItem value="net_30">Net 30</SelectItem>
                    <SelectItem value="net_15">Net 15</SelectItem>
                    <SelectItem value="factoring">Factoring</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {drivers && (
                <div>
                  <Label>Driver (optional)</Label>
                  <Select value={form.driverId} onValueChange={v => setForm(p => ({ ...p, driverId: v }))}>
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Select driver" />
                    </SelectTrigger>
                    <SelectContent>
                      {drivers.map(d => <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea className="mt-1" value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} rows={2} />
            </div>
            <Button onClick={savePacket} disabled={saving || !form.companyName}>
              {saving ? "Saving..." : "Save Packet"}
            </Button>
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="space-y-4">
          {[1,2].map(i => <Card key={i}><CardContent className="h-24 animate-pulse bg-slate-50" /></Card>)}
        </div>
      ) : !packets || packets.length === 0 ? (
        <div className="py-16 text-center text-muted-foreground border-2 border-dashed rounded-xl">
          <FileText className="h-12 w-12 mx-auto mb-3 text-slate-300" />
          <p className="font-medium">No broker packets yet</p>
          <p className="text-sm mt-1">Create your first carrier packet to streamline broker onboarding</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {packets.map(packet => (
            <Card key={packet.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-bold text-slate-900">{(packet as any).companyName || "Unnamed Company"}</h3>
                    <div className="flex gap-2 mt-1">
                      {(packet as any).mcNumber && <Badge variant="outline" className="text-xs">{(packet as any).mcNumber}</Badge>}
                      {(packet as any).dotNumber && <Badge variant="outline" className="text-xs">{(packet as any).dotNumber}</Badge>}
                    </div>
                  </div>
                  {(packet as any).paymentTerms && (
                    <Badge className="capitalize bg-blue-50 text-blue-700 border-blue-100">
                      {(packet as any).paymentTerms?.replace("_", " ")}
                    </Badge>
                  )}
                </div>
                <div className="space-y-1.5 text-sm text-slate-600">
                  {(packet as any).contactName && (
                    <div className="flex items-center gap-2">
                      <Building className="h-3.5 w-3.5 text-slate-400" />
                      {(packet as any).contactName}
                    </div>
                  )}
                  {(packet as any).contactPhone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {(packet as any).contactPhone}
                    </div>
                  )}
                  {(packet as any).contactEmail && (
                    <div className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-slate-400" />
                      {(packet as any).contactEmail}
                    </div>
                  )}
                  {(packet as any).insuranceCarrier && (
                    <div className="text-xs text-slate-400 mt-2">
                      Insurance: {(packet as any).insuranceCarrier} · {(packet as any).insurancePolicyNumber}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
