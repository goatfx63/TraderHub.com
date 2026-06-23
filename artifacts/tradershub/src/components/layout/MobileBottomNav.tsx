import { Link, useLocation } from "wouter";
import { LayoutDashboard, CandlestickChart, LineChart, Wallet, BrainCircuit } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

const TABS = [
  { path: "/dashboard", label: "Home",    icon: LayoutDashboard },
  { path: "/trade",     label: "Trade",   icon: CandlestickChart },
  { path: "/markets",   label: "Markets", icon: LineChart },
  { path: "/signals",   label: "Signals", icon: BrainCircuit },
  { path: "/wallet",    label: "Wallet",  icon: Wallet },
];

export function MobileBottomNav() {
  const [location] = useLocation();

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-border/60 bg-background/95 backdrop-blur-xl">
      <div className="flex items-stretch h-16 px-1">
        {TABS.map(({ path, label, icon: Icon }) => {
          const active = location === path;
          return (
            <Link key={path} href={path} className="flex-1 flex flex-col items-center justify-center gap-0.5 relative">
              <div className="relative flex flex-col items-center gap-0.5 py-1 px-2 rounded-xl transition-all">
                {active && (
                  <motion.div
                    layoutId="mob-nav-bg"
                    className="absolute inset-0 bg-primary/12 rounded-xl"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                <Icon className={cn("w-5 h-5 z-10 transition-colors", active ? "text-primary" : "text-muted-foreground")}
                  style={{ filter: active ? "drop-shadow(0 0 6px rgba(var(--primary),0.7))" : undefined }} />
                <span className={cn("text-[10px] font-semibold z-10 transition-colors", active ? "text-primary" : "text-muted-foreground/60")}>
                  {label}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
      {/* iOS safe area */}
      <div className="h-safe-area-inset-bottom bg-background/95" />
    </nav>
  );
}
