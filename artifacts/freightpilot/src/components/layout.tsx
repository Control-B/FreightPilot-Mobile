import { Link, useLocation } from "wouter";
import { LayoutDashboard, Users, Package, Map, RefreshCw, FileText, ShieldCheck, Bot, DollarSign, Settings, LogOut, Menu, Sparkles, BarChart3, CalendarDays, Radio, Send, Zap, Terminal } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { Button } from "@/components/ui/button";
import { useLogout } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useState, useEffect } from "react";

const NAV_ITEMS = [
  { href: "/command-center", label: "Command Center", icon: Terminal },
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/loads", label: "Loads", icon: Package },
  { href: "/drivers", label: "Drivers", icon: Users },
  { href: "/scoring", label: "Scoring", icon: FileText },
  { href: "/routes", label: "Routes", icon: Map },
  { href: "/reloads", label: "Reloads", icon: RefreshCw },
  { href: "/packets", label: "Packets", icon: FileText },
  { href: "/compliance", label: "Compliance", icon: ShieldCheck },
  { href: "/ai", label: "AI Assistant", icon: Bot },
  { href: "/revenue", label: "Revenue", icon: DollarSign },
  { href: "/recommendations", label: "AI Insights", icon: Sparkles },
  { href: "/executive", label: "Executive", icon: BarChart3 },
  { href: "/planner", label: "Profit Planner", icon: CalendarDays },
  { href: "/load-board", label: "Load Board", icon: Radio },
  { href: "/outreach", label: "Outreach", icon: Send },
  { href: "/automation", label: "Automation", icon: Zap },
  { href: "/settings", label: "Settings", icon: Settings },
];

const MOBILE_NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/loads", label: "Loads", icon: Package },
  { href: "/drivers", label: "Drivers", icon: Users },
  { href: "/ai", label: "AI", icon: Bot },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const { logout, user } = useAuth();
  const logoutMutation = useLogout();
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleLogout = () => {
    logoutMutation.mutate(undefined, {
      onSettled: () => {
        logout();
        setLocation("/login");
      }
    });
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-sidebar text-sidebar-foreground w-64 border-r border-sidebar-border">
      <div className="p-4 border-b border-sidebar-border flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
          <Package className="h-6 w-6 text-primary" />
          FreightPilot
        </h1>
      </div>
      
      <div className="flex-1 overflow-y-auto py-4">
        <nav className="space-y-1 px-2">
          {NAV_ITEMS.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href}>
                <div className={`flex items-center gap-3 px-3 py-2 rounded-md transition-colors cursor-pointer ${isActive ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : "text-slate-400 hover:bg-sidebar-accent/50 hover:text-white"}`}>
                  <item.icon className={`h-5 w-5 ${isActive ? "text-primary" : ""}`} />
                  {item.label}
                </div>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-sidebar-border">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold">
            {user?.name?.charAt(0) || "U"}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white truncate">{user?.name}</p>
            <p className="text-xs text-slate-400 truncate capitalize">{user?.role}</p>
          </div>
        </div>
        <Button variant="ghost" className="w-full justify-start text-slate-400 hover:text-white hover:bg-sidebar-accent" onClick={handleLogout}>
          <LogOut className="h-4 w-4 mr-2" />
          Logout
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Desktop Sidebar */}
      <div className="hidden md:flex">
        <SidebarContent />
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Header */}
        <div className="md:hidden flex items-center justify-between p-4 border-b bg-card">
          <div className="flex items-center gap-2">
            <Package className="h-6 w-6 text-primary" />
            <span className="font-bold text-lg">FreightPilot</span>
          </div>
          <div className="flex items-center gap-2">
            {!isOnline && (
              <span className="flex h-2 w-2 rounded-full bg-destructive" title="Offline"></span>
            )}
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 bg-sidebar border-sidebar-border text-sidebar-foreground w-64">
                <SidebarContent />
              </SheetContent>
            </Sheet>
          </div>
        </div>

        {/* Desktop Header Top Bar (for status etc) */}
        <div className="hidden md:flex h-12 border-b items-center justify-end px-4 bg-card">
           <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Status:</span>
              <div className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-destructive'}`}></span>
                <span className="font-medium">{isOnline ? 'Online' : 'Offline'}</span>
              </div>
           </div>
        </div>

        <main className="flex-1 overflow-y-auto p-4 md:p-6 pb-20 md:pb-6">
          {children}
        </main>

        {/* Mobile Bottom Nav */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 border-t bg-card flex items-center justify-around p-2 pb-safe z-50">
          {MOBILE_NAV_ITEMS.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && location.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href}>
                <div className={`flex flex-col items-center justify-center p-2 rounded-lg min-w-[64px] ${isActive ? "text-primary" : "text-muted-foreground"}`}>
                  <item.icon className="h-5 w-5 mb-1" />
                  <span className="text-[10px] font-medium">{item.label}</span>
                </div>
              </Link>
            );
          })}
          <Sheet>
            <SheetTrigger asChild>
              <div className="flex flex-col items-center justify-center p-2 rounded-lg min-w-[64px] text-muted-foreground cursor-pointer">
                <Menu className="h-5 w-5 mb-1" />
                <span className="text-[10px] font-medium">More</span>
              </div>
            </SheetTrigger>
            <SheetContent side="bottom" className="h-[80vh] bg-sidebar text-sidebar-foreground border-sidebar-border">
               <nav className="grid grid-cols-2 gap-4 mt-6">
                 {NAV_ITEMS.filter(item => !MOBILE_NAV_ITEMS.find(m => m.href === item.href)).map((item) => (
                   <Link key={item.href} href={item.href}>
                     <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-sidebar-accent/50 text-slate-300 hover:text-white hover:bg-sidebar-accent cursor-pointer">
                        <item.icon className="h-6 w-6 mb-2 text-primary" />
                        <span className="text-sm font-medium">{item.label}</span>
                     </div>
                   </Link>
                 ))}
               </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </div>
  );
}
