import { useEffect, useState, useCallback } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Activity, DollarSign, TrendingUp, TrendingDown, Target,
  Clock, ArrowDownToLine, ArrowUpFromLine, CheckCircle2, Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import { useAppStore } from "@/store";
import { useLivePrices } from "@/hooks/useLivePrices";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface WalletData { balance: number; totalDeposited: number; totalPnl: number; }
interface TradeData {
  id: number; symbol: string; type: string; volume: number;
  openPrice: number; closePrice: number | null; pnl: number | null;
  status: string; openTime: string; closeTime: string | null; accountType: string;
}
interface TxData {
  id: number; type: string; amount: number; description: string;
  timestamp: string; status: string;
}

function fetchWithAuth(url: string, token: string | null) {
  return fetch(url, { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
}

export default function Dashboard() {
  const { token, accountType, activeSymbol } = useAppStore();
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [trades, setTrades] = useState<TradeData[]>([]);
  const [txs, setTxs] = useState<TxData[]>([]);
  const [loading, setLoading] = useState(true);

  const { prices } = useLivePrices([activeSymbol]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, tRes, txRes] = await Promise.all([
        fetchWithAuth(`${BASE}/api/wallet?accountType=${accountType}`, token),
        fetchWithAuth(`${BASE}/api/trades?accountType=${accountType}`, token),
        fetchWithAuth(`${BASE}/api/wallet/transactions?accountType=${accountType}`, token),
      ]);
      if (wRes.ok)  setWallet(await wRes.json());
      if (tRes.ok)  setTrades(await tRes.json());
      if (txRes.ok) setTxs(await txRes.json());
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }, [token, accountType]);

  useEffect(() => { loadData(); }, [loadData]);

  const openTrades  = trades.filter((t) => t.status === "open");
  const closedTrades = trades.filter((t) => t.status === "closed" && t.pnl !== null);
  const wins        = closedTrades.filter((t) => (t.pnl ?? 0) > 0).length;
  const winRate     = closedTrades.length > 0 ? (wins / closedTrades.length) * 100 : 0;
  const totalPnl    = wallet?.totalPnl ?? 0;

  // Live unrealised P&L from open trades
  const livePrice   = prices[activeSymbol];
  const unrealised  = openTrades.reduce((sum, t) => {
    const cur = t.symbol === activeSymbol && livePrice ? livePrice : t.openPrice;
    const pnl = t.type === "buy" ? (cur - t.openPrice) * t.volume : (t.openPrice - cur) * t.volume;
    return sum + pnl;
  }, 0);

  // Equity curve from closed trade history
  const equityCurve = (() => {
    let equity = wallet?.totalDeposited ?? 10000;
    const points = [{ date: "Start", value: equity }];
    closedTrades
      .sort((a, b) => new Date(a.closeTime!).getTime() - new Date(b.closeTime!).getTime())
      .forEach((t) => {
        equity += t.pnl ?? 0;
        points.push({ date: format(new Date(t.closeTime!), "MMM d HH:mm"), value: +equity.toFixed(2) });
      });
    if (points.length === 1 && wallet) {
      // Generate a flat line with small noise if no trades yet
      for (let i = 1; i <= 10; i++) {
        points.push({ date: `D${i}`, value: +(wallet.balance + (Math.random() - 0.5) * 20).toFixed(2) });
      }
    }
    return points;
  })();

  const equityStart  = equityCurve[0]?.value ?? 10000;
  const equityNow    = equityCurve[equityCurve.length - 1]?.value ?? equityStart;
  const equityChange = ((equityNow - equityStart) / equityStart) * 100;

  const stats = [
    {
      label: "Account Balance",
      value: wallet?.balance ?? 0,
      prefix: "$",
      icon: DollarSign,
      sub: accountType === "demo" ? "Demo" : "Real",
      color: "text-foreground",
      glow: false,
    },
    {
      label: "Total P&L",
      value: totalPnl,
      prefix: "$",
      icon: totalPnl >= 0 ? TrendingUp : TrendingDown,
      sub: `${totalPnl >= 0 ? "+" : ""}${((totalPnl / (wallet?.totalDeposited || 10000)) * 100).toFixed(1)}% all time`,
      color: totalPnl >= 0 ? "text-emerald-400" : "text-red-400",
      glow: totalPnl > 0,
    },
    {
      label: "Unrealised P&L",
      value: unrealised,
      prefix: "$",
      icon: Activity,
      sub: `${openTrades.length} open position${openTrades.length !== 1 ? "s" : ""}`,
      color: unrealised >= 0 ? "text-emerald-400" : "text-red-400",
      glow: false,
    },
    {
      label: "Win Rate",
      value: winRate,
      suffix: "%",
      icon: Target,
      sub: `${wins}/${closedTrades.length} trades`,
      color: winRate >= 50 ? "text-emerald-400" : "text-red-400",
      glow: false,
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            {accountType === "demo" ? "Demo Account" : "Real Account"} · Live overview
          </p>
        </div>
        <Badge variant="outline" className={cn("gap-1.5 px-3 py-1.5",
          accountType === "demo" ? "border-primary/30 text-primary bg-primary/5" : "border-amber-500/30 text-amber-400 bg-amber-500/5")}>
          <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
          {accountType === "demo" ? "DEMO MODE · $10,000 Starting" : "REAL ACCOUNT"}
        </Badge>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map((s, i) => (
          <motion.div key={s.label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}>
            <Card className={cn("glass border-white/8 overflow-hidden group hover:border-white/20 transition-all",
              s.glow && "shadow-[0_0_20px_rgba(16,185,129,0.1)]")}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">{s.label}</span>
                  <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center group-hover:bg-white/8 transition-colors">
                    <s.icon className="w-4 h-4 text-primary" />
                  </div>
                </div>
                {loading ? <Skeleton className="h-8 w-28 mb-1" /> : (
                  <p className={cn("text-2xl font-black font-mono tracking-tight", s.color)}>
                    {s.prefix}{Math.abs(s.value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{s.suffix ?? ""}
                  </p>
                )}
                <p className="text-xs text-muted-foreground mt-1">{s.sub}</p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Equity Curve */}
        <div className="lg:col-span-2">
          <Card className="glass border-white/8 h-[380px] flex flex-col">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <Activity className="w-4 h-4 text-primary" /> Equity Curve
                </CardTitle>
                <div className={cn("flex items-center gap-1.5 text-sm font-bold",
                  equityChange >= 0 ? "text-emerald-400" : "text-red-400")}>
                  {equityChange >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                  {equityChange >= 0 ? "+" : ""}{equityChange.toFixed(2)}%
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex-1 min-h-0 pb-4">
              {loading ? <Skeleton className="w-full h-full" /> : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={equityCurve} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={equityChange >= 0 ? "#10b981" : "#ef4444"} stopOpacity={0.25} />
                        <stop offset="95%" stopColor={equityChange >= 0 ? "#10b981" : "#ef4444"} stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="date" axisLine={false} tickLine={false}
                      tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} minTickGap={40} />
                    <YAxis axisLine={false} tickLine={false}
                      tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                      tickFormatter={(v) => `$${(v / 1000).toFixed(1)}k`} width={60} domain={["auto", "auto"]} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "10px", fontSize: "12px" }}
                      labelStyle={{ color: "hsl(var(--muted-foreground))" }}
                      formatter={(v: number) => [`$${v.toLocaleString(undefined, { minimumFractionDigits: 2 })}`, "Equity"]} />
                    <ReferenceLine y={equityStart} stroke="rgba(255,255,255,0.1)" strokeDasharray="4 4" />
                    <Area type="monotone" dataKey="value" stroke={equityChange >= 0 ? "#10b981" : "#ef4444"}
                      strokeWidth={2} fill="url(#eqGrad)" dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Activity feed */}
        <div className="lg:col-span-1">
          <Card className="glass border-white/8 h-[380px] flex flex-col">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary" /> Recent Activity
              </CardTitle>
            </CardHeader>
            <CardContent className="flex-1 overflow-y-auto custom-scrollbar space-y-0 pb-2">
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex gap-3 py-3 border-b border-white/5">
                    <Skeleton className="w-8 h-8 rounded-full shrink-0" />
                    <div className="flex-1 space-y-1.5"><Skeleton className="h-3 w-full" /><Skeleton className="h-2.5 w-2/3" /></div>
                  </div>
                ))
              ) : txs.length === 0 && closedTrades.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                  <Zap className="w-8 h-8 mb-2 opacity-20" />
                  <p className="text-xs">No activity yet. Place your first trade!</p>
                </div>
              ) : (
                <AnimatePresence>
                  {[
                    ...closedTrades.slice(-8).reverse().map((t) => ({
                      id: `t-${t.id}`, type: t.pnl! >= 0 ? "trade_profit" : "trade_loss",
                      amount: t.pnl, desc: `${t.symbol} ${t.type.toUpperCase()} closed`,
                      time: t.closeTime!, symbol: t.symbol,
                    })),
                    ...txs.slice(-5).reverse().map((tx) => ({
                      id: `tx-${tx.id}`, type: tx.type, amount: tx.amount,
                      desc: tx.description, time: tx.timestamp, symbol: null,
                    })),
                  ].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
                    .slice(0, 12)
                    .map((item, idx) => (
                      <motion.div key={item.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.04 }}
                        className="flex gap-3 py-3 border-b border-white/5 last:border-0 items-start">
                        <div className={cn("w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                          item.type === "trade_profit" ? "bg-emerald-500/15 text-emerald-400" :
                          item.type === "trade_loss"   ? "bg-red-500/15 text-red-400" :
                          item.type === "deposit"      ? "bg-blue-500/15 text-blue-400" :
                          "bg-white/5 text-muted-foreground")}>
                          {item.type === "trade_profit" ? <TrendingUp className="w-3.5 h-3.5" /> :
                           item.type === "trade_loss"   ? <TrendingDown className="w-3.5 h-3.5" /> :
                           item.type === "deposit"      ? <ArrowDownToLine className="w-3.5 h-3.5" /> :
                           item.type === "withdrawal"   ? <ArrowUpFromLine className="w-3.5 h-3.5" /> :
                           <CheckCircle2 className="w-3.5 h-3.5" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium leading-snug truncate">{item.desc}</p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {format(new Date(item.time), "MMM d, HH:mm")}
                          </p>
                        </div>
                        {item.amount !== null && item.amount !== undefined && (
                          <span className={cn("text-xs font-bold font-mono shrink-0",
                            item.type === "trade_profit" ? "text-emerald-400" :
                            item.type === "trade_loss"   ? "text-red-400" : "text-muted-foreground")}>
                            {item.type === "trade_profit" ? "+" : item.type === "trade_loss" ? "-" : ""}
                            ${Math.abs(Number(item.amount)).toFixed(2)}
                          </span>
                        )}
                      </motion.div>
                    ))}
                </AnimatePresence>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Open positions mini-table */}
      {openTrades.length > 0 && (
        <Card className="glass border-white/8">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" /> Open Positions
              <Badge variant="secondary" className="bg-primary/20 text-primary border-primary/30 text-xs">{openTrades.length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-muted-foreground border-b border-white/5">
                    <th className="text-left py-2 pr-4">Symbol</th>
                    <th className="text-left py-2 pr-4">Type</th>
                    <th className="text-right py-2 pr-4">Volume</th>
                    <th className="text-right py-2 pr-4">Open Price</th>
                    <th className="text-right py-2 pr-4">Current</th>
                    <th className="text-right py-2">Live P&L</th>
                  </tr>
                </thead>
                <tbody>
                  {openTrades.map((t) => {
                    const cur = t.symbol === activeSymbol && livePrice ? livePrice : t.openPrice;
                    const livePnl = t.type === "buy" ? (cur - t.openPrice) * t.volume : (t.openPrice - cur) * t.volume;
                    return (
                      <tr key={t.id} className="border-b border-white/5 hover:bg-white/2">
                        <td className="py-2.5 pr-4 font-semibold">{t.symbol}</td>
                        <td className="py-2.5 pr-4">
                          <Badge className={cn("text-[10px]",
                            t.type === "buy" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-red-500/20 text-red-400 border-red-500/30")}>
                            {t.type.toUpperCase()}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono">{t.volume}</td>
                        <td className="py-2.5 pr-4 text-right font-mono">{t.openPrice.toFixed(5)}</td>
                        <td className="py-2.5 pr-4 text-right font-mono">{cur.toFixed(5)}</td>
                        <td className={cn("py-2.5 text-right font-mono font-bold", livePnl >= 0 ? "text-emerald-400" : "text-red-400")}>
                          {livePnl >= 0 ? "+" : ""}${livePnl.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
