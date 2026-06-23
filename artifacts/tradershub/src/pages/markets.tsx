import { useState, useMemo } from "react";
import { useGetMarkets } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search, Star, TrendingUp, TrendingDown, Wifi, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { useLivePrices } from "@/hooks/useLivePrices";
import { useAppStore } from "@/store";
import { useLocation } from "wouter";

type Category = "all" | "forex" | "crypto" | "stocks" | "indices" | "commodities";

const CATEGORY_ICONS: Record<Category, string> = {
  all: "🌐", forex: "💱", crypto: "₿", stocks: "📈", indices: "📊", commodities: "🥇",
};

function getDP(symbol: string, spread: number) {
  if (["BTCUSD","ETHUSD","SPX500","NAS100"].includes(symbol)) return 2;
  if (symbol.includes("JPY")) return 3;
  return spread < 0.001 ? 5 : 2;
}

export default function Markets() {
  const [, navigate] = useLocation();
  const { setActiveSymbol } = useAppStore();
  const { data: markets, isLoading } = useGetMarkets();
  const [search, setSearch]         = useState("");
  const [category, setCategory]     = useState<Category>("all");
  const [favorites, setFavorites]   = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("fav-markets") ?? "[]")); }
    catch { return new Set(); }
  });
  const [sortBy, setSortBy]         = useState<"symbol" | "change" | "price">("symbol");
  const [sortDir, setSortDir]       = useState<1 | -1>(1);
  const [showFavsOnly, setShowFavsOnly] = useState(false);

  const allSymbols = markets?.map((m: any) => m.symbol) ?? [];
  const { prices, ticks } = useLivePrices(allSymbols);

  const toggleFav = (sym: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(sym)) next.delete(sym); else next.add(sym);
      localStorage.setItem("fav-markets", JSON.stringify([...next]));
      return next;
    });
  };

  const handleTrade = (symbol: string) => {
    setActiveSymbol(symbol);
    navigate("/trade");
  };

  const filtered = useMemo(() => {
    if (!markets) return [];
    let list = [...markets] as any[];
    if (category !== "all") list = list.filter((m) => m.category === category);
    if (showFavsOnly) list = list.filter((m) => favorites.has(m.symbol));
    if (search) list = list.filter((m) =>
      m.symbol.toLowerCase().includes(search.toLowerCase()) ||
      m.name.toLowerCase().includes(search.toLowerCase())
    );
    list.sort((a, b) => {
      if (sortBy === "change") return sortDir * ((a.change24hPercent ?? 0) - (b.change24hPercent ?? 0));
      if (sortBy === "price")  return sortDir * ((prices[a.symbol] ?? a.price) - (prices[b.symbol] ?? b.price));
      return sortDir * a.symbol.localeCompare(b.symbol);
    });
    return list;
  }, [markets, category, search, favorites, showFavsOnly, sortBy, sortDir, prices]);

  const categories: Category[] = ["all","forex","crypto","stocks","indices","commodities"];

  const toggleSort = (key: typeof sortBy) => {
    if (sortBy === key) setSortDir((d) => (d === 1 ? -1 : 1));
    else { setSortBy(key); setSortDir(1); }
  };

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Markets</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {markets?.length ?? "—"} instruments · Live prices via WebSocket
            <span className={cn("inline-flex items-center gap-1 ml-2 text-xs",
              Object.keys(prices).length > 0 ? "text-emerald-400" : "text-muted-foreground")}>
              <Wifi className="w-3 h-3" />
              {Object.keys(prices).length > 0 ? "Connected" : "Connecting…"}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowFavsOnly((p) => !p)}
            className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all",
              showFavsOnly ? "bg-amber-500/20 border-amber-500/30 text-amber-400" : "border-white/10 text-muted-foreground hover:border-white/20")}>
            <Star className={cn("w-3.5 h-3.5", showFavsOnly && "fill-amber-400")} />
            Watchlist ({favorites.size})
          </button>
          <div className="relative w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input placeholder="Search markets…" value={search} onChange={(e) => setSearch(e.target.value)}
              className="pl-8 glass bg-background/50 border-white/10 h-9 text-sm" />
          </div>
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
        {categories.map((cat) => (
          <button key={cat} onClick={() => setCategory(cat)}
            className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium capitalize transition-all whitespace-nowrap border",
              category === cat ? "bg-primary/20 text-primary border-primary/30" : "glass text-muted-foreground hover:text-foreground border-white/5")}>
            <span>{CATEGORY_ICONS[cat]}</span>{cat}
            {cat !== "all" && <span className="text-[9px] opacity-60">({markets?.filter((m: any) => m.category === cat).length ?? 0})</span>}
          </button>
        ))}
      </div>

      {/* Market table */}
      <div className="glass rounded-xl border border-white/8 overflow-hidden">
        {/* Table header */}
        <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_1fr_auto] gap-0 border-b border-white/8 bg-white/3 px-4 py-2 text-[10px] text-muted-foreground font-medium uppercase tracking-wide hidden md:grid">
          {[
            { label: "Market", key: "symbol" as const },
            { label: "Price", key: "price" as const },
            { label: "Change", key: "change" as const },
            { label: "Bid", key: null },
            { label: "Ask", key: null },
            { label: "24h High", key: null },
            { label: "24h Low", key: null },
            { label: "", key: null },
          ].map(({ label, key }) => (
            <div key={label} className={cn("flex items-center gap-1", key ? "cursor-pointer hover:text-foreground" : "")}
              onClick={() => key && toggleSort(key)}>
              {label}
              {key && sortBy === key && <span>{sortDir === 1 ? "↑" : "↓"}</span>}
            </div>
          ))}
        </div>

        {/* Rows */}
        {isLoading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="flex gap-4 items-center"><Skeleton className="h-10 w-[180px]" /><Skeleton className="h-6 flex-1" /></div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Search className="w-10 h-10 mx-auto mb-3 opacity-20" />
            <p className="text-sm">{showFavsOnly ? "No watchlist items" : "No markets found"}</p>
          </div>
        ) : (
          <AnimatePresence>
            {filtered.map((m: any, idx: number) => {
              const live = prices[m.symbol] ?? m.price;
              const tick = ticks[m.symbol];
              const bid = tick?.bid ?? live;
              const ask = tick?.ask ?? live;
              const dp  = getDP(m.symbol, m.spread ?? 0.001);
              const isUp = live >= m.price;
              const isFav = favorites.has(m.symbol);

              return (
                <motion.div key={m.symbol} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: idx * 0.02 }}
                  className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_1fr_auto] gap-0 px-4 py-2.5 border-b border-white/5 hover:bg-white/3 transition-colors cursor-pointer group"
                  onClick={() => handleTrade(m.symbol)}>
                  {/* Market identity */}
                  <div className="flex items-center gap-3">
                    <button onClick={(e) => { e.stopPropagation(); toggleFav(m.symbol); }}
                      className={cn("p-1 rounded transition-colors", isFav ? "text-amber-400" : "text-muted-foreground/30 hover:text-amber-400")}>
                      <Star className={cn("w-3.5 h-3.5", isFav && "fill-amber-400")} />
                    </button>
                    <div className="w-9 h-9 rounded-xl bg-secondary/60 flex items-center justify-center border border-white/5 shrink-0">
                      <span className="text-[10px] font-black">{m.symbol.substring(0, 3)}</span>
                    </div>
                    <div>
                      <div className="font-bold text-sm">{m.symbol}</div>
                      <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                        {m.name.substring(0, 24)}
                        <Badge variant="outline" className="text-[9px] h-3.5 px-1 border-white/10 capitalize">{m.category}</Badge>
                      </div>
                    </div>
                  </div>

                  {/* Live price */}
                  <div className="flex items-center">
                    <motion.span key={live} animate={{ color: isUp ? "#10b981" : "#ef4444" }} className="font-mono font-bold text-sm">
                      {live >= 1000 ? live.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : live.toFixed(dp)}
                    </motion.span>
                  </div>

                  {/* 24h change */}
                  <div className={cn("flex items-center gap-1 text-sm font-semibold", isUp ? "text-emerald-400" : "text-red-400")}>
                    {isUp ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                    {isUp ? "+" : ""}{(m.change24hPercent ?? 0).toFixed(2)}%
                  </div>

                  {/* Bid */}
                  <div className="hidden md:flex items-center text-red-400 font-mono text-xs">{bid.toFixed(dp)}</div>

                  {/* Ask */}
                  <div className="hidden md:flex items-center text-emerald-400 font-mono text-xs">{ask.toFixed(dp)}</div>

                  {/* 24h High */}
                  <div className="hidden md:flex items-center text-xs text-muted-foreground font-mono">{(m.high24h ?? live).toFixed(dp)}</div>

                  {/* 24h Low */}
                  <div className="hidden md:flex items-center text-xs text-muted-foreground font-mono">{(m.low24h ?? live).toFixed(dp)}</div>

                  {/* Action */}
                  <div className="flex items-center gap-1.5 justify-end">
                    <span className="text-[9px] font-mono text-muted-foreground hidden lg:block">
                      Sprd: {((ask - bid) * (m.symbol.includes("JPY") ? 100 : 10000)).toFixed(1)}p
                    </span>
                    <Button size="sm" onClick={(e) => { e.stopPropagation(); handleTrade(m.symbol); }}
                      className="h-7 px-3 text-[10px] bg-primary/15 hover:bg-primary text-primary hover:text-black border border-primary/30 font-bold transition-all">
                      <ExternalLink className="w-3 h-3 mr-1" />Trade
                    </Button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}

        {/* Footer */}
        {markets && filtered.length > 0 && (
          <div className="px-4 py-2 border-t border-white/5 flex items-center justify-between text-[10px] text-muted-foreground">
            <span>Showing {filtered.length} of {markets.length} markets</span>
            <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />Live prices</span>
          </div>
        )}
      </div>
    </div>
  );
}
