import { useGetWallet, useGetTransactions } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Wallet as WalletIcon, ArrowDownToLine, ArrowUpFromLine, TrendingUp, TrendingDown, DollarSign } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";

const txTypeColors: Record<string, string> = {
  deposit: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  withdrawal: "bg-orange-500/20 text-orange-400 border-orange-500/30",
  trade_profit: "bg-primary/20 text-primary border-primary/30",
  trade_loss: "bg-red-500/20 text-red-400 border-red-500/30",
  fee: "bg-secondary text-muted-foreground border-white/10",
  bonus: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
};

const txTypeIcons: Record<string, any> = {
  deposit: ArrowDownToLine,
  withdrawal: ArrowUpFromLine,
  trade_profit: TrendingUp,
  trade_loss: TrendingDown,
  fee: DollarSign,
  bonus: WalletIcon,
};

export default function Wallet() {
  const { data: wallet, isLoading: walletLoading } = useGetWallet();
  const { data: transactions, isLoading: txLoading } = useGetTransactions();

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Wallet</h1>
        <div className="flex gap-2">
          <Link href="/deposit">
            <Button className="bg-primary hover:bg-primary/90 text-background font-semibold" data-testid="button-go-deposit">
              <ArrowDownToLine className="w-4 h-4 mr-2" /> Deposit
            </Button>
          </Link>
          <Link href="/withdraw">
            <Button variant="outline" className="border-white/10 hover:bg-white/5" data-testid="button-go-withdraw">
              <ArrowUpFromLine className="w-4 h-4 mr-2" /> Withdraw
            </Button>
          </Link>
        </div>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Available Balance", value: wallet?.balance, color: "text-primary", Icon: WalletIcon },
          { label: "Total Deposited", value: wallet?.totalDeposited, color: "text-emerald-400", Icon: ArrowDownToLine },
          { label: "Total Withdrawn", value: wallet?.totalWithdrawn, color: "text-orange-400", Icon: ArrowUpFromLine },
          { label: "Total P&L", value: wallet?.totalPnl, color: wallet?.totalPnl && wallet.totalPnl >= 0 ? "profit" : "loss", Icon: TrendingUp },
        ].map(({ label, value, color, Icon }) => (
          <Card key={label} className="glass border-white/10">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs text-muted-foreground font-medium">{label}</p>
                <div className="p-2 bg-white/5 rounded-lg">
                  <Icon className={cn("w-4 h-4", color)} />
                </div>
              </div>
              {walletLoading ? (
                <Skeleton className="h-8 w-28" />
              ) : (
                <p className={cn("text-2xl font-bold font-mono", color)} data-testid={`text-${label.toLowerCase().replace(/\s/g, '-')}`}>
                  {value !== undefined && value !== null ? (value >= 0 ? "$" : "-$") : "$"}
                  {Math.abs(value ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Transaction History */}
      <Card className="glass border-white/10">
        <CardHeader>
          <CardTitle className="text-base font-medium">Transaction History</CardTitle>
        </CardHeader>
        <CardContent>
          {txLoading ? (
            <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : transactions && transactions.length > 0 ? (
            <motion.div
              className="divide-y divide-white/5"
              initial="hidden" animate="visible"
              variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.05 } } }}
            >
              {[...transactions].reverse().map((tx) => {
                const Icon = txTypeIcons[tx.type] ?? DollarSign;
                const isCredit = ["deposit", "trade_profit", "bonus"].includes(tx.type);
                return (
                  <motion.div
                    key={tx.id}
                    data-testid={`row-transaction-${tx.id}`}
                    variants={{ hidden: { opacity: 0, x: -10 }, visible: { opacity: 1, x: 0 } }}
                    className="flex items-center gap-4 py-4"
                  >
                    <div className={cn("w-10 h-10 rounded-full flex items-center justify-center shrink-0 border", txTypeColors[tx.type])}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground">{tx.description}</p>
                      <p className="text-xs text-muted-foreground">{new Date(tx.timestamp).toLocaleString()}</p>
                    </div>
                    <div className="text-right">
                      <p className={cn("text-sm font-bold font-mono", isCredit ? "profit" : "loss")}>
                        {isCredit ? "+" : "-"}${tx.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                      <Badge className={cn("text-xs mt-1", txTypeColors[tx.type])}>
                        {tx.status}
                      </Badge>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          ) : (
            <div className="text-center py-10 text-muted-foreground">
              <WalletIcon className="w-10 h-10 mx-auto mb-3 opacity-20" />
              <p className="text-sm">No transactions yet.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
