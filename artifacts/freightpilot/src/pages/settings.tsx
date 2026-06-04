import { useState } from "react";
import { useAuth } from "@/contexts/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { User, Building, Bell, Shield, Smartphone, CheckCircle } from "lucide-react";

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

      {/* Profile */}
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

      {/* Company */}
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

      {/* Notifications */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Bell className="h-4 w-4 text-amber-500" /> Notifications
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {[
            { label: "Document expiring soon", desc: "Get alerts 30 days before expiration" },
            { label: "Load booked", desc: "Notify when a load is confirmed" },
            { label: "Revenue milestones", desc: "Weekly revenue summary notifications" },
            { label: "Compliance alerts", desc: "Urgent compliance issues" },
          ].map(item => (
            <div key={item.label} className="flex items-center justify-between py-2 border-b last:border-0">
              <div>
                <p className="text-sm font-medium text-slate-900">{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.desc}</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" defaultChecked className="sr-only peer" />
                <div className="w-10 h-6 bg-slate-200 rounded-full peer peer-checked:bg-primary after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-4" />
              </label>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* PWA */}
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

      {/* Security */}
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
