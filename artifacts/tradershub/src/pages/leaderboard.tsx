import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Trophy, Medal, TrendingUp, RefreshCw, Users, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { useAppStore } from "@/store";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface LeaderboardEntry {
  rank: number;
  userId: number;
  displayName: string;
  username: string;
  avatarUrl: string | null;
  totalPnl: number;
  totalPnlPercent: number;
  winRate: number;
  totalTrades: number;
  tier: string;
  demoBalance: number;
  realBalance: number;
}

const TIER_STYLES: Record<string, string> = {
  diamond:  "bg-sky-400/20 text-sky-300 border-sky-400/30",
  platinum: "bg-violet-400/20 text-violet-300 border-violet-400/30",
  gold:     "bg-yellow-400/20 text-yellow-300 border-yellow-400/30",
  silver:   "bg-slate-400/20 text-slate-300 border-slate-400/30",
  bronze:   "bg-orange-700/20 text-orange-400 border-orange-700/30",
};

const TIER_GLOW: Record<string, string> = {
  diamond:  "shadow-[0_0_20px_hsl(199_89%_48%/0.12)]",
  platinum: "shadow-[0_0_20px_hsl(263_70%_60%/0.12)]",
  gold:     "shadow-[0_0_20px_hsl(38_92%_50%/0.12)]",
  silver: "", bronze: "",
};

const TIER_REQ: Record<string, string> = {
  diamond: "$5,000+ P&L", platinum: "$2,000+ P&L",
  gold: "$500+ P&L", silver: "$100+ P&L", bronze: "Getting started",
};

function RankIcon({ rank }: { rank: number }) {
  if (rank === 1) return <Trophy className="w-5 h-5 text-yellow-400" />;
  if (rank === 2) return <Medal className="w-5 h-5 text-slate-300" />;
  if (rank === 3) return <Medal className="w-5 h-5 text-orange-400" />;
  return <span className="text-sm font-bold text-muted-foreground w-5 text-center">#{rank}</span>;
}

function Avatar({ entry }: { entry: LeaderboardEntry }) {
  const initials = entry.displayName.charAt(0).toUpperCase();
  const colors = ["from-primary to-cyan-400", "from-violet-500 to-pink-500",
    "from-amber-500 to-orange-500", "from-emerald-500 to-teal-400", "from-sky-500 to-blue-600"];
  const color = colors[entry.userId % colors.length];
  return (
    <div className={cn("w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold text-black bg-gradient-to-br shrink-0", color)}>
      {entry.avatarUrl
        ? <img src={entry.avatarUrl} alt={initials} className="w-full h-full rounded-full object-cover" />
        : initials}
    </div>
  );
}

export default function Leaderboard() {
  const { user, token } = useAppStore();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchLeaderboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await fetch(`${BASE}/api/leaderboard`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setEntries(data);
        setLastUpdated(new Date());
      }
    } catch { /* ignore */ }
    finally { setLoading(false); setRefreshing(false); }
  }, [token]);

  // Initial load + auto-refresh every 15 s
  useEffect(() => {
    fetchLeaderboard();
    const interval = setInterval(() => fetchLeaderboard(true), 15000);
    return () => clearInterval(interval);
  }, [fetchLeaderboard]);

  const top3 = entries.slice(0, 3);
  const rest  = entries.slice(3);
  const myEntry = entries.find((e) => e.userId === user?.id);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Trophy className="w-7 h-7 text-yellow-400" /> Leaderboard
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Live rankings by total P&L across all accounts
          </p>
        </div>
        <div className="flex items-center gap-3">
          {lastUpdated && (
            <span className="text-xs text-muted-foreground">
              Updated {lastUpdated.toLocaleTimeString()}
            </span>
          )}
          <button onClick={() => fetchLeaderboard(true)} disabled={refreshing}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 transition-colors text-muted-foreground hover:text-foreground disabled:opacity-50">
            <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin")} />
            Refresh
          </button>
        </div>
      </div>

      {/* My Position Banner */}
      {myEntry && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-4 p-4 rounded-xl bg-primary/8 border border-primary/20 flex-wrap">
          <div className="flex items-center gap-3">
            <RankIcon rank={myEntry.rank} />
            <Avatar entry={myEntry} />
            <div>
              <p className="font-semibold text-sm">{myEntry.displayName} <span className="text-primary text-xs">(You)</span></p>
              <Badge className={cn("text-[10px] capitalize mt-0.5", TIER_STYLES[myEntry.tier])}>{myEntry.tier}</Badge>
            </div>
          </div>
          <div className="flex gap-6 ml-auto flex-wrap text-xs">
            <div className="text-center">
              <div className="text-muted-foreground">Total P&L</div>
              <div className={cn("font-bold font-mono", myEntry.totalPnl >= 0 ? "text-emerald-400" : "text-red-400")}>
                {myEntry.totalPnl >= 0 ? "+" : ""}${Math.abs(myEntry.totalPnl).toFixed(2)}
              </div>
            </div>
            <div className="text-center">
              <div className="text-muted-foreground">Win Rate</div>
              <div className="font-bold">{myEntry.winRate.toFixed(1)}%</div>
            </div>
            <div className="text-center">
              <div className="text-muted-foreground">Trades</div>
              <div className="font-bold">{myEntry.totalTrades}</div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Tier legend */}
      <div className="flex gap-2 flex-wrap">
        {Object.entries(TIER_STYLES).map(([tier, cls]) => (
          <div key={tier} className={cn("flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] capitalize font-medium", cls)}>
            <span>{tier}</span>
            <span className="opacity-60">· {TIER_REQ[tier]}</span>
          </div>
        ))}
      </div>

      {/* Top 3 Podium */}
      {!loading && top3.length >= 3 && (
        <motion.div className="grid grid-cols-3 gap-3 items-end"
          initial="hidden" animate="visible"
          variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.1 } } }}>
          {[top3[1], top3[0], top3[2]].map((entry) => {
            const isFirst = entry.rank === 1;
            return (
              <motion.div key={entry.rank}
                variants={{ hidden: { opacity: 0, y: 30 }, visible: { opacity: 1, y: 0 } }}>
                <Card className={cn("glass border text-center overflow-hidden relative",
                  isFirst ? "border-yellow-400/30 bg-yellow-400/5 shadow-[0_0_30px_hsl(38_92%_50%/0.15)]" : "border-white/10")}>
                  {isFirst && <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-yellow-600 via-yellow-400 to-yellow-600" />}
                  <CardContent className={cn("pt-6 pb-5 space-y-2", isFirst && "pt-8")}>
                    <div className={cn("w-14 h-14 rounded-full mx-auto flex items-center justify-center text-2xl font-bold bg-gradient-to-br border-2",
                      isFirst ? "border-yellow-400/50 from-yellow-600 to-amber-400 text-black" : "border-white/10 from-primary to-cyan-400 text-black")}>
                      {entry.displayName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-bold text-sm truncate">{entry.displayName}</p>
                      <p className="text-xs text-muted-foreground">@{entry.username}</p>
                    </div>
                    <Badge className={cn("text-xs capitalize", TIER_STYLES[entry.tier])}>{entry.tier}</Badge>
                    <div>
                      <p className={cn("text-xl font-black font-mono", isFirst ? "text-yellow-400" : "text-emerald-400")}>
                        {entry.totalPnl >= 0 ? "+" : ""}${Math.abs(entry.totalPnl).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </p>
                      <p className="text-xs text-muted-foreground">{entry.totalPnlPercent >= 0 ? "+" : ""}{entry.totalPnlPercent.toFixed(1)}% return</p>
                    </div>
                    <div className="text-xs text-muted-foreground">{entry.winRate.toFixed(1)}% WR · {entry.totalTrades} trades</div>
                    <div className={cn("text-xs font-bold py-1", isFirst ? "text-yellow-400" : "text-muted-foreground")}>
                      #{entry.rank}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* Full Table */}
      <Card className="glass border-white/10">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            All Traders
            {!loading && <Badge variant="secondary" className="ml-1 text-xs">{entries.length}</Badge>}
            {refreshing && <Zap className="w-3.5 h-3.5 text-primary animate-pulse ml-auto" />}
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
            </div>
          ) : entries.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <Trophy className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p className="font-medium">No verified traders yet</p>
              <p className="text-xs mt-1">Register and place your first trade to appear here</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-muted-foreground text-xs border-b border-white/5">
                    <th className="text-left py-2 pr-4 w-10">Rank</th>
                    <th className="text-left py-2 pr-4">Trader</th>
                    <th className="text-left py-2 pr-4">Tier</th>
                    <th className="text-right py-2 pr-4">Total P&L</th>
                    <th className="text-right py-2 pr-4">Return</th>
                    <th className="text-right py-2 pr-4">Win Rate</th>
                    <th className="text-right py-2 pr-4">Trades</th>
                    <th className="text-right py-2">Demo Bal</th>
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence>
                    {entries.map((entry) => {
                      const isMe = entry.userId === user?.id;
                      return (
                        <motion.tr key={entry.rank}
                          initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: Math.min(entry.rank * 0.03, 0.5) }}
                          className={cn(
                            "border-b border-white/5 transition-colors",
                            TIER_GLOW[entry.tier],
                            isMe ? "bg-primary/5 border-primary/20" : "hover:bg-white/2"
                          )}>
                          <td className="py-3 pr-4">
                            <div className="flex items-center">{<RankIcon rank={entry.rank} />}</div>
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2.5">
                              <Avatar entry={entry} />
                              <div>
                                <p className="font-medium text-sm flex items-center gap-1">
                                  {entry.displayName}
                                  {isMe && <span className="text-[10px] text-primary font-normal">(you)</span>}
                                </p>
                                <p className="text-xs text-muted-foreground">@{entry.username}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pr-4">
                            <Badge className={cn("text-[10px] capitalize", TIER_STYLES[entry.tier])}>{entry.tier}</Badge>
                          </td>
                          <td className={cn("py-3 pr-4 text-right font-mono font-bold",
                            entry.totalPnl >= 0 ? "text-emerald-400" : "text-red-400")}>
                            {entry.totalPnl >= 0 ? "+" : ""}${Math.abs(entry.totalPnl).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </td>
                          <td className={cn("py-3 pr-4 text-right font-mono text-xs",
                            entry.totalPnlPercent >= 0 ? "text-emerald-400" : "text-red-400")}>
                            {entry.totalPnlPercent >= 0 ? "+" : ""}{entry.totalPnlPercent.toFixed(1)}%
                          </td>
                          <td className="py-3 pr-4 text-right font-mono text-xs">
                            {entry.totalTrades > 0 ? `${entry.winRate.toFixed(1)}%` : "—"}
                          </td>
                          <td className="py-3 pr-4 text-right text-xs text-muted-foreground">{entry.totalTrades}</td>
                          <td className="py-3 text-right font-mono text-xs text-muted-foreground">
                            ${entry.demoBalance.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </td>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground pb-2">
        Rankings update every 15 seconds · Based on total closed trade P&L (demo + real combined)
      </p>
    </div>
  );
}
