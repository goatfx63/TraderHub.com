import { useGetSignals } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Zap, TrendingUp, TrendingDown, Target, Shield } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

const strengthColors: Record<string, string> = {
  very_strong: "bg-primary/20 text-primary border-primary/30",
  strong: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  moderate: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30",
  weak: "bg-orange-500/20 text-orange-400 border-orange-500/30",
};

const strengthLabels: Record<string, string> = {
  very_strong: "Very Strong",
  strong: "Strong",
  moderate: "Moderate",
  weak: "Weak",
};

export default function Signals() {
  const { data: signals, isLoading } = useGetSignals();

  const active = signals?.filter((s) => s.status === "active") ?? [];
  const others = signals?.filter((s) => s.status !== "active") ?? [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">AI Signals</h1>
          <p className="text-muted-foreground text-sm mt-1">Real-time algorithmic trading signals powered by AI</p>
        </div>
        <Badge className="bg-primary/20 text-primary border-primary/30 px-3 py-1">
          <Zap className="w-3 h-3 mr-1" />
          {active.length} Active
        </Badge>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-64 w-full rounded-xl" />)}
        </div>
      ) : signals && signals.length > 0 ? (
        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
          initial="hidden"
          animate="visible"
          variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.07 } } }}
        >
          {[...active, ...others].map((signal) => (
            <motion.div
              key={signal.id}
              data-testid={`card-signal-${signal.id}`}
              variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }}
            >
              <Card className={cn(
                "glass border overflow-hidden relative group transition-all duration-300 hover:border-primary/30",
                signal.status === "active" ? "border-white/10" : "border-white/5 opacity-60"
              )}>
                {signal.status === "active" && (
                  <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent opacity-60" />
                )}
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-bold font-mono">{signal.symbol}</span>
                      <Badge className={cn(
                        "text-xs font-bold",
                        signal.direction === "buy"
                          ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                          : "bg-red-500/20 text-red-400 border-red-500/30"
                      )}>
                        {signal.direction === "buy" ? <TrendingUp className="w-3 h-3 mr-1" /> : <TrendingDown className="w-3 h-3 mr-1" />}
                        {signal.direction.toUpperCase()}
                      </Badge>
                    </div>
                    <Badge className={cn("text-xs", strengthColors[signal.strength])}>
                      <Zap className="w-3 h-3 mr-1" />{strengthLabels[signal.strength]}
                    </Badge>
                  </div>

                  {/* Confidence Bar */}
                  <div className="mt-2">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-muted-foreground">AI Confidence</span>
                      <span className="font-medium text-primary">{signal.confidence.toFixed(1)}%</span>
                    </div>
                    <div className="h-1.5 bg-secondary rounded-full overflow-hidden">
                      <motion.div
                        className="h-full bg-gradient-to-r from-primary to-emerald-400 rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${signal.confidence}%` }}
                        transition={{ duration: 0.8, delay: 0.2 }}
                      />
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {/* Price levels */}
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="bg-secondary/40 rounded-lg p-2 text-center">
                      <div className="text-muted-foreground mb-1">Entry</div>
                      <div className="font-mono font-semibold">{signal.entryPrice.toLocaleString()}</div>
                    </div>
                    <div className="bg-emerald-500/10 rounded-lg p-2 text-center border border-emerald-500/20">
                      <div className="text-emerald-400 mb-1 flex items-center justify-center gap-1"><Target className="w-3 h-3" />TP</div>
                      <div className="font-mono font-semibold text-emerald-400">{signal.targetPrice.toLocaleString()}</div>
                    </div>
                    <div className="bg-red-500/10 rounded-lg p-2 text-center border border-red-500/20">
                      <div className="text-red-400 mb-1 flex items-center justify-center gap-1"><Shield className="w-3 h-3" />SL</div>
                      <div className="font-mono font-semibold text-red-400">{signal.stopLoss.toLocaleString()}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Timeframe</span>
                    <Badge variant="outline" className="border-white/10 text-foreground text-xs">{signal.timeframe}</Badge>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3 border-t border-white/5 pt-3">
                    {signal.reasoning}
                  </p>

                  <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
                    <span>{new Date(signal.timestamp).toLocaleDateString()}</span>
                    <Badge variant="outline" className={cn(
                      "text-xs border",
                      signal.status === "active" ? "border-primary/30 text-primary bg-primary/10" : "border-white/10"
                    )}>
                      {signal.status.charAt(0).toUpperCase() + signal.status.slice(1)}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      ) : (
        <div className="text-center py-20 text-muted-foreground">
          <Zap className="w-12 h-12 mx-auto mb-4 opacity-20" />
          <p>No signals available right now.</p>
        </div>
      )}
    </div>
  );
}
