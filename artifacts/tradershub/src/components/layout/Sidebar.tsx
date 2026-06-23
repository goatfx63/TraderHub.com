import { useAppStore } from "@/store";
import { motion, AnimatePresence } from "framer-motion";
import { Link, useLocation } from "wouter";
import {
  LayoutDashboard, LineChart, CandlestickChart, BrainCircuit,
  Wallet, ArrowDownToLine, ArrowUpFromLine, Trophy, Settings,
  LifeBuoy, Activity, Shield, LogOut, ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useGetWallet } from "@workspace/api-client-react";

// ─── Nav structure ─────────────────────────────────────────────────────────────
const SECTIONS = [
  {
    label: "Trading",
    items: [
      { path: "/dashboard", label: "Dashboard",  icon: LayoutDashboard },
      { path: "/trade",     label: "Trade",       icon: CandlestickChart, hot: true },
      { path: "/markets",   label: "Markets",     icon: LineChart },
      { path: "/signals",   label: "AI Signals",  icon: BrainCircuit, badge: "AI" },
    ],
  },
  {
    label: "Account",
    items: [
      { path: "/wallet",    label: "Wallet",       icon: Wallet },
      { path: "/deposit",   label: "Deposit",      icon: ArrowDownToLine },
      { path: "/withdraw",  label: "Withdraw",     icon: ArrowUpFromLine },
    ],
  },
  {
    label: "Community",
    items: [
      { path: "/leaderboard", label: "Leaderboard", icon: Trophy },
    ],
  },
  {
    label: "System",
    items: [
      { path: "/settings", label: "Settings", icon: Settings },
      { path: "/support",  label: "Support",  icon: LifeBuoy },
    ],
  },
];

// ─── Tooltip wrapper ───────────────────────────────────────────────────────────
function NavTooltip({ label, show, children }: { label: string; show: boolean; children: React.ReactNode }) {
  return (
    <div className="relative group/tip flex">
      {children}
      {show && (
        <div className="absolute left-full ml-2.5 top-1/2 -translate-y-1/2 z-50 pointer-events-none
          bg-popover border border-border text-foreground text-xs font-medium px-2.5 py-1.5 rounded-lg
          shadow-xl whitespace-nowrap opacity-0 group-hover/tip:opacity-100 transition-opacity duration-150">
          {label}
          <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-popover" />
        </div>
      )}
    </div>
  );
}

// ─── Single nav item ───────────────────────────────────────────────────────────
function NavItem({
  path, label, icon: Icon, badge, hot,
  collapsed, active,
}: {
  path: string; label: string; icon: any; badge?: string; hot?: boolean;
  collapsed: boolean; active: boolean;
}) {
  return (
    <NavTooltip label={label} show={collapsed}>
      <Link href={path} className="w-full">
        <div className={cn(
          "relative flex items-center gap-3 rounded-xl transition-all duration-200 cursor-pointer group overflow-hidden select-none",
          collapsed ? "px-2.5 py-2.5 justify-center" : "px-3 py-2.5",
          active
            ? "bg-primary/15 text-primary"
            : "text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-white/5",
        )}>
          {/* Active pill */}
          {active && (
            <motion.div
              layoutId="sidebar-pill"
              className="absolute inset-0 bg-primary/10 rounded-xl border border-primary/20"
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
            />
          )}
          {/* Left accent line */}
          {active && !collapsed && (
            <div className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 bg-primary rounded-r-full shadow-[0_0_8px_rgba(var(--primary),0.8)]" />
          )}

          <Icon className={cn(
            "shrink-0 z-10 transition-colors",
            collapsed ? "w-5 h-5" : "w-4.5 h-4.5",
            active ? "text-primary drop-shadow-[0_0_6px_rgba(var(--primary),0.7)]" : "w-4.5 h-4.5",
          )} style={{ width: collapsed ? 20 : 18, height: collapsed ? 20 : 18 }} />

          <AnimatePresence initial={false}>
            {!collapsed && (
              <motion.div
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: "auto" }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.18 }}
                className="flex items-center justify-between flex-1 min-w-0 overflow-hidden z-10"
              >
                <span className="text-sm font-medium whitespace-nowrap">{label}</span>
                <div className="flex items-center gap-1 ml-1 shrink-0">
                  {badge && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30 leading-none">
                      {badge}
                    </span>
                  )}
                  {hot && !badge && (
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 leading-none">
                      LIVE
                    </span>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Collapsed badge dot */}
          {collapsed && (badge || hot) && (
            <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-primary" />
          )}
        </div>
      </Link>
    </NavTooltip>
  );
}

// ─── Main Sidebar ──────────────────────────────────────────────────────────────
export function Sidebar() {
  const { isSidebarCollapsed, user, clearAuth, accountType } = useAppStore();
  const [location, navigate] = useLocation();
  const { data: wallet } = useGetWallet();

  const collapsed = isSidebarCollapsed;

  const handleLogout = () => { clearAuth(); navigate("/login"); };

  return (
    <motion.aside
      animate={{ width: collapsed ? 72 : 240 }}
      transition={{ type: "spring", stiffness: 340, damping: 34 }}
      className="h-full bg-sidebar border-r border-sidebar-border flex flex-col shrink-0 z-20 shadow-2xl overflow-hidden"
    >
      {/* ── Logo ── */}
      <div className={cn("flex items-center h-16 shrink-0 border-b border-sidebar-border/40 px-4 gap-3")}>
        <Link href="/" className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(var(--primary),0.3)]">
            <Activity className="w-4.5 h-4.5 text-primary" style={{ width: 18, height: 18 }} />
          </div>
          <AnimatePresence initial={false}>
            {!collapsed && (
              <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.16 }}>
                <span className="font-black text-base tracking-tight text-foreground whitespace-nowrap">TradersHub</span>
              </motion.div>
            )}
          </AnimatePresence>
        </Link>
      </div>

      {/* ── User Card ── */}
      <div className={cn("border-b border-sidebar-border/40 shrink-0 transition-all", collapsed ? "p-2" : "p-3")}>
        {collapsed ? (
          <NavTooltip label={user?.displayName ?? "Trader"} show>
            <div className="w-full flex justify-center">
              <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-xs font-black text-primary cursor-pointer">
                {(user?.displayName ?? "T").slice(0, 2).toUpperCase()}
              </div>
            </div>
          </NavTooltip>
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-xs font-black text-primary shrink-0">
              {(user?.displayName ?? "T").slice(0, 2).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate leading-none mb-0.5">{user?.displayName ?? "Trader"}</p>
              <div className="flex items-center gap-1.5">
                <span className={cn(
                  "text-[10px] font-bold px-1.5 py-0.5 rounded-full border leading-none",
                  accountType === "demo"
                    ? "bg-primary/15 text-primary border-primary/25"
                    : "bg-amber-500/15 text-amber-400 border-amber-500/25"
                )}>
                  {accountType.toUpperCase()}
                </span>
                {wallet && (
                  <span className={cn("text-xs font-mono font-bold truncate", accountType === "demo" ? "text-primary" : "text-amber-400")}>
                    ${wallet.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {/* ── Nav sections ── */}
      <div className="flex-1 overflow-y-auto py-3 custom-scrollbar">
        {SECTIONS.map((section) => (
          <div key={section.label} className={cn("mb-1", collapsed ? "px-2" : "px-3")}>
            {/* Section label */}
            <AnimatePresence initial={false}>
              {!collapsed && (
                <motion.p
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="text-[10px] font-bold text-sidebar-foreground/30 uppercase tracking-widest px-3 py-1.5 mb-0.5"
                >
                  {section.label}
                </motion.p>
              )}
            </AnimatePresence>
            {collapsed && <div className="h-px bg-sidebar-border/30 my-1.5 mx-2" />}

            <div className="space-y-0.5">
              {section.items.map((item) => (
                <NavItem
                  key={item.path}
                  {...item}
                  collapsed={collapsed}
                  active={location === item.path}
                />
              ))}
            </div>
          </div>
        ))}

        {/* Admin panel */}
        {user?.isAdmin && (
          <div className={cn("mt-1", collapsed ? "px-2" : "px-3")}>
            {!collapsed && (
              <p className="text-[10px] font-bold text-amber-500/40 uppercase tracking-widest px-3 py-1.5 mb-0.5">Admin</p>
            )}
            <NavTooltip label="Admin Panel" show={collapsed}>
              <Link href="/admin" className="w-full">
                <div className={cn(
                  "relative flex items-center gap-3 rounded-xl transition-all duration-200 cursor-pointer",
                  collapsed ? "px-2.5 py-2.5 justify-center" : "px-3 py-2.5",
                  location === "/admin"
                    ? "bg-amber-500/15 text-amber-400 border border-amber-500/20"
                    : "text-amber-400/50 hover:bg-amber-500/8 hover:text-amber-400 border border-transparent",
                )}>
                  <Shield style={{ width: 18, height: 18 }} className="shrink-0" />
                  <AnimatePresence initial={false}>
                    {!collapsed && (
                      <motion.span initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: "auto" }} exit={{ opacity: 0, width: 0 }}
                        className="text-sm font-medium whitespace-nowrap z-10 overflow-hidden">
                        Admin Panel
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </Link>
            </NavTooltip>
          </div>
        )}
      </div>

      {/* ── Logout ── */}
      <div className={cn("border-t border-sidebar-border/40 shrink-0 py-2", collapsed ? "px-2" : "px-3")}>
        <NavTooltip label="Sign Out" show={collapsed}>
          <button onClick={handleLogout} className={cn(
            "w-full flex items-center gap-3 rounded-xl transition-all text-sidebar-foreground/40 hover:text-red-400 hover:bg-red-500/8",
            collapsed ? "px-2.5 py-2.5 justify-center" : "px-3 py-2.5",
          )}>
            <LogOut style={{ width: 17, height: 17 }} className="shrink-0" />
            <AnimatePresence initial={false}>
              {!collapsed && (
                <motion.span initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: "auto" }} exit={{ opacity: 0, width: 0 }}
                  className="text-sm font-medium whitespace-nowrap overflow-hidden">
                  Sign Out
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </NavTooltip>
      </div>
    </motion.aside>
  );
}
