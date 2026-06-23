import { useEffect, useState, useRef } from "react";
import { Bell, Menu, X, TrendingUp, Zap, ChevronRight } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAppStore } from "@/store";
import { cn } from "@/lib/utils";
import { useLocation, Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ─── Market sessions ───────────────────────────────────────────────────────────
interface Session { name: string; open: number; close: number; tz: string; color: string }
const SESSIONS: Session[] = [
  { name: "Sydney",  open: 22, close: 7,  tz: "Australia/Sydney",  color: "#818cf8" },
  { name: "Tokyo",   open: 0,  close: 9,  tz: "Asia/Tokyo",        color: "#34d399" },
  { name: "London",  open: 8,  close: 16, tz: "Europe/London",     color: "#60a5fa" },
  { name: "New York",open: 13, close: 22, tz: "America/New_York",  color: "#f59e0b" },
];

function sessionIsOpen(session: Session, utcHour: number): boolean {
  if (session.open < session.close) return utcHour >= session.open && utcHour < session.close;
  return utcHour >= session.open || utcHour < session.close;
}

// ─── Page meta ─────────────────────────────────────────────────────────────────
const PAGE_LABELS: Record<string, string> = {
  "/dashboard":   "Dashboard",
  "/trade":       "Trade Terminal",
  "/markets":     "Markets",
  "/signals":     "AI Signals",
  "/wallet":      "Wallet",
  "/deposit":     "Deposit",
  "/withdraw":    "Withdraw",
  "/leaderboard": "Leaderboard",
  "/settings":    "Settings",
  "/support":     "Support",
  "/admin":       "Admin Panel",
};

// ─── Notification type ─────────────────────────────────────────────────────────
interface Notif { id: number; title: string; body: string; time: string; read: boolean; type: "signal" | "trade" | "system" }

const INITIAL_NOTIFS: Notif[] = [
  { id: 1, title: "ARIA Signal", body: "EUR/USD BUY signal with 81% confidence", time: "Just now", read: false, type: "signal" },
  { id: 2, title: "Price Alert", body: "BTC/USD crossed $68,000", time: "2m ago", read: false, type: "trade" },
  { id: 3, title: "Welcome to TradersHub", body: "Your demo account is ready with $10,000", time: "Today", read: true, type: "system" },
];

// ─── Main Topnav ───────────────────────────────────────────────────────────────
export function Topnav() {
  const [now, setNow] = useState(new Date());
  const { user, token, accountType, setAccountType, clearAuth, isSidebarCollapsed, setSidebarCollapsed } = useAppStore();
  const [location, navigate] = useLocation();
  const [demoBalance, setDemoBalance] = useState<number | null>(null);
  const [realBalance, setRealBalance] = useState<number | null>(null);
  const [notifs, setNotifs] = useState<Notif[]>(INITIAL_NOTIFS);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!token) return;
    fetch(`${BASE}/api/wallet/both`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json()).then((d) => {
        if (d.demo) setDemoBalance(d.demo.balance);
        if (d.real) setRealBalance(d.real.balance);
      }).catch(() => {});
  }, [token, accountType]);

  // Close dropdowns on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const utcHour = now.getUTCHours();
  const displayBalance = accountType === "demo" ? demoBalance : realBalance;
  const initials = user?.displayName?.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2) ?? "TH";
  const unread = notifs.filter((n) => !n.read).length;
  const pageLabel = PAGE_LABELS[location] ?? "TradersHub";

  const markAllRead = () => setNotifs((p) => p.map((n) => ({ ...n, read: true })));

  return (
    <header className="h-14 shrink-0 border-b border-border/50 bg-background/90 backdrop-blur-xl flex items-center gap-2 px-3 md:px-4 sticky top-0 z-30">

      {/* ── Left: Hamburger + Breadcrumb ── */}
      <div className="flex items-center gap-2 mr-2">
        {/* Sidebar toggle — hamburger/X */}
        <button
          onClick={() => setSidebarCollapsed(!isSidebarCollapsed)}
          className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/6 transition-all"
          title={isSidebarCollapsed ? "Expand menu" : "Collapse menu"}
        >
          <motion.div animate={{ rotate: 0 }} key={isSidebarCollapsed ? "ham" : "x"} initial={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.15 }}>
            {isSidebarCollapsed ? <Menu className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </motion.div>
        </button>

        {/* Breadcrumb */}
        <div className="hidden sm:flex items-center gap-1.5 text-sm">
          <span className="text-muted-foreground">TradersHub</span>
          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground/40" />
          <span className="font-semibold text-foreground">{pageLabel}</span>
        </div>
      </div>

      {/* ── Center: Market sessions ── */}
      <div className="hidden lg:flex items-center gap-1 mx-auto">
        {SESSIONS.map((s) => {
          const open = sessionIsOpen(s, utcHour);
          return (
            <div key={s.name} className={cn(
              "flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium transition-all",
              open
                ? "border-white/10 bg-white/4"
                : "border-white/4 opacity-40",
            )}>
              <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", open ? "animate-pulse" : "bg-muted-foreground/30")}
                style={{ backgroundColor: open ? s.color : undefined }} />
              <span className="text-[11px] font-semibold" style={{ color: open ? s.color : undefined }}>{s.name}</span>
              <span className={cn("text-[10px]", open ? "text-muted-foreground" : "text-muted-foreground/40")}>
                {open ? "Open" : "Closed"}
              </span>
            </div>
          );
        })}
      </div>

      {/* ── Right: Controls ── */}
      <div className="flex items-center gap-1.5 ml-auto">
        {/* UTC Clock */}
        <div className="hidden md:block text-xs font-mono text-muted-foreground bg-secondary/40 px-2.5 py-1.5 rounded-lg border border-border/40">
          {now.toUTCString().slice(17, 25)} <span className="text-muted-foreground/50 text-[10px]">UTC</span>
        </div>

        {/* Account type switcher */}
        <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-secondary/50 border border-border/40">
          <button onClick={() => setAccountType("demo")}
            className={cn("px-2.5 py-1 rounded-md text-xs font-bold transition-all",
              accountType === "demo"
                ? "bg-primary text-black shadow-[0_0_10px_rgba(var(--primary),0.4)]"
                : "text-muted-foreground hover:text-foreground")}>
            DEMO
          </button>
          <button onClick={() => setAccountType("real")}
            className={cn("px-2.5 py-1 rounded-md text-xs font-bold transition-all",
              accountType === "real"
                ? "bg-amber-500 text-black shadow-[0_0_10px_rgba(245,158,11,0.4)]"
                : "text-muted-foreground hover:text-foreground")}>
            REAL
          </button>
        </div>

        {/* Balance pill */}
        <AnimatePresence mode="wait">
          <motion.div key={accountType + String(displayBalance)}
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
            className={cn("hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full border",
              accountType === "demo" ? "border-primary/20 bg-primary/5" : "border-amber-500/20 bg-amber-500/5")}>
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider">{accountType}</span>
            <span className={cn("font-mono font-bold text-sm", accountType === "demo" ? "text-primary" : "text-amber-400")}>
              {displayBalance !== null
                ? `$${displayBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : "—"}
            </span>
          </motion.div>
        </AnimatePresence>

        {/* Quick Trade button */}
        <Link href="/trade">
          <button className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/15 hover:bg-primary/25 text-primary border border-primary/25 text-xs font-bold transition-all">
            <TrendingUp className="w-3.5 h-3.5" />
            Trade
          </button>
        </Link>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button onClick={() => { setNotifOpen((p) => !p); setProfileOpen(false); }}
            className="relative p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/6 transition-all">
            <Bell className="w-4.5 h-4.5" style={{ width: 18, height: 18 }} />
            {unread > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[14px] h-3.5 bg-primary rounded-full text-[9px] font-bold text-black flex items-center justify-center px-0.5 shadow-[0_0_8px_rgba(var(--primary),0.8)]">
                {unread}
              </span>
            )}
          </button>

          <AnimatePresence>
            {notifOpen && (
              <motion.div initial={{ opacity: 0, y: 6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.97 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-full mt-2 w-80 rounded-2xl border border-border bg-popover shadow-2xl overflow-hidden z-50">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
                  <p className="text-sm font-bold">Notifications</p>
                  <div className="flex items-center gap-2">
                    {unread > 0 && (
                      <button onClick={markAllRead} className="text-[11px] text-primary hover:text-primary/80 font-medium transition-colors">
                        Mark all read
                      </button>
                    )}
                    <button onClick={() => setNotifOpen(false)} className="text-muted-foreground hover:text-foreground p-0.5 rounded">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto custom-scrollbar divide-y divide-border/40">
                  {notifs.map((n) => (
                    <div key={n.id} onClick={() => setNotifs((p) => p.map((x) => x.id === n.id ? { ...x, read: true } : x))}
                      className={cn("flex gap-3 px-4 py-3 cursor-pointer hover:bg-white/3 transition-colors",
                        !n.read && "bg-primary/3")}>
                      <div className={cn("w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5",
                        n.type === "signal" ? "bg-primary/15" : n.type === "trade" ? "bg-emerald-500/15" : "bg-secondary")}>
                        {n.type === "signal" ? <Zap className="w-4 h-4 text-primary" /> :
                          n.type === "trade" ? <TrendingUp className="w-4 h-4 text-emerald-400" /> :
                            <Bell className="w-4 h-4 text-muted-foreground" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold leading-none mb-1">{n.title}</p>
                          {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0 mt-0.5" />}
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-relaxed">{n.body}</p>
                        <p className="text-[10px] text-muted-foreground/50 mt-0.5">{n.time}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="px-4 py-2.5 border-t border-border/60 text-center">
                  <button className="text-xs text-primary hover:text-primary/80 font-medium transition-colors">View all notifications</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* User profile dropdown */}
        <div className="relative" ref={profileRef}>
          <button onClick={() => { setProfileOpen((p) => !p); setNotifOpen(false); }}
            className="flex items-center gap-2.5 pl-2 pr-1 py-1 rounded-xl hover:bg-white/5 transition-all cursor-pointer">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold leading-none">{user?.displayName ?? "Trader"}</p>
              <p className={cn("text-[10px] mt-0.5", user?.isAdmin ? "text-amber-400" : "text-primary")}>
                {user?.isAdmin ? "Admin" : "Pro Tier"}
              </p>
            </div>
            <Avatar className="h-8 w-8 border border-border/50 ring-1 ring-primary/20">
              <AvatarImage src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user?.username ?? "user"}&backgroundColor=1e293b`} />
              <AvatarFallback className="text-xs font-bold">{initials}</AvatarFallback>
            </Avatar>
          </button>

          <AnimatePresence>
            {profileOpen && (
              <motion.div initial={{ opacity: 0, y: 6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.97 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-full mt-2 w-52 rounded-2xl border border-border bg-popover shadow-2xl overflow-hidden z-50">
                {/* Profile header */}
                <div className="px-4 py-3 border-b border-border/60 bg-white/2">
                  <p className="text-sm font-bold">{user?.displayName}</p>
                  <p className="text-xs text-muted-foreground">@{user?.username}</p>
                </div>
                {/* Balance row */}
                <div className="px-4 py-2.5 border-b border-border/60 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{accountType === "demo" ? "Demo" : "Real"} Balance</span>
                  <span className={cn("text-xs font-mono font-bold", accountType === "demo" ? "text-primary" : "text-amber-400")}>
                    {displayBalance !== null ? `$${displayBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"}
                  </span>
                </div>
                {/* Quick links */}
                {[
                  { label: "Settings", href: "/settings" },
                  { label: "Support", href: "/support" },
                  ...(user?.isAdmin ? [{ label: "Admin Panel", href: "/admin" }] : []),
                ].map((item) => (
                  <Link key={item.href} href={item.href}>
                    <button onClick={() => setProfileOpen(false)}
                      className="w-full text-left px-4 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-white/4 transition-colors">
                      {item.label}
                    </button>
                  </Link>
                ))}
                <div className="border-t border-border/60">
                  <button onClick={() => { clearAuth(); navigate("/login"); }}
                    className="w-full text-left px-4 py-2.5 text-sm text-red-400 hover:bg-red-500/8 transition-colors font-medium">
                    Sign Out
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
