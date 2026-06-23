import { useEffect, useRef, useState, useCallback } from "react";
import {
  createChart, CandlestickSeries, LineSeries, HistogramSeries,
  ColorType, CrosshairMode, LineStyle,
} from "lightweight-charts";
import { useGetMarkets } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  TrendingUp, TrendingDown, X, ChevronUp, ChevronDown,
  Wifi, WifiOff, Minus, Square, Pencil, MousePointer, Trash2,
  FlipHorizontal, Activity,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { useAppStore } from "@/store";
import { useLivePrices } from "@/hooks/useLivePrices";
import { prepareCandles, calcSMA, calcEMA, calcRSI, calcMACD, calcBB } from "@/lib/indicators";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ─── Timeframes ───────────────────────────────────────────────────────────────
type TF = "M1" | "M5" | "M15" | "M30" | "H1" | "H4" | "D1";
const TF_SEC: Record<TF, number> = { M1: 60, M5: 300, M15: 900, M30: 1800, H1: 3600, H4: 14400, D1: 86400 };
const TF_LIST: TF[] = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"];

// ─── Types ────────────────────────────────────────────────────────────────────
type DrawingTool = "cursor" | "hline" | "vline" | "trendline" | "rectangle" | "fib" | "eraser";
interface PriceLine { id: string; ref: any }
interface TrendObj   { id: string; series: any }
interface RectObj    { id: string; x1: number; y1: number; x2: number; y2: number }
type IndicatorKey = "ma20" | "ma50" | "ema9" | "bb" | "volume";

async function authFetch(url: string, init?: RequestInit) {
  const token = useAppStore.getState().token;
  return fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...((init?.headers) ?? {}) },
  });
}

const CONTRACT_SIZES: Record<string, number> = {
  EURUSD: 100000, GBPUSD: 100000, USDJPY: 100000, USDCHF: 100000, AUDUSD: 100000, USDCAD: 100000,
  XAUUSD: 100, XAGUSD: 5000, USOIL: 1000,
  BTCUSD: 1, ETHUSD: 10, XRPUSD: 10000, SOLUSD: 100, ADAUSD: 10000,
  AAPL: 100, TSLA: 100, NVDA: 100, MSFT: 100, AMZN: 100, SPX500: 50, NAS100: 20,
};

export default function Trade() {
  const { toast } = useToast();
  const { activeSymbol, setActiveSymbol, accountType } = useAppStore();

  // ── UI state ──
  const [timeframe, setTimeframe] = useState<TF>("M15");
  const [tradeType, setTradeType] = useState<"buy" | "sell">("buy");
  const [volume, setVolume] = useState("0.01");
  const [leverage, setLeverage] = useState("100");
  const [takeProfit, setTakeProfit] = useState("");
  const [stopLoss, setStopLoss] = useState("");
  const [activeTool, setActiveTool] = useState<DrawingTool>("cursor");
  const [indicators, setIndicators] = useState<Record<IndicatorKey, boolean>>({
    ma20: true, ma50: true, ema9: false, bb: false, volume: true,
  });

  // ── Data state ──
  const [candles, setCandles] = useState<any[]>([]);
  const [candlesLoading, setCandlesLoading] = useState(false);
  const [positions, setPositions] = useState<any[]>([]);
  const [wallet, setWallet] = useState<any>(null);
  const [placing, setPlacing] = useState(false);
  const [closing, setClosing] = useState<number | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [prevPrice, setPrevPrice] = useState<number | null>(null);

  // ── Drawing state ──
  const [priceLines, setPriceLines]   = useState<PriceLine[]>([]);
  const [trendLines, setTrendLines]   = useState<TrendObj[]>([]);
  const [rects, setRects]             = useState<RectObj[]>([]);
  const [firstPt, setFirstPt]         = useState<{ time: number; price: number } | null>(null);
  const [pendingRect, setPendingRect] = useState<{ x1: number; y1: number } | null>(null);
  const [mousePos, setMousePos]       = useState<{ x: number; y: number } | null>(null);
  const crossRef = useRef<{ time: number; price: number } | null>(null);

  // ── Chart refs ──
  const chartRef      = useRef<HTMLDivElement>(null);
  const overlayRef    = useRef<HTMLDivElement>(null);
  const chartInst     = useRef<any>(null);
  const seriesRef     = useRef<any>(null);
  const ma20Ref       = useRef<any>(null);
  const ma50Ref       = useRef<any>(null);
  const ema9Ref       = useRef<any>(null);
  const bbUpRef       = useRef<any>(null);
  const bbMidRef      = useRef<any>(null);
  const bbLoRef       = useRef<any>(null);
  const volRef        = useRef<any>(null);
  const lastTimeRef   = useRef<number>(0);
  const candleDataRef = useRef<any[]>([]);

  const { data: markets } = useGetMarkets();
  const allSymbols = markets?.map((m: any) => m.symbol) ?? [activeSymbol];
  const { prices, ticks, lastCandles } = useLivePrices(allSymbols);

  const livePrice   = prices[activeSymbol];
  const liveTick    = ticks[activeSymbol];
  const currentMkt  = markets?.find((m: any) => m.symbol === activeSymbol);
  const displayPrice = livePrice ?? currentMkt?.price ?? 0;
  const bid = liveTick?.bid ?? displayPrice;
  const ask = liveTick?.ask ?? displayPrice;

  const vol = parseFloat(volume) || 0;
  const lev = parseInt(leverage) || 100;
  const cs  = CONTRACT_SIZES[activeSymbol] ?? 100000;
  const notional = vol * cs * displayPrice;
  const margin   = notional / lev;
  const dp = activeSymbol.includes("JPY") ? 3
    : ["BTCUSD","ETHUSD","NAS100","SPX500"].includes(activeSymbol) ? 2 : 5;

  const rrRatio = takeProfit && stopLoss
    ? (Math.abs(parseFloat(takeProfit) - displayPrice) / Math.abs(displayPrice - parseFloat(stopLoss))).toFixed(1)
    : null;

  // ── Fetch candles ──────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    setCandlesLoading(true);
    setCandles([]);
    if (seriesRef.current) { seriesRef.current.setData([]); lastTimeRef.current = 0; }
    fetch(`${BASE}/api/markets/${activeSymbol}/candles?timeframe=${TF_SEC[timeframe]}&count=300`)
      .then((r) => r.json())
      .then((raw) => {
        if (cancelled) return;
        const prepared = prepareCandles(raw);
        setCandles(prepared);
        candleDataRef.current = prepared;
        if (seriesRef.current && prepared.length > 0) {
          seriesRef.current.setData(prepared.map((c) => ({
            time: c.time, open: c.open, high: c.high, low: c.low, close: c.close,
          })));
          lastTimeRef.current = prepared[prepared.length - 1].time;
          updateIndicatorSeries(prepared);
          if (volRef.current) {
            volRef.current.setData(prepared.map((c) => ({
              time: c.time, value: c.volume,
              color: c.close >= c.open ? "rgba(16,185,129,0.4)" : "rgba(239,68,68,0.4)",
            })));
          }
          chartInst.current?.timeScale().fitContent();
        }
        setCandlesLoading(false);
      })
      .catch(() => setCandlesLoading(false));
    return () => { cancelled = true; };
  }, [activeSymbol, timeframe]); // eslint-disable-line

  // ── Indicator series update helper ──────────────────────────────────────────
  const updateIndicatorSeries = useCallback((data: any[]) => {
    const closes = data.map((c) => c.close);
    const times  = data.map((c) => c.time);
    const pair = (arr: number[]) => arr.map((v, i) => ({ time: times[i], value: v })).filter((p) => !isNaN(p.value));

    if (ma20Ref.current) ma20Ref.current.setData(pair(calcSMA(closes, 20)));
    if (ma50Ref.current) ma50Ref.current.setData(pair(calcSMA(closes, 50)));
    if (ema9Ref.current) ema9Ref.current.setData(pair(calcEMA(closes, 9)));
    if (bbUpRef.current && bbMidRef.current && bbLoRef.current) {
      const bb = calcBB(closes);
      bbUpRef.current.setData(pair(bb.map((b) => b.upper)));
      bbMidRef.current.setData(pair(bb.map((b) => b.mid)));
      bbLoRef.current.setData(pair(bb.map((b) => b.lower)));
    }
  }, []);

  // ── WS live candle update ───────────────────────────────────────────────────
  useEffect(() => {
    const candle = lastCandles[activeSymbol];
    if (!seriesRef.current || !candle) return;
    const tfSec = TF_SEC[timeframe];
    const aligned = Math.floor(candle.time / tfSec) * tfSec;
    if (aligned < lastTimeRef.current) return; // discard stale
    try {
      seriesRef.current.update({ time: aligned, open: candle.open, high: candle.high, low: candle.low, close: candle.close });
      lastTimeRef.current = aligned;
      // Update vol bar
      if (volRef.current) {
        volRef.current.update({ time: aligned, value: candle.volume, color: candle.close >= candle.open ? "rgba(16,185,129,0.4)" : "rgba(239,68,68,0.4)" });
      }
    } catch { /* chart not ready */ }
  }, [lastCandles, activeSymbol, timeframe]);

  // ── Price direction ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (livePrice !== undefined) { setPrevPrice((p) => { setIsConnected(true); return livePrice; }); }
  }, [livePrice]);

  // ── Init chart (once) ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!chartRef.current) return;
    const chart = createChart(chartRef.current, {
      layout: { background: { type: ColorType.Solid, color: "#080e1a" }, textColor: "#6b7280", fontFamily: "'Inter', monospace" },
      grid: { vertLines: { color: "rgba(255,255,255,0.03)" }, horzLines: { color: "rgba(255,255,255,0.03)" } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.06)", scaleMargins: { top: 0.08, bottom: 0.22 } },
      timeScale: { borderColor: "rgba(255,255,255,0.06)", timeVisible: true, secondsVisible: false },
      width: chartRef.current.clientWidth,
      height: chartRef.current.clientHeight,
    });

    const cs_ = chart.addSeries(CandlestickSeries, {
      upColor: "#10b981", downColor: "#ef4444",
      borderVisible: false, wickUpColor: "#10b981", wickDownColor: "#ef4444",
    });

    // Overlay series
    const ma20s = chart.addSeries(LineSeries, { color: "#fbbf24", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
    const ma50s = chart.addSeries(LineSeries, { color: "#60a5fa", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
    const ema9s = chart.addSeries(LineSeries, { color: "#a78bfa", lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
    const bbUs  = chart.addSeries(LineSeries, { color: "rgba(100,100,200,0.5)", lineWidth: 1, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false });
    const bbMs  = chart.addSeries(LineSeries, { color: "rgba(100,100,200,0.3)", lineWidth: 1, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false });
    const bbLs  = chart.addSeries(LineSeries, { color: "rgba(100,100,200,0.5)", lineWidth: 1, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false });
    const vols  = chart.addSeries(HistogramSeries, {
      color: "rgba(16,185,129,0.4)", priceFormat: { type: "volume" },
      priceScaleId: "vol",
    });
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.80, bottom: 0 } });

    ma20Ref.current = ma20s; ma50Ref.current = ma50s; ema9Ref.current = ema9s;
    bbUpRef.current = bbUs; bbMidRef.current = bbMs; bbLoRef.current = bbLs;
    volRef.current  = vols;

    chart.subscribeCrosshairMove((p) => {
      if (p.point && p.time) {
        const price = cs_.coordinateToPrice(p.point.y);
        if (price !== null) crossRef.current = { time: p.time as number, price };
      }
    });

    chartInst.current = chart;
    seriesRef.current = cs_;

    const ro = new ResizeObserver(() => {
      if (chartRef.current) chart.applyOptions({ width: chartRef.current.clientWidth, height: chartRef.current.clientHeight });
    });
    ro.observe(chartRef.current);

    return () => { ro.disconnect(); chart.remove(); chartInst.current = null; seriesRef.current = null; };
  }, []); // eslint-disable-line

  // ── Indicator visibility toggles ─────────────────────────────────────────────
  useEffect(() => {
    ma20Ref.current?.applyOptions({ visible: indicators.ma20 });
    ma50Ref.current?.applyOptions({ visible: indicators.ma50 });
    ema9Ref.current?.applyOptions({ visible: indicators.ema9 });
    bbUpRef.current?.applyOptions({ visible: indicators.bb });
    bbMidRef.current?.applyOptions({ visible: indicators.bb });
    bbLoRef.current?.applyOptions({ visible: indicators.bb });
    volRef.current?.applyOptions({ visible: indicators.volume });
  }, [indicators]);

  // ── Wallet ───────────────────────────────────────────────────────────────────
  const loadWallet = useCallback(async () => {
    const token = useAppStore.getState().token;
    if (!token) return;
    const res = await fetch(`${BASE}/api/wallet?accountType=${accountType}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) setWallet(await res.json());
  }, [accountType]);
  useEffect(() => { loadWallet(); }, [loadWallet]);

  // ── Positions ────────────────────────────────────────────────────────────────
  const loadPositions = useCallback(async () => {
    const res = await authFetch(`${BASE}/api/trades?accountType=${accountType}`);
    if (res.ok) {
      const all = await res.json();
      setPositions(Array.isArray(all) ? all.filter((t: any) => t.status === "open") : []);
    }
  }, [accountType]);
  useEffect(() => { loadPositions(); }, [loadPositions]);

  // ── Live equity & used margin ─────────────────────────────────────────────────
  const liveEquity = wallet ? positions.reduce((sum, p) => {
    const cur = prices[p.symbol] ?? p.openPrice;
    const pnl = p.type === "buy" ? (cur - p.openPrice) * p.volume : (p.openPrice - cur) * p.volume;
    return sum + pnl;
  }, wallet.balance) : null;
  const usedMargin = positions.reduce((sum, p) => {
    const px = prices[p.symbol] ?? p.openPrice;
    return sum + (p.volume * (CONTRACT_SIZES[p.symbol] ?? 100000) * px) / 100;
  }, 0);
  const freeMargin = liveEquity !== null ? liveEquity - usedMargin : null;

  // ── Trade actions ─────────────────────────────────────────────────────────────
  const handleTrade = async () => {
    if (vol < 0.01) { toast({ title: "Min lot 0.01", variant: "destructive" }); return; }
    setPlacing(true);
    try {
      const res = await authFetch(`${BASE}/api/trades`, {
        method: "POST",
        body: JSON.stringify({ symbol: activeSymbol, type: tradeType, volume: vol, accountType, leverage: lev,
          takeProfit: takeProfit ? parseFloat(takeProfit) : null,
          stopLoss: stopLoss ? parseFloat(stopLoss) : null }),
      });
      const data = await res.json();
      if (!res.ok) { toast({ title: data.error ?? "Order failed", variant: "destructive" }); return; }
      toast({ title: `${tradeType.toUpperCase()} executed`, description: `${vol}L ${activeSymbol} · Margin: $${margin.toFixed(2)}` });
      setTakeProfit(""); setStopLoss("");
      loadPositions(); loadWallet();
    } catch { toast({ title: "Network error", variant: "destructive" }); }
    finally { setPlacing(false); }
  };

  const handleClose = async (id: number) => {
    setClosing(id);
    try {
      const res = await authFetch(`${BASE}/api/trades/${id}/close`, { method: "PATCH" });
      if (!res.ok) { toast({ title: "Close failed", variant: "destructive" }); return; }
      const t = await res.json();
      toast({ title: "Trade closed", description: `P&L: ${(t.pnl ?? 0) >= 0 ? "+" : ""}$${(t.pnl ?? 0).toFixed(2)}` });
      loadPositions(); loadWallet();
    } catch { toast({ title: "Error", variant: "destructive" }); }
    finally { setClosing(null); }
  };

  // ── Drawing tool click handler ────────────────────────────────────────────────
  const handleChartClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool === "cursor" || !chartInst.current || !seriesRef.current) return;
    const rect = chartRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const chart = chartInst.current;
    const series = seriesRef.current;

    if (activeTool === "hline") {
      const price = series.coordinateToPrice(y);
      if (price !== null) {
        const ref = series.createPriceLine({ price, color: "#06b6d4", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: price.toFixed(dp) });
        setPriceLines((p) => [...p, { id: Date.now().toString(), ref }]);
      }
    } else if (activeTool === "vline") {
      const time = chart.timeScale().coordinateToTime(x);
      if (time) {
        const s = chart.addSeries(LineSeries, { color: "#a855f7", lineWidth: 1, lineStyle: LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false });
        s.setData([{ time, value: 0 }, { time, value: 999999 }] as any);
        setTrendLines((p) => [...p, { id: Date.now().toString(), series: s }]);
      }
    } else if (activeTool === "trendline") {
      const price = series.coordinateToPrice(y);
      const time = chart.timeScale().coordinateToTime(x);
      if (price !== null && time) {
        if (!firstPt) { setFirstPt({ time: time as number, price }); }
        else {
          const s = chart.addSeries(LineSeries, { color: "#f59e0b", lineWidth: 2, priceLineVisible: false, lastValueVisible: false });
          const pts = [{ time: firstPt.time as any, value: firstPt.price }, { time: time as any, value: price }].sort((a, b) => a.time - b.time);
          s.setData(pts);
          setTrendLines((p) => [...p, { id: Date.now().toString(), series: s }]);
          setFirstPt(null);
        }
      }
    } else if (activeTool === "fib") {
      const price = series.coordinateToPrice(y);
      if (price !== null) {
        if (!firstPt) { setFirstPt({ time: 0, price }); }
        else {
          const fibLevels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
          fibLevels.forEach((lvl) => {
            const fibPrice = firstPt.price + (price - firstPt.price) * lvl;
            const colors = ["#fbbf24","#f59e0b","#10b981","#06b6d4","#3b82f6","#8b5cf6","#ec4899"];
            series.createPriceLine({ price: fibPrice, color: colors[fibLevels.indexOf(lvl)], lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: `Fib ${(lvl * 100).toFixed(1)}%` });
          });
          setFirstPt(null);
        }
      }
    } else if (activeTool === "rectangle") {
      if (!pendingRect) { setPendingRect({ x1: x, y1: y }); }
      else {
        setRects((p) => [...p, { id: Date.now().toString(), x1: pendingRect.x1, y1: pendingRect.y1, x2: x, y2: y }]);
        setPendingRect(null);
      }
    } else if (activeTool === "eraser") {
      priceLines.forEach((pl) => { try { seriesRef.current?.removePriceLine(pl.ref); } catch { /* ignore */ } });
      trendLines.forEach((tl) => { try { chartInst.current?.removeSeries(tl.series); } catch { /* ignore */ } });
      setPriceLines([]); setTrendLines([]); setRects([]); setFirstPt(null); setPendingRect(null);
    }
  }, [activeTool, firstPt, pendingRect, priceLines, trendLines, dp]);

  const priceWentUp = prevPrice !== null && displayPrice >= prevPrice;

  const drawingTools: { id: DrawingTool; icon: any; label: string; color?: string }[] = [
    { id: "cursor", icon: MousePointer, label: "Select" },
    { id: "hline", icon: Minus, label: "H-Line" },
    { id: "vline", icon: FlipHorizontal, label: "V-Line" },
    { id: "trendline", icon: Pencil, label: "Trend" },
    { id: "fib", icon: Activity, label: "Fib", color: "#fbbf24" },
    { id: "rectangle", icon: Square, label: "Box" },
    { id: "eraser", icon: Trash2, label: "Clear" },
  ];

  const indButtons: { key: IndicatorKey; label: string; color: string }[] = [
    { key: "ma20", label: "MA20", color: "#fbbf24" },
    { key: "ma50", label: "MA50", color: "#60a5fa" },
    { key: "ema9", label: "EMA9", color: "#a78bfa" },
    { key: "bb",   label: "BB",   color: "#6366f1" },
    { key: "volume", label: "Vol", color: "#10b981" },
  ];

  return (
    <div className="space-y-3 max-w-[1600px] mx-auto">
      {/* ── Ticker Bar ── */}
      {markets && markets.length > 0 && (
        <div className="overflow-x-auto custom-scrollbar border border-white/5 rounded-xl bg-card/30">
          <div className="flex gap-0 min-w-max">
            {markets.slice(0, 15).map((m: any) => {
              const live = prices[m.symbol] ?? m.price;
              const up   = live >= m.price;
              return (
                <button key={m.symbol} onClick={() => setActiveSymbol(m.symbol)}
                  className={cn("flex items-center gap-2 px-3 py-2 text-xs border-r border-white/5 shrink-0 transition-all hover:bg-white/5",
                    m.symbol === activeSymbol ? "bg-primary/10 text-primary" : "text-muted-foreground")}>
                  <span className="font-mono font-bold">{m.symbol}</span>
                  <motion.span key={live} animate={{ color: up ? "#10b981" : "#ef4444" }} className="font-mono text-[11px]">
                    {live >= 1000 ? live.toLocaleString(undefined, { maximumFractionDigits: 2 }) : live.toFixed(m.spread < 0.001 ? 5 : 2)}
                  </motion.span>
                  <span className={cn("text-[10px]", up ? "text-emerald-500" : "text-red-500")}>{up ? "▲" : "▼"}{Math.abs(m.change24hPercent ?? 0).toFixed(2)}%</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Main Layout ── */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
        {/* ── Left: Chart ── */}
        <div className="lg:col-span-3 space-y-2">
          {/* Symbol + price header */}
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <select value={activeSymbol} onChange={(e) => setActiveSymbol(e.target.value)}
                className="bg-card border border-white/10 text-sm font-mono font-bold rounded-lg px-3 py-1.5 focus:outline-none focus:border-primary/50 cursor-pointer">
                {markets?.map((m: any) => <option key={m.symbol} value={m.symbol}>{m.symbol}</option>)}
              </select>
              <div className={cn("flex items-center gap-2 px-3 py-1.5 rounded-xl border font-mono",
                priceWentUp ? "border-emerald-500/30 bg-emerald-500/5" : "border-red-500/30 bg-red-500/5")}>
                <motion.span key={displayPrice} animate={{ color: priceWentUp ? "#10b981" : "#ef4444" }} className="text-xl font-black">
                  {displayPrice >= 1000 ? displayPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : displayPrice.toFixed(dp)}
                </motion.span>
                <div className={cn("text-xs", priceWentUp ? "text-emerald-400" : "text-red-400")}>
                  {priceWentUp ? <ChevronUp className="w-3.5 h-3.5 inline" /> : <ChevronDown className="w-3.5 h-3.5 inline" />}
                  {Math.abs(currentMkt?.change24hPercent ?? 0).toFixed(2)}%
                </div>
              </div>
              <div className="text-xs text-muted-foreground hidden md:flex items-center gap-3">
                <span>Bid <span className="text-red-400 font-mono">{bid.toFixed(dp)}</span></span>
                <span>Ask <span className="text-emerald-400 font-mono">{ask.toFixed(dp)}</span></span>
                <span>Spread <span className="font-mono">{((ask - bid) * (activeSymbol.includes("JPY") ? 100 : 10000)).toFixed(1)}p</span></span>
              </div>
            </div>
            <div className={cn("flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border",
              isConnected ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/8" : "text-muted-foreground border-white/10")}>
              {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {isConnected ? "LIVE" : "Connecting…"}
              <Badge variant="outline" className={cn("text-[10px] border ml-1", accountType === "demo" ? "border-primary/30 text-primary" : "border-amber-500/30 text-amber-400")}>
                {accountType.toUpperCase()}
              </Badge>
            </div>
          </div>

          {/* Timeframe + Indicators toolbar */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Timeframe buttons */}
            <div className="flex items-center gap-0.5 p-1 rounded-lg bg-card/80 border border-white/10">
              {TF_LIST.map((tf) => (
                <button key={tf} onClick={() => setTimeframe(tf)}
                  className={cn("px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all",
                    timeframe === tf ? "bg-primary text-black" : "text-muted-foreground hover:text-foreground hover:bg-white/5")}>
                  {tf}
                </button>
              ))}
            </div>

            {/* Separator */}
            <div className="w-px h-5 bg-white/10" />

            {/* Drawing tools */}
            <div className="flex items-center gap-0.5 p-1 rounded-lg bg-card/80 border border-white/10">
              {drawingTools.map((tool) => (
                <button key={tool.id} onClick={() => { setActiveTool(tool.id); setFirstPt(null); setPendingRect(null); }} title={tool.label}
                  className={cn("p-1.5 rounded-md text-xs transition-all",
                    activeTool === tool.id ? "bg-primary text-black" : "text-muted-foreground hover:text-foreground hover:bg-white/5")}>
                  <tool.icon className="w-3.5 h-3.5" />
                </button>
              ))}
            </div>

            {/* Separator */}
            <div className="w-px h-5 bg-white/10" />

            {/* Indicator toggles */}
            <div className="flex items-center gap-1">
              {indButtons.map(({ key, label, color }) => (
                <button key={key} onClick={() => setIndicators((p) => ({ ...p, [key]: !p[key] }))}
                  style={{ borderColor: indicators[key] ? color : undefined, color: indicators[key] ? color : undefined }}
                  className={cn("px-2 py-1 rounded-md text-[10px] font-semibold border transition-all",
                    indicators[key] ? "bg-white/5" : "border-white/10 text-muted-foreground hover:border-white/20")}>
                  {label}
                </button>
              ))}
            </div>

            {firstPt && <span className="text-[10px] text-amber-400 animate-pulse ml-1">Click 2nd point…</span>}
            {pendingRect && <span className="text-[10px] text-purple-400 animate-pulse ml-1">Click 2nd corner…</span>}
          </div>

          {/* Chart */}
          <Card className="border-white/8">
            <CardContent className="p-0 relative">
              {candlesLoading && <Skeleton className="absolute inset-0 z-10 rounded-xl" />}
              <div ref={chartRef} className="w-full h-[520px] rounded-xl overflow-hidden" />
              <div ref={overlayRef}
                className={cn("absolute inset-0 rounded-xl", activeTool !== "cursor" ? "cursor-crosshair z-10" : "pointer-events-none")}
                onClick={handleChartClick}
                onMouseMove={(e) => { if (pendingRect) { const r = chartRef.current!.getBoundingClientRect(); setMousePos({ x: e.clientX - r.left, y: e.clientY - r.top }); } }}>
                <svg className="absolute inset-0 w-full h-full pointer-events-none">
                  {rects.map((r) => (
                    <rect key={r.id} x={Math.min(r.x1, r.x2)} y={Math.min(r.y1, r.y2)}
                      width={Math.abs(r.x2 - r.x1)} height={Math.abs(r.y2 - r.y1)}
                      fill="rgba(168,85,247,0.08)" stroke="#a855f7" strokeWidth="1.5" strokeDasharray="4" />
                  ))}
                  {pendingRect && mousePos && (
                    <rect x={Math.min(pendingRect.x1, mousePos.x)} y={Math.min(pendingRect.y1, mousePos.y)}
                      width={Math.abs(mousePos.x - pendingRect.x1)} height={Math.abs(mousePos.y - pendingRect.y1)}
                      fill="rgba(168,85,247,0.05)" stroke="#a855f7" strokeWidth="1" strokeDasharray="4" />
                  )}
                </svg>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ── Right: Order Panel ── */}
        <div className="lg:col-span-1 space-y-2.5">
          {/* Account stats */}
          <Card className="glass border-white/8">
            <CardContent className="p-3 space-y-1.5 text-xs">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Account Summary</p>
              {[
                { label: "Balance", value: wallet?.balance, color: "" },
                { label: "Equity", value: liveEquity, color: liveEquity !== null && liveEquity >= (wallet?.balance ?? 0) ? "text-emerald-400" : "text-red-400" },
                { label: "Used Margin", value: usedMargin, color: "text-amber-400" },
                { label: "Free Margin", value: freeMargin, color: freeMargin !== null && freeMargin > 0 ? "text-emerald-400" : "text-red-400" },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex justify-between items-center">
                  <span className="text-muted-foreground">{label}</span>
                  <span className={cn("font-mono font-bold", color)}>
                    {value !== null && value !== undefined ? `$${Math.abs(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* New Order */}
          <Card className="glass border-white/8">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center justify-between">
                New Order
                <span className={cn("text-[10px] px-1.5 py-0.5 rounded border",
                  accountType === "demo" ? "text-primary bg-primary/10 border-primary/20" : "text-amber-400 bg-amber-500/10 border-amber-500/20")}>
                  {accountType.toUpperCase()}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 pt-0">
              {/* BUY / SELL buttons */}
              <div className="grid grid-cols-2 gap-1.5">
                <button onClick={() => setTradeType("buy")}
                  className={cn("py-2.5 rounded-lg text-xs font-bold flex flex-col items-center gap-0.5 transition-all border",
                    tradeType === "buy" ? "bg-emerald-500 border-emerald-500 text-white shadow-lg shadow-emerald-500/30" : "border-white/10 text-muted-foreground hover:border-emerald-500/30 hover:text-emerald-400")}>
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>BUY</span>
                  <span className="text-[9px] font-mono opacity-70">{ask.toFixed(dp)}</span>
                </button>
                <button onClick={() => setTradeType("sell")}
                  className={cn("py-2.5 rounded-lg text-xs font-bold flex flex-col items-center gap-0.5 transition-all border",
                    tradeType === "sell" ? "bg-red-500 border-red-500 text-white shadow-lg shadow-red-500/30" : "border-white/10 text-muted-foreground hover:border-red-500/30 hover:text-red-400")}>
                  <TrendingDown className="w-3.5 h-3.5" />
                  <span>SELL</span>
                  <span className="text-[9px] font-mono opacity-70">{bid.toFixed(dp)}</span>
                </button>
              </div>

              {/* Volume */}
              <div>
                <Label className="text-[10px] text-muted-foreground flex justify-between mb-1">
                  <span>Volume (Lots)</span><span className="text-primary">Min: 0.01</span>
                </Label>
                <div className="flex gap-1">
                  <button onClick={() => setVolume((v) => Math.max(0.01, parseFloat(v || "0") - 0.01).toFixed(2))}
                    className="px-2 rounded-l border border-white/10 bg-white/5 text-sm hover:bg-white/10">−</button>
                  <Input type="number" value={volume} onChange={(e) => setVolume(e.target.value)} min="0.01" step="0.01"
                    className="flex-1 bg-secondary/40 border-white/10 h-8 text-sm text-center font-mono rounded-none" />
                  <button onClick={() => setVolume((v) => (parseFloat(v || "0") + 0.01).toFixed(2))}
                    className="px-2 rounded-r border border-white/10 bg-white/5 text-sm hover:bg-white/10">+</button>
                </div>
              </div>

              {/* Leverage */}
              <div>
                <Label className="text-[10px] text-muted-foreground mb-1 block">Leverage</Label>
                <div className="flex gap-1">
                  {["10","50","100","200","500"].map((l) => (
                    <button key={l} onClick={() => setLeverage(l)}
                      className={cn("flex-1 py-1 rounded text-[10px] font-semibold border transition-all",
                        leverage === l ? "bg-primary/20 border-primary/40 text-primary" : "bg-secondary/30 border-white/10 text-muted-foreground hover:border-white/20")}>
                      1:{l}
                    </button>
                  ))}
                </div>
              </div>

              {/* TP / SL */}
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <Label className="text-[10px] text-muted-foreground mb-0.5 block">Take Profit</Label>
                  <Input type="number" value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)}
                    placeholder={ask.toFixed(dp)} className="bg-secondary/40 border-white/10 h-7 text-[11px]" />
                </div>
                <div>
                  <Label className="text-[10px] text-muted-foreground mb-0.5 block">Stop Loss</Label>
                  <Input type="number" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)}
                    placeholder={bid.toFixed(dp)} className="bg-secondary/40 border-white/10 h-7 text-[11px]" />
                </div>
              </div>

              {/* Trade summary */}
              <div className="rounded-lg bg-secondary/30 p-2 space-y-1 text-[10px] border border-white/5">
                <div className="flex justify-between"><span className="text-muted-foreground">Leverage</span><span className="text-amber-400 font-bold">1:{lev}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Margin</span><span className="font-mono">{margin < 0.01 ? "< $0.01" : `$${margin.toFixed(2)}`}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Notional</span>
                  <span className="font-mono text-muted-foreground">{notional >= 1e6 ? `${(notional/1e6).toFixed(2)}M` : notional >= 1000 ? `${(notional/1000).toFixed(1)}K` : notional.toFixed(2)}</span>
                </div>
                {rrRatio && <div className="flex justify-between"><span className="text-muted-foreground">Risk:Reward</span><span className="font-bold text-primary">1:{rrRatio}</span></div>}
                {currentMkt && <div className="flex justify-between"><span className="text-muted-foreground">24h Range</span><span className="font-mono"><span className="text-emerald-400">{currentMkt.high24h.toFixed(dp)}</span> / <span className="text-red-400">{currentMkt.low24h.toFixed(dp)}</span></span></div>}
              </div>

              <Button onClick={handleTrade} disabled={placing || vol < 0.01}
                className={cn("w-full font-bold py-5", tradeType === "buy" ? "bg-emerald-500 hover:bg-emerald-600 text-white" : "bg-red-500 hover:bg-red-600 text-white")}>
                {placing ? "Placing…" : `${tradeType.toUpperCase()} ${vol}L · 1:${lev}`}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Open Positions ── */}
      <Card className="glass border-white/8">
        <CardHeader className="py-3 px-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            Open Positions
            <Badge variant="secondary" className="bg-primary/20 text-primary border-primary/30 text-[10px]">{positions.length}</Badge>
            <button onClick={loadPositions} className="ml-auto text-[10px] text-muted-foreground hover:text-foreground">↻ Refresh</button>
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0 pb-3">
          {positions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-muted-foreground border-b border-white/5 text-[10px]">
                    {["Symbol","Type","Vol","Open","Current","P&L","TP","SL","Action"].map((h) => (
                      <th key={h} className={cn("py-1.5 font-medium", h === "Action" || h === "P&L" ? "text-right" : "text-left pr-3")}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <AnimatePresence>
                    {positions.map((pos) => {
                      const cur   = prices[pos.symbol] ?? pos.openPrice;
                      const pnl   = pos.type === "buy" ? (cur - pos.openPrice) * pos.volume : (pos.openPrice - cur) * pos.volume;
                      const pnlCs = pnl * (CONTRACT_SIZES[pos.symbol] ?? 100000);
                      const sdp   = pos.symbol.includes("JPY") ? 3 : ["BTCUSD","ETHUSD","SPX500","NAS100"].includes(pos.symbol) ? 2 : 5;
                      return (
                        <motion.tr key={pos.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                          className="border-b border-white/5 hover:bg-white/2">
                          <td className="py-2 pr-3 font-bold">{pos.symbol}</td>
                          <td className="py-2 pr-3">
                            <Badge className={cn("text-[9px] px-1",
                              pos.type === "buy" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : "bg-red-500/20 text-red-400 border-red-500/30")}>
                              {pos.type.toUpperCase()}
                            </Badge>
                          </td>
                          <td className="py-2 pr-3 font-mono">{pos.volume}</td>
                          <td className="py-2 pr-3 font-mono text-muted-foreground">{pos.openPrice.toFixed(sdp)}</td>
                          <td className="py-2 pr-3 font-mono">
                            <motion.span key={cur} animate={{ color: cur >= pos.openPrice ? "#10b981" : "#ef4444" }}>
                              {cur.toFixed(sdp)}
                            </motion.span>
                          </td>
                          <td className={cn("py-2 pr-3 text-right font-mono font-bold", pnlCs >= 0 ? "text-emerald-400" : "text-red-400")}>
                            {pnlCs >= 0 ? "+" : ""}${pnlCs.toFixed(2)}
                          </td>
                          <td className="py-2 pr-3 font-mono text-muted-foreground text-[10px]">{pos.takeProfit?.toFixed(sdp) ?? "—"}</td>
                          <td className="py-2 pr-3 font-mono text-muted-foreground text-[10px]">{pos.stopLoss?.toFixed(sdp) ?? "—"}</td>
                          <td className="py-2 text-right">
                            <Button size="sm" variant="outline" onClick={() => handleClose(pos.id)} disabled={closing === pos.id}
                              className="border-white/10 hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400 text-[10px] h-6 px-2">
                              <X className="w-3 h-3 mr-0.5" />{closing === pos.id ? "…" : "Close"}
                            </Button>
                          </td>
                        </motion.tr>
                      );
                    })}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <TrendingUp className="w-8 h-8 mx-auto mb-2 opacity-20" />
              <p className="text-xs">No open positions — place a trade above</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
