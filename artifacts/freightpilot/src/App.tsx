import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { AuthProvider, useAuth } from "@/contexts/auth-context";
import { Layout } from "@/components/layout";

import Login from "@/pages/login";
import Register from "@/pages/register";
import Dashboard from "@/pages/dashboard";
import Drivers from "@/pages/drivers";
import Loads from "@/pages/loads";
import Scoring from "@/pages/scoring";
import RoutesPage from "@/pages/routes-page";
import Reloads from "@/pages/reloads";
import Packets from "@/pages/packets";
import Compliance from "@/pages/compliance";
import AiAssistant from "@/pages/ai-assistant";
import Revenue from "@/pages/revenue";
import Settings from "@/pages/settings";
import Recommendations from "@/pages/recommendations";
import ExecutiveDashboard from "@/pages/executive-dashboard";
import ProfitPlanner from "@/pages/profit-planner";
import LoadBoard from "@/pages/load-board";
import Outreach from "@/pages/outreach";
import LoadDetail from "@/pages/load-detail";
import Automation from "@/pages/automation";
import ConfirmPage from "@/pages/confirm";
import CommandCenter from "@/pages/command-center";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function ProtectedRoute({ component: Component, ...rest }: any) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-sm text-muted-foreground">Loading FreightPilot...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Redirect to="/login" />;
  }

  return (
    <Layout>
      <Component {...rest} />
    </Layout>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/confirm/:token" component={ConfirmPage} />

      <Route path="/" component={() => <ProtectedRoute component={Dashboard} />} />
      <Route path="/drivers" component={() => <ProtectedRoute component={Drivers} />} />
      <Route path="/loads" component={() => <ProtectedRoute component={Loads} />} />
      <Route path="/loads/:id" component={() => <ProtectedRoute component={LoadDetail} />} />
      <Route path="/scoring" component={() => <ProtectedRoute component={Scoring} />} />
      <Route path="/routes" component={() => <ProtectedRoute component={RoutesPage} />} />
      <Route path="/reloads" component={() => <ProtectedRoute component={Reloads} />} />
      <Route path="/packets" component={() => <ProtectedRoute component={Packets} />} />
      <Route path="/compliance" component={() => <ProtectedRoute component={Compliance} />} />
      <Route path="/ai" component={() => <ProtectedRoute component={AiAssistant} />} />
      <Route path="/revenue" component={() => <ProtectedRoute component={Revenue} />} />
      <Route path="/settings" component={() => <ProtectedRoute component={Settings} />} />
      <Route path="/recommendations" component={() => <ProtectedRoute component={Recommendations} />} />
      <Route path="/executive" component={() => <ProtectedRoute component={ExecutiveDashboard} />} />
      <Route path="/planner" component={() => <ProtectedRoute component={ProfitPlanner} />} />
      <Route path="/load-board" component={() => <ProtectedRoute component={LoadBoard} />} />
      <Route path="/outreach" component={() => <ProtectedRoute component={Outreach} />} />
      <Route path="/automation" component={() => <ProtectedRoute component={Automation} />} />
      <Route path="/command-center" component={() => <ProtectedRoute component={CommandCenter} />} />

      <Route component={() => {
        const { user } = useAuth();
        return user ? <Layout><NotFound /></Layout> : <NotFound />;
      }} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
