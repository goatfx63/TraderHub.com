import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { AppLayout } from "@/components/layout/AppLayout";
import { ThemeController } from "@/components/ThemeController";
import { TradingAI } from "@/components/TradingAI";
import { useAppStore } from "@/store";

// Pages
import Landing from "@/pages/landing";
import Login from "@/pages/login";
import Register from "@/pages/register";
import VerifyOtp from "@/pages/verify-otp";
import Dashboard from "@/pages/dashboard";
import Trade from "@/pages/trade";
import Markets from "@/pages/markets";
import Signals from "@/pages/signals";
import Wallet from "@/pages/wallet";
import Deposit from "@/pages/deposit";
import Withdraw from "@/pages/withdraw";
import Leaderboard from "@/pages/leaderboard";
import Settings from "@/pages/settings";
import Support from "@/pages/support";
import Admin from "@/pages/admin";

const queryClient = new QueryClient();

function ProtectedRoute({ component: Component }: { component: React.ComponentType }) {
  const { token } = useAppStore();
  if (!token) return <Redirect to="/login" />;
  return <Component />;
}

function AdminRoute({ component: Component }: { component: React.ComponentType }) {
  const { token, user } = useAppStore();
  if (!token) return <Redirect to="/login" />;
  if (!user?.isAdmin) return <Redirect to="/dashboard" />;
  return <Component />;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/verify-otp" component={VerifyOtp} />
      <Route path="/:rest*">
        <AppLayout>
          <Switch>
            <Route path="/dashboard"><ProtectedRoute component={Dashboard} /></Route>
            <Route path="/trade"><ProtectedRoute component={Trade} /></Route>
            <Route path="/markets"><ProtectedRoute component={Markets} /></Route>
            <Route path="/signals"><ProtectedRoute component={Signals} /></Route>
            <Route path="/wallet"><ProtectedRoute component={Wallet} /></Route>
            <Route path="/deposit"><ProtectedRoute component={Deposit} /></Route>
            <Route path="/withdraw"><ProtectedRoute component={Withdraw} /></Route>
            <Route path="/leaderboard"><ProtectedRoute component={Leaderboard} /></Route>
            <Route path="/settings"><ProtectedRoute component={Settings} /></Route>
            <Route path="/support"><ProtectedRoute component={Support} /></Route>
            <Route path="/admin"><AdminRoute component={Admin} /></Route>
            <Route component={NotFound} />
          </Switch>
        </AppLayout>
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ThemeController />
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
          <TradingAI />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
