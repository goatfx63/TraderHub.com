import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Users, BarChart3, TrendingUp, DollarSign, Shield, Edit2, Check, X } from "lucide-react";
import { useAppStore } from "@/store";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

interface AdminUser {
  id: number;
  email: string;
  displayName: string;
  username: string;
  isAdmin: boolean;
  isVerified: boolean;
  createdAt: string;
  demoBalance: number;
  realBalance: number;
  demoWalletId: number | null;
  realWalletId: number | null;
}

interface AdminStats {
  totalUsers: number;
  verifiedUsers: number;
  totalTrades: number;
  openTrades: number;
  closedTrades: number;
  totalPnl: number;
  totalRealBalance: number;
}

interface AdminTrade {
  id: number;
  userId: number;
  userEmail: string;
  userName: string;
  symbol: string;
  type: string;
  volume: number;
  openPrice: number;
  closePrice: number | null;
  status: string;
  pnl: number | null;
  accountType: string;
  openTime: string;
}

export default function Admin() {
  const { token, user } = useAppStore();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [tab, setTab] = useState<"overview" | "users" | "trades">("overview");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [trades, setTrades] = useState<AdminTrade[]>([]);
  const [editingUser, setEditingUser] = useState<{ id: number; accountType: "demo" | "real"; value: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.isAdmin) { navigate("/dashboard"); return; }
    fetchData();
  }, [user]);

  const authHeaders = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [usersRes, statsRes, tradesRes] = await Promise.all([
        fetch(`${BASE}/api/admin/users`, { headers: authHeaders }),
        fetch(`${BASE}/api/admin/stats`, { headers: authHeaders }),
        fetch(`${BASE}/api/admin/trades`, { headers: authHeaders }),
      ]);
      if (usersRes.ok) setUsers(await usersRes.json());
      if (statsRes.ok) setStats(await statsRes.json());
      if (tradesRes.ok) setTrades(await tradesRes.json());
    } catch {
      toast({ title: "Error loading admin data", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const saveBalance = async () => {
    if (!editingUser) return;
    const balance = parseFloat(editingUser.value);
    if (isNaN(balance) || balance < 0) {
      toast({ title: "Invalid balance", variant: "destructive" }); return;
    }
    try {
      const res = await fetch(`${BASE}/api/admin/users/${editingUser.id}/balance`, {
        method: "PATCH",
        headers: authHeaders,
        body: JSON.stringify({ accountType: editingUser.accountType, balance }),
      });
      if (!res.ok) { toast({ title: "Failed to update balance", variant: "destructive" }); return; }
      toast({ title: "Balance updated!" });
      setEditingUser(null);
      fetchData();
    } catch {
      toast({ title: "Error", variant: "destructive" });
    }
  };

  const tabs = [
    { id: "overview", label: "Overview", icon: BarChart3 },
    { id: "users", label: "Users", icon: Users },
    { id: "trades", label: "Trades", icon: TrendingUp },
  ] as const;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center border border-amber-500/30">
          <Shield className="w-5 h-5 text-amber-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
          <p className="text-muted-foreground text-sm">Manage users, trades, and system activity</p>
        </div>
        <Badge variant="outline" className="ml-auto border-amber-500/30 text-amber-400 bg-amber-500/10">
          Admin Access
        </Badge>
      </div>

      <div className="flex gap-1 p-1 rounded-xl bg-secondary/50 border border-border/50 w-fit">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === t.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <span className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          {tab === "overview" && stats && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: "Total Users", value: stats.totalUsers, icon: Users, color: "text-blue-400" },
                  { label: "Verified Users", value: stats.verifiedUsers, icon: Shield, color: "text-emerald-400" },
                  { label: "Total Trades", value: stats.totalTrades, icon: TrendingUp, color: "text-primary" },
                  { label: "Real Funds", value: `$${stats.totalRealBalance.toFixed(2)}`, icon: DollarSign, color: "text-amber-400" },
                ].map((stat) => (
                  <div key={stat.label} className="glass rounded-xl border border-white/10 p-5">
                    <div className="flex items-center gap-3 mb-3">
                      <stat.icon className={`w-5 h-5 ${stat.color}`} />
                      <span className="text-sm text-muted-foreground">{stat.label}</span>
                    </div>
                    <div className="text-2xl font-bold">{stat.value}</div>
                  </div>
                ))}
              </div>
              <div className="grid md:grid-cols-3 gap-4">
                <div className="glass rounded-xl border border-white/10 p-5">
                  <div className="text-sm text-muted-foreground mb-1">Open Trades</div>
                  <div className="text-2xl font-bold text-primary">{stats.openTrades}</div>
                </div>
                <div className="glass rounded-xl border border-white/10 p-5">
                  <div className="text-sm text-muted-foreground mb-1">Closed Trades</div>
                  <div className="text-2xl font-bold">{stats.closedTrades}</div>
                </div>
                <div className="glass rounded-xl border border-white/10 p-5">
                  <div className="text-sm text-muted-foreground mb-1">Total PnL</div>
                  <div className={`text-2xl font-bold ${stats.totalPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                    {stats.totalPnl >= 0 ? "+" : ""}${stats.totalPnl.toFixed(2)}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {tab === "users" && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="glass rounded-xl border border-white/10 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-muted-foreground">
                        <th className="text-left p-4 font-medium">User</th>
                        <th className="text-left p-4 font-medium">Status</th>
                        <th className="text-right p-4 font-medium">Demo Balance</th>
                        <th className="text-right p-4 font-medium">Real Balance</th>
                        <th className="text-left p-4 font-medium">Joined</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u) => (
                        <tr key={u.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                          <td className="p-4">
                            <div className="font-medium">{u.displayName}</div>
                            <div className="text-xs text-muted-foreground">{u.email}</div>
                          </td>
                          <td className="p-4">
                            <div className="flex items-center gap-2">
                              <Badge variant={u.isVerified ? "default" : "outline"} className={u.isVerified ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : ""}>
                                {u.isVerified ? "Verified" : "Pending"}
                              </Badge>
                              {u.isAdmin && <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30">Admin</Badge>}
                            </div>
                          </td>
                          <td className="p-4 text-right">
                            {editingUser?.id === u.id && editingUser.accountType === "demo" ? (
                              <div className="flex items-center gap-1 justify-end">
                                <span className="text-muted-foreground">$</span>
                                <Input value={editingUser.value} onChange={(e) => setEditingUser({ ...editingUser, value: e.target.value })}
                                  className="w-24 h-7 text-xs text-right bg-white/5 border-white/10" />
                                <button onClick={saveBalance} className="p-1 text-emerald-400 hover:text-emerald-300"><Check className="w-3.5 h-3.5" /></button>
                                <button onClick={() => setEditingUser(null)} className="p-1 text-red-400 hover:text-red-300"><X className="w-3.5 h-3.5" /></button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 justify-end">
                                <span className="font-mono">${u.demoBalance.toFixed(2)}</span>
                                <button onClick={() => setEditingUser({ id: u.id, accountType: "demo", value: u.demoBalance.toFixed(2) })}
                                  className="p-1 text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100">
                                  <Edit2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="p-4 text-right">
                            {editingUser?.id === u.id && editingUser.accountType === "real" ? (
                              <div className="flex items-center gap-1 justify-end">
                                <span className="text-muted-foreground">$</span>
                                <Input value={editingUser.value} onChange={(e) => setEditingUser({ ...editingUser, value: e.target.value })}
                                  className="w-24 h-7 text-xs text-right bg-white/5 border-white/10" />
                                <button onClick={saveBalance} className="p-1 text-emerald-400 hover:text-emerald-300"><Check className="w-3.5 h-3.5" /></button>
                                <button onClick={() => setEditingUser(null)} className="p-1 text-red-400 hover:text-red-300"><X className="w-3.5 h-3.5" /></button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 justify-end">
                                <span className="font-mono">${u.realBalance.toFixed(2)}</span>
                                <button onClick={() => setEditingUser({ id: u.id, accountType: "real", value: u.realBalance.toFixed(2) })}
                                  className="p-1 text-muted-foreground hover:text-primary">
                                  <Edit2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="p-4 text-muted-foreground text-xs">{new Date(u.createdAt).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {tab === "trades" && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="glass rounded-xl border border-white/10 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-muted-foreground">
                        <th className="text-left p-4 font-medium">#</th>
                        <th className="text-left p-4 font-medium">User</th>
                        <th className="text-left p-4 font-medium">Symbol</th>
                        <th className="text-left p-4 font-medium">Type</th>
                        <th className="text-right p-4 font-medium">Volume</th>
                        <th className="text-right p-4 font-medium">Open Price</th>
                        <th className="text-right p-4 font-medium">PnL</th>
                        <th className="text-left p-4 font-medium">Account</th>
                        <th className="text-left p-4 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trades.map((t) => (
                        <tr key={t.id} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                          <td className="p-4 text-muted-foreground font-mono">#{t.id}</td>
                          <td className="p-4">
                            <div className="font-medium text-xs">{t.userName}</div>
                            <div className="text-xs text-muted-foreground">{t.userEmail}</div>
                          </td>
                          <td className="p-4 font-mono font-medium">{t.symbol}</td>
                          <td className="p-4">
                            <Badge className={t.type === "buy" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-red-500/20 text-red-400 border-red-500/30"}>
                              {t.type.toUpperCase()}
                            </Badge>
                          </td>
                          <td className="p-4 text-right font-mono">{t.volume}</td>
                          <td className="p-4 text-right font-mono">{t.openPrice.toFixed(4)}</td>
                          <td className={`p-4 text-right font-mono font-semibold ${t.pnl == null ? "text-muted-foreground" : t.pnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                            {t.pnl == null ? "—" : `${t.pnl >= 0 ? "+" : ""}$${t.pnl.toFixed(2)}`}
                          </td>
                          <td className="p-4">
                            <Badge variant="outline" className={t.accountType === "demo" ? "border-primary/30 text-primary" : "border-amber-500/30 text-amber-400"}>
                              {t.accountType}
                            </Badge>
                          </td>
                          <td className="p-4">
                            <Badge variant="outline" className={t.status === "open" ? "border-emerald-500/30 text-emerald-400" : ""}>
                              {t.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}
        </>
      )}
    </div>
  );
}
