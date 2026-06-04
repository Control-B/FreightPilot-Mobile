import { useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import {
  useGetNotificationSettings,
  useUpdateNotificationSettings,
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  User, Building, Bell, Shield, Smartphone, CheckCircle,
  MessageSquare, Mail, Zap, ChevronDown, ChevronRight, Loader2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

const DEFAULT_TEMPLATES: Record<string, string> = {
  booked_sms:
    "Hi {driverName}, you've been booked: {origin} → {dest} on {pickupDate}. Rate: ${rate} ({ratePerMile}). Broker: {brokerName}. Confirm: {confirmUrl}",
  booked_email_subject: "Load Booking Confirmation — {origin} → {dest}",
  booked_email_body:
    "Dear {driverName},\n\nYou have been booked on the following load:\n\n  Route:     {origin} → {dest}\n  Pickup:    {pickupDate}\n  Rate:      ${rate} ({ratePerMile})\n  Equipment: {equipmentType}\n  Broker:    {brokerName}\n\nPlease confirm your availability:\n{confirmUrl}\n\nFreightPilot Dispatch",
  in_transit_sms:
    "Check-in: Load {origin} → {dest}. On schedule? Confirm: {confirmUrl}",
  in_transit_email_subject: "Check-In Request — {origin} → {dest}",
  in_transit_email_body:
    "Hi {driverName},\n\nQuick check-in for load {origin} → {dest}.\n\nAre you on schedule? {confirmUrl}\n\nFreightPilot Dispatch",
  delivered_sms:
    "Great work, {driverName}! Load {origin} → {dest} marked delivered. Rate: ${rate}. Thanks!",
  delivered_email_subject: "Delivery Confirmed — {origin} → {dest}",
  delivered_email_body:
    "Hi {driverName},\n\nLoad {origin} → {dest} has been delivered. Rate: ${rate}.\n\nThank you!\n\nFreightPilot Dispatch",
};

const TEMPLATE_LABELS: Record<string, string> = {
  booked_sms: "Booking — SMS",
  booked_email_subject: "Booking — Email Subject",
  booked_email_body: "Booking — Email Body",
  in_transit_sms: "Dispatch — SMS",
  in_transit_email_subject: "Dispatch — Email Subject",
  in_transit_email_body: "Dispatch — Email Body",
  delivered_sms: "Delivery — SMS",
  delivered_email_subject: "Delivery — Email Subject",
  delivered_email_body: "Delivery — Email Body",
};

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="relative inline-flex items-center cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <div className="w-10 h-6 bg-slate-200 rounded-full peer peer-checked:bg-primary after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-4" />
    </label>
  );
}

function NotificationSettingsPanel() {
  const { data: settings, isLoading } = useGetNotificationSettings();
  const updateMutation = useUpdateNotificationSettings();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showTemplates, setShowTemplates] = useState(false);

  const channels: string[] = settings?.enabledChannels ?? ["sms", "email"];
  const events: string[] = settings?.enabledEvents ?? ["booked"];
  const templates: Record<string, string> = (settings?.templates as Record<string, string>) ?? {};

  function save(payload: { enabledChannels: string[]; enabledEvents: string[]; templates: Record<string, string> }) {
    updateMutation.mutate(
      { data: payload },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["getNotificationSettings"] });
          toast({ title: "Notification settings saved" });
        },
        onError: () =>
          toast({ title: "Error", description: "Could not save settings.", variant: "destructive" }),
      }
    );
  }

  function toggleChannel(ch: string) {
    const next = channels.includes(ch) ? channels.filter((c) => c !== ch) : [...channels, ch];
    save({ enabledChannels: next, enabledEvents: events, templates });
  }

  function toggleEvent(ev: string) {
    const next = events.includes(ev) ? events.filter((e) => e !== ev) : [...events, ev];
    save({ enabledChannels: channels, enabledEvents: next, templates });
  }

  function handleTemplateChange(key: string, value: string) {
    save({ enabledChannels: channels, enabledEvents: events, templates: { ...templates, [key]: value } });
  }

  function resetTemplate(key: string) {
    const updated = { ...templates };
    delete updated[key];
    save({ enabledChannels: channels, enabledEvents: events, templates: updated });
  }

  if (isLoading) {
    return <div className="py-4 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Delivery Channels</p>
        <div className="space-y-3">
          {[
            { key: "sms", label: "SMS", desc: "Text message to driver's phone", icon: <MessageSquare className="h-4 w-4 text-green-600" /> },
            { key: "email", label: "Email", desc: "Email notification to driver", icon: <Mail className="h-4 w-4 text-blue-600" /> },
          ].map(({ key, label, desc, icon }) => (
            <div key={key} className="flex items-center justify-between py-2 border-b last:border-0">
              <div className="flex items-center gap-3">
                {icon}
                <div>
                  <p className="text-sm font-medium text-slate-900">{label}</p>
                  <p className="text-xs text-muted-foreground">{desc}</p>
                </div>
              </div>
              <Toggle checked={channels.includes(key)} onChange={() => toggleChannel(key)} />
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3">Notification Triggers</p>
        <div className="space-y-3">
          {[
            { key: "booked", label: "Load Booked", desc: "Notify when a load is booked (manual or auto)", icon: <Zap className="h-4 w-4 text-amber-500" /> },
            { key: "in_transit", label: "Dispatched", desc: "Check-in when load status moves to dispatched", icon: <Zap className="h-4 w-4 text-indigo-500" /> },
            { key: "delivered", label: "Delivered", desc: "Notify when load is marked delivered", icon: <Zap className="h-4 w-4 text-green-500" /> },
          ].map(({ key, label, desc, icon }) => (
            <div key={key} className="flex items-center justify-between py-2 border-b last:border-0">
              <div className="flex items-center gap-3">
                {icon}
                <div>
                  <p className="text-sm font-medium text-slate-900">{label}</p>
                  <p className="text-xs text-muted-foreground">{desc}</p>
                </div>
              </div>
              <Toggle checked={events.includes(key)} onChange={() => toggleEvent(key)} />
            </div>
          ))}
        </div>
      </div>

      <div>
        <button
          className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wide mb-3 hover:text-slate-700 transition-colors"
          onClick={() => setShowTemplates((v) => !v)}
        >
          {showTemplates ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          Message Templates
        </button>
        {showTemplates && (
          <div className="space-y-4">
            <div className="text-xs text-muted-foreground bg-slate-50 rounded-lg p-3 border border-slate-200">
              Variables:{" "}
              <code className="bg-slate-100 px-1 rounded">
                {"{driverName}"} {"{origin}"} {"{dest}"} {"{pickupDate}"} {"{rate}"} {"{ratePerMile}"} {"{brokerName}"} {"{equipmentType}"} {"{weight}"} {"{confirmUrl}"}
              </code>
            </div>
            {Object.keys(TEMPLATE_LABELS).map((key) => {
              const isMultiline = key.endsWith("_body");
              const currentValue = templates[key] ?? DEFAULT_TEMPLATES[key] ?? "";
              const isCustom = key in templates;
              return (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-medium text-slate-700">{TEMPLATE_LABELS[key]}</Label>
                    {isCustom && (
                      <Button variant="ghost" size="sm" className="h-5 px-2 text-xs text-muted-foreground" onClick={() => resetTemplate(key)}>
                        Reset
                      </Button>
                    )}
                  </div>
                  {isMultiline ? (
                    <Textarea
                      className="text-xs font-mono min-h-[90px] resize-y"
                      value={currentValue}
                      onChange={(e) => handleTemplateChange(key, e.target.value)}
                    />
                  ) : (
                    <Input className="text-xs font-mono" value={currentValue} onChange={(e) => handleTemplateChange(key, e.target.value)} />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {updateMutation.isPending && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
        </div>
      )}
    </div>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Settings</h1>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <User className="h-4 w-4 text-primary" /> Profile
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4 pb-4 border-b">
            <div className="h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xl">
              {user?.name?.charAt(0) || "?"}
            </div>
            <div>
              <p className="font-semibold text-slate-900">{user?.name}</p>
              <p className="text-sm text-muted-foreground">{user?.email}</p>
              <Badge variant="outline" className="mt-1 capitalize">{user?.role}</Badge>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Full Name</Label>
              <Input className="mt-1" defaultValue={user?.name || ""} />
            </div>
            <div>
              <Label>Email</Label>
              <Input className="mt-1" type="email" defaultValue={user?.email || ""} />
            </div>
          </div>
          <Button onClick={handleSave} className="mt-2">
            {saved ? <><CheckCircle className="h-4 w-4 mr-2" />Saved!</> : "Save Changes"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Building className="h-4 w-4 text-blue-500" /> Company Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label>Company Name</Label>
              <Input className="mt-1" placeholder="Your Trucking Company LLC" />
            </div>
            <div>
              <Label>Dispatch Fee %</Label>
              <Input className="mt-1" type="number" defaultValue="10" min="0" max="20" />
            </div>
            <div>
              <Label>MC Number</Label>
              <Input className="mt-1" placeholder="MC-123456" />
            </div>
            <div>
              <Label>DOT Number</Label>
              <Input className="mt-1" placeholder="DOT-1234567" />
            </div>
          </div>
          <Button variant="outline" onClick={handleSave}>Save Company Settings</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Bell className="h-4 w-4 text-amber-500" /> Driver Notifications
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground mb-5">
            Automatically notify drivers via SMS and/or email when loads are booked, dispatched, or delivered. Drivers receive a unique link to confirm from their phone — no login required.
          </p>
          <NotificationSettingsPanel />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-green-500" /> Mobile App (PWA)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-slate-600 mb-3">
            FreightPilot works as a Progressive Web App. Install it on your phone for a native app experience with offline access.
          </p>
          <div className="space-y-2 text-sm text-slate-600">
            <div className="flex items-start gap-2">
              <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
              <span><strong>iOS:</strong> Tap Share → "Add to Home Screen"</span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
              <span><strong>Android:</strong> Tap Menu → "Add to Home screen" or the install prompt</span>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle className="h-4 w-4 text-green-500 mt-0.5 flex-shrink-0" />
              <span><strong>Desktop:</strong> Click the install icon in your browser's address bar</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Shield className="h-4 w-4 text-slate-500" /> Security
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Current Password</Label>
            <Input className="mt-1" type="password" placeholder="••••••••" />
          </div>
          <div>
            <Label>New Password</Label>
            <Input className="mt-1" type="password" placeholder="••••••••" />
          </div>
          <div>
            <Label>Confirm New Password</Label>
            <Input className="mt-1" type="password" placeholder="••••••••" />
          </div>
          <Button variant="outline">Change Password</Button>
        </CardContent>
      </Card>
    </div>
  );
}
