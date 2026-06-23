import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence, useMotionValue } from "framer-motion";
import { useAppStore } from "@/store";
import { cn } from "@/lib/utils";
import {
  Send, X, Minimize2, Maximize2, Zap, TrendingUp, TrendingDown,
  Minus, Bot, User, GripVertical, AlertTriangle, Target,
  BarChart2, Mic, MicOff, RefreshCw, ChevronRight, ShieldAlert,
  Activity, Star, Flame,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useLivePrices } from "@/hooks/useLivePrices";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// ─── Indicator maths ──────────────────────────────────────────────────────────
function calcSMA(p: number[], n: number) {
  if (p.length < n) return p[p.length - 1] ?? 0;
  return p.slice(-n).reduce((a, b) => a + b, 0) / n;
}
function calcRSI(p: number[], n = 14): number {
  if (p.length < n + 1) return 50;
  const ch = p.slice(1).map((v, i) => v - p[i]);
  const rec = ch.slice(-n);
  const g = rec.filter((c) => c > 0).reduce((a, b) => a + b, 0) / n;
  const l = Math.abs(rec.filter((c) => c < 0).reduce((a, b) => a + b, 0)) / n;
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
function calcATR(prices: number[], n = 14): number {
  if (prices.length < 2) return 0;
  const trs = prices.slice(1).map((p, i) => Math.abs(p - prices[i]));
  return trs.slice(-n).reduce((a, b) => a + b, 0) / Math.min(n, trs.length);
}

// ─── Signal engine ─────────────────────────────────────────────────────────────
interface Opportunity {
  symbol: string;
  category: string;
  direction: "BUY" | "SELL" | "HOLD";
  confidence: number;
  risk: "Low" | "Medium" | "High";
  rsi: number;
  atr: number;
  suggestedSL: number;   // pips / pts
  suggestedTP: number;
  rr: number;            // risk:reward ratio
  reason: string;
  currentPrice: number;
}

function computeOpportunity(symbol: string, category: string, prices: number[]): Opportunity | null {
  if (prices.length < 25) return null;
  const price = prices[prices.length - 1];
  const fast = calcSMA(prices, 5);
  const slow = calcSMA(prices, 20);
  const rsi  = calcRSI(prices, 14);
  const atr  = calcATR(prices, 14);
  const cross = fast - slow;
  const crossPct = Math.abs(cross) / slow;

  let direction: "BUY" | "SELL" | "HOLD" = "HOLD";
  let confidence = 0.50;
  let reason = "Ranging market — no clear signal";

  if (rsi < 35 && cross > 0) {
    direction = "BUY"; confidence = 0.78 + crossPct * 8;
    reason = `RSI oversold (${rsi.toFixed(1)}) + bullish MA crossover`;
  } else if (rsi > 65 && cross < 0) {
    direction = "SELL"; confidence = 0.76 + crossPct * 8;
    reason = `RSI overbought (${rsi.toFixed(1)}) + bearish MA crossover`;
  } else if (cross > 0 && rsi < 60) {
    direction = "BUY"; confidence = 0.62 + crossPct * 6;
    reason = `Bullish momentum — fast MA above slow MA (RSI ${rsi.toFixed(1)})`;
  } else if (cross < 0 && rsi > 40) {
    direction = "SELL"; confidence = 0.60 + crossPct * 6;
    reason = `Bearish momentum — fast MA below slow MA (RSI ${rsi.toFixed(1)})`;
  } else if (rsi < 28) {
    direction = "BUY"; confidence = 0.66;
    reason = `Deeply oversold RSI (${rsi.toFixed(1)}) — reversal potential`;
  } else if (rsi > 72) {
    direction = "SELL"; confidence = 0.66;
    reason = `Deeply overbought RSI (${rsi.toFixed(1)}) — reversal potential`;
  }
  if (direction === "HOLD") return null;

  confidence = Math.min(0.97, confidence + Math.random() * 0.03);
  const atrPips  = atr * (symbol.includes("JPY") ? 100 : 10000);
  const slPips   = Math.round(atrPips * 1.5);
  const tpPips   = Math.round(slPips * (1.5 + Math.random()));
  const rr       = +(tpPips / slPips).toFixed(1);
  const risk: "Low" | "Medium" | "High" = confidence > 0.78 ? "Low" : confidence > 0.65 ? "Medium" : "High";

  return { symbol, category, direction, confidence, risk, rsi, atr, suggestedSL: slPips, suggestedTP: tpPips, rr, reason, currentPrice: price };
}

// ─── Market list ──────────────────────────────────────────────────────────────
const ALL_SYMBOLS = [
  { symbol: "EURUSD", cat: "forex" }, { symbol: "GBPUSD", cat: "forex" },
  { symbol: "USDJPY", cat: "forex" }, { symbol: "USDCHF", cat: "forex" },
  { symbol: "AUDUSD", cat: "forex" }, { symbol: "BTCUSD", cat: "crypto" },
  { symbol: "ETHUSD", cat: "crypto" }, { symbol: "SOLUSD", cat: "crypto" },
  { symbol: "XAUUSD", cat: "commodities" }, { symbol: "USOIL", cat: "commodities" },
  { symbol: "AAPL", cat: "stocks" }, { symbol: "TSLA", cat: "stocks" },
  { symbol: "NVDA", cat: "stocks" }, { symbol: "SPX500", cat: "indices" },
  { symbol: "NAS100", cat: "indices" },
];

interface Message { id: string; role: "user" | "assistant"; content: string; streaming?: boolean }
type Tab = "opportunities" | "scanner" | "chat" | "log";

const QUICK_PROMPTS = [
  "Best trade right now?", "Analyze EUR/USD", "What is my risk?",
  "Market sentiment", "BTC outlook", "Trading tips",
];

// ─── Saved position helper ────────────────────────────────────────────────────
function getSavedPos(): { x: number; y: number } {
  try {
    const s = localStorage.getItem("aria-pos");
    if (s) return JSON.parse(s);
  } catch { /* ignore */ }
  return { x: typeof window !== "undefined" ? window.innerWidth - 410 : 900, y: 80 };
}

// ─── Main component ───────────────────────────────────────────────────────────
export function TradingAI() {
  const { activeSymbol, setActiveSymbol, token, accountType, setAccountType } = useAppStore();

  // Draggable position
  const motionX = useMotionValue(getSavedPos().x);
  const motionY = useMotionValue(getSavedPos().y);

  const [isOpen, setIsOpen]           = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [tab, setTab]                 = useState<Tab>("opportunities");
  const [input, setInput]             = useState("");
  const [messages, setMessages]       = useState<Message[]>([]);
  const [isStreaming, setIsStreaming]  = useState(false);
  const [autoTrade, setAutoTrade]     = useState(false);
  const [activityLog, setActivityLog] = useState<string[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [scanning, setScanning]       = useState(false);

  // Per-symbol price history
  const [priceHistory, setPriceHistory] = useState<Record<string, number[]>>({});
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [selectedOpp, setSelectedOpp]   = useState<Opportunity | null>(null);
  const [confirmStep, setConfirmStep]   = useState<"idle" | "review" | "placing">("idle");
  const [tradeSize, setTradeSize]       = useState("0.01");
  const [tradeLeverage, setTradeLeverage] = useState("100");

  const bottomRef    = useRef<HTMLDivElement>(null);
  const autoRef      = useRef(autoTrade);
  autoRef.current    = autoTrade;
  const histRef      = useRef(priceHistory);
  histRef.current    = priceHistory;

  const allSymbols = ALL_SYMBOLS.map((s) => s.symbol);
  const { prices, ticks } = useLivePrices(allSymbols);

  // Accumulate price history
  useEffect(() => {
    const sym = Object.keys(prices);
    if (!sym.length) return;
    setPriceHistory((prev) => {
      const next = { ...prev };
      sym.forEach((s) => {
        const p = prices[s];
        if (p) next[s] = [...(next[s] ?? []), p].slice(-100);
      });
      return next;
    });
  }, [prices]);

  // Scan markets every 30s
  const runScan = useCallback(() => {
    setScanning(true);
    setTimeout(() => {
      const opps: Opportunity[] = [];
      ALL_SYMBOLS.forEach(({ symbol, cat }) => {
        const hist = histRef.current[symbol] ?? [];
        const opp = computeOpportunity(symbol, cat, hist);
        if (opp) opps.push(opp);
      });
      opps.sort((a, b) => b.confidence - a.confidence);
      setOpportunities(opps.slice(0, 8));
      setScanning(false);
    }, 400);
  }, []);

  useEffect(() => {
    const t = setInterval(runScan, 30000);
    return () => clearInterval(t);
  }, [runScan]);
  useEffect(() => { if (Object.keys(prices).length > 5) runScan(); }, [prices]); // eslint-disable-line

  // Auto-trade
  const executeTrade = useCallback(async (opp: Opportunity, size: string, leverage: string, acct: string) => {
    const log = (m: string) => setActivityLog((p) => [`${new Date().toLocaleTimeString()} ${m}`, ...p].slice(0, 30));
    try {
      const res = await fetch(`${BASE}/api/trades`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          symbol: opp.symbol, type: opp.direction.toLowerCase(),
          volume: parseFloat(size), accountType: acct, leverage: parseInt(leverage),
        }),
      });
      if (res.ok) {
        log(`✅ ${opp.direction} ${size}L ${opp.symbol} [${acct.toUpperCase()}] placed`);
        return true;
      } else {
        const err = await res.json();
        log(`❌ ${opp.symbol}: ${err.error ?? "Failed"}`);
      }
    } catch { log(`❌ Network error for ${opp.symbol}`); }
    return false;
  }, [token]);

  useEffect(() => {
    if (!autoTrade) return;
    const interval = setInterval(async () => {
      if (!autoRef.current) return;
      const top = opportunities[0];
      if (top && top.confidence >= 0.72) {
        await executeTrade(top, "0.01", "100", accountType);
      }
    }, 20000);
    return () => clearInterval(interval);
  }, [autoTrade, opportunities, accountType, executeTrade]);

  // Chat
  const sendMessage = async (text: string) => {
    if (!text.trim() || isStreaming) return;
    const userMsg: Message = { id: Date.now().toString(), role: "user", content: text.trim() };
    const aId = (Date.now() + 1).toString();
    setMessages((p) => [...p, userMsg, { id: aId, role: "assistant", content: "", streaming: true }]);
    setInput(""); setIsStreaming(true);
    try {
      const hist = [...messages, userMsg].map((m) => ({ role: m.role, content: m.content }));
      const resp = await fetch(`${BASE}/api/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ messages: hist, symbol: activeSymbol }),
      });
      if (!resp.body) throw new Error("No body");
      const reader = resp.body.getReader(); const dec = new TextDecoder(); let full = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const line of dec.decode(value, { stream: true }).split("\n")) {
          if (!line.startsWith("data: ")) continue;
          try {
            const p = JSON.parse(line.slice(6));
            if (p.done) break;
            if (p.content) { full += p.content; setMessages((prev) => prev.map((m) => m.id === aId ? { ...m, content: full } : m)); }
          } catch { /* skip */ }
        }
      }
      setMessages((p) => p.map((m) => m.id === aId ? { ...m, streaming: false } : m));
    } catch {
      setMessages((p) => p.map((m) => m.id === aId ? { ...m, content: "⚠️ ARIA is recalibrating…", streaming: false } : m));
    } finally { setIsStreaming(false); }
  };

  // Voice input
  const startVoice = () => {
    const SR = (window as any).webkitSpeechRecognition ?? (window as any).SpeechRecognition;
    if (!SR) return;
    setIsListening(true);
    const r = new SR(); r.lang = "en-US"; r.interimResults = false;
    r.onresult = (e: any) => { const t = e.results[0][0].transcript; setInput(t); setTab("chat"); };
    r.onend = () => setIsListening(false);
    r.start();
  };

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  // Current symbol signal
  const currentSignal = useMemo(() =>
    computeOpportunity(activeSymbol, "–", priceHistory[activeSymbol] ?? []),
    [activeSymbol, priceHistory]
  );

  const confColor = (c: number) => c >= 0.75 ? "text-emerald-400" : c >= 0.62 ? "text-amber-400" : "text-red-400";
  const dirColor  = (d: string) => d === "BUY" ? "text-emerald-400" : d === "SELL" ? "text-red-400" : "text-yellow-400";
  const riskBg    = (r: string) => r === "Low" ? "bg-emerald-500/20 text-emerald-400" : r === "Medium" ? "bg-amber-500/20 text-amber-400" : "bg-red-500/20 text-red-400";

  const TABS: { id: Tab; label: string; Icon: any }[] = [
    { id: "opportunities", label: "Signals", Icon: Flame },
    { id: "scanner", label: "Scanner", Icon: BarChart2 },
    { id: "chat", label: "Chat", Icon: Bot },
    { id: "log", label: "Log", Icon: Activity },
  ];

  return (
    <>
      {/* ── Floating Launcher ── */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => { setIsOpen(true); setIsMinimized(false); }}
            className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-gradient-to-br from-primary to-cyan-400 shadow-[0_0_30px_hsl(180_85%_45%/0.6)] flex items-center justify-center"
          >
            <Zap className="w-6 h-6 text-black" />
            {autoTrade && (
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-emerald-400 rounded-full border-2 border-background animate-ping" />
            )}
            {opportunities.length > 0 && !autoTrade && (
              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-amber-500 rounded-full border-2 border-background text-[9px] font-bold flex items-center justify-center text-black">
                {opportunities.length}
              </span>
            )}
          </motion.button>
        )}
      </AnimatePresence>

      {/* ── Draggable Panel ── */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            drag
            dragMomentum={false}
            dragElastic={0}
            style={{ x: motionX, y: motionY, position: "fixed", zIndex: 9999, top: 0, left: 0, background: "hsl(222,47%,7%)" } as any}
            onDragEnd={() => {
              localStorage.setItem("aria-pos", JSON.stringify({ x: motionX.get(), y: motionY.get() }));
            }}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 340, damping: 32 }}
            className="w-[390px] rounded-2xl overflow-hidden border border-primary/30 shadow-[0_0_60px_hsl(180_85%_45%/0.25)] select-none"
          >
            {/* ── Header ── */}
            <div className="flex items-center gap-2 px-3 py-2.5 border-b border-white/10 bg-gradient-to-r from-primary/12 to-transparent cursor-grab active:cursor-grabbing">
              <GripVertical className="w-4 h-4 text-muted-foreground/50 shrink-0" />
              <div className="relative mr-0.5">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-cyan-400 flex items-center justify-center">
                  <Zap className="w-4 h-4 text-black" />
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full border border-background" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-bold">ARIA</span>
                  {autoTrade && <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-[9px] px-1 py-0 h-4">AUTO</Badge>}
                  {currentSignal && (
                    <span className={cn("text-[10px] font-bold", dirColor(currentSignal.direction))}>
                      {currentSignal.direction} {(currentSignal.confidence * 100).toFixed(0)}%
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground leading-none">AI Trading Assistant · {activeSymbol}</p>
              </div>
              <button onClick={() => setIsMinimized(!isMinimized)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/5 transition-colors">
                {isMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
              </button>
              <button onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <AnimatePresence>
              {!isMinimized && (
                <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
                  {/* ── Tab bar ── */}
                  <div className="flex border-b border-white/8">
                    {TABS.map(({ id, label, Icon }) => (
                      <button key={id} onClick={() => setTab(id)}
                        className={cn("flex-1 py-2 text-[11px] font-medium transition-colors flex items-center justify-center gap-1",
                          tab === id ? "text-primary border-b-2 border-primary bg-primary/5" : "text-muted-foreground hover:text-foreground")}>
                        <Icon className="w-3 h-3" />{label}
                      </button>
                    ))}
                  </div>

                  {/* ── Opportunities Tab ── */}
                  {tab === "opportunities" && (
                    <div className="max-h-[480px] overflow-y-auto custom-scrollbar">
                      {/* Scan button */}
                      <div className="flex items-center justify-between px-3 pt-3 pb-1">
                        <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Top Signals</p>
                        <button onClick={runScan} disabled={scanning}
                          className="flex items-center gap-1 text-[10px] text-primary hover:text-primary/80 transition-colors disabled:opacity-50">
                          <RefreshCw className={cn("w-3 h-3", scanning && "animate-spin")} /> Refresh
                        </button>
                      </div>

                      {/* Confirm trade flow */}
                      <AnimatePresence>
                        {confirmStep !== "idle" && selectedOpp && (
                          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                            className="mx-3 mb-3 rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-3">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-bold">Confirm Trade</p>
                              <button onClick={() => { setConfirmStep("idle"); setSelectedOpp(null); }}
                                className="text-muted-foreground hover:text-foreground"><X className="w-3.5 h-3.5" /></button>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <p className="text-muted-foreground mb-1">Symbol</p>
                                <p className="font-bold">{selectedOpp.symbol}</p>
                              </div>
                              <div>
                                <p className="text-muted-foreground mb-1">Direction</p>
                                <p className={cn("font-bold", dirColor(selectedOpp.direction))}>{selectedOpp.direction}</p>
                              </div>
                              <div>
                                <p className="text-muted-foreground mb-1">Lot Size</p>
                                <input value={tradeSize} onChange={(e) => setTradeSize(e.target.value)} type="number" min="0.01" step="0.01"
                                  className="w-full bg-white/5 border border-white/10 rounded px-2 py-1 text-xs font-mono focus:outline-none focus:border-primary/50" />
                              </div>
                              <div>
                                <p className="text-muted-foreground mb-1">Account</p>
                                <div className="flex gap-1">
                                  {(["demo","real"] as const).map((a) => (
                                    <button key={a} onClick={() => setAccountType(a)}
                                      className={cn("flex-1 rounded py-0.5 text-[10px] font-semibold border transition-all",
                                        accountType === a ? "bg-primary/20 border-primary/40 text-primary" : "border-white/10 text-muted-foreground")}>
                                      {a.toUpperCase()}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                            <div className="rounded-lg bg-white/5 border border-white/8 p-2 space-y-1 text-[10px]">
                              <div className="flex justify-between"><span className="text-muted-foreground">Entry Price</span><span className="font-mono">{selectedOpp.currentPrice.toFixed(5)}</span></div>
                              <div className="flex justify-between"><span className="text-muted-foreground">Suggested SL</span><span className="text-red-400 font-mono">{selectedOpp.suggestedSL} pips</span></div>
                              <div className="flex justify-between"><span className="text-muted-foreground">Suggested TP</span><span className="text-emerald-400 font-mono">{selectedOpp.suggestedTP} pips</span></div>
                              <div className="flex justify-between"><span className="text-muted-foreground">Risk:Reward</span><span className="font-bold">1:{selectedOpp.rr}</span></div>
                              <div className="flex justify-between"><span className="text-muted-foreground">Confidence</span><span className={confColor(selectedOpp.confidence)}>{(selectedOpp.confidence*100).toFixed(0)}%</span></div>
                            </div>
                            <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 flex gap-2 items-start">
                              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                              <p className="text-[10px] text-amber-400/80">Trading involves risk. ARIA cannot guarantee profits. Only trade what you can afford to lose.</p>
                            </div>
                            <Button onClick={async () => {
                              setConfirmStep("placing");
                              const ok = await executeTrade(selectedOpp, tradeSize, tradeLeverage, accountType);
                              if (ok) { setActiveSymbol(selectedOpp.symbol); }
                              setConfirmStep("idle"); setSelectedOpp(null);
                            }} disabled={confirmStep === "placing"}
                              className={cn("w-full font-bold", selectedOpp.direction === "BUY" ? "bg-emerald-500 hover:bg-emerald-600" : "bg-red-500 hover:bg-red-600")}>
                              {confirmStep === "placing" ? "Placing…" : `Confirm ${selectedOpp.direction} ${tradeSize}L ${selectedOpp.symbol}`}
                            </Button>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div className="px-3 pb-3 space-y-2">
                        {scanning ? (
                          <div className="text-center py-8"><div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-2" /><p className="text-xs text-muted-foreground">Scanning markets…</p></div>
                        ) : opportunities.length === 0 ? (
                          <div className="text-center py-8 text-muted-foreground"><Activity className="w-8 h-8 mx-auto mb-2 opacity-20" /><p className="text-xs">Collecting data… Signals appear after ~30s</p></div>
                        ) : opportunities.map((opp, i) => (
                          <motion.div key={opp.symbol} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}
                            className={cn("rounded-xl border p-2.5 cursor-pointer transition-all hover:border-primary/40 hover:bg-white/3",
                              opp.direction === "BUY" ? "border-emerald-500/20 bg-emerald-500/5" : "border-red-500/20 bg-red-500/5")}
                            onClick={() => {
                              if (confirmStep === "idle") { setSelectedOpp(opp); setConfirmStep("review"); }
                            }}>
                            <div className="flex items-start justify-between mb-1.5">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-black">{opp.symbol}</span>
                                  {i === 0 && <Star className="w-3 h-3 text-amber-400 fill-amber-400" />}
                                  <Badge variant="outline" className="text-[9px] h-3.5 px-1 border-white/10 capitalize">{opp.category}</Badge>
                                </div>
                                <p className={cn("text-[10px] font-bold", dirColor(opp.direction))}>
                                  {opp.direction === "BUY" ? "▲" : "▼"} {opp.direction}
                                </p>
                              </div>
                              <div className="text-right">
                                <div className={cn("text-sm font-black", confColor(opp.confidence))}>{(opp.confidence * 100).toFixed(0)}%</div>
                                <div className="text-[9px] text-muted-foreground">confidence</div>
                              </div>
                            </div>
                            <p className="text-[10px] text-muted-foreground mb-2 leading-relaxed line-clamp-1">{opp.reason}</p>
                            <div className="flex items-center gap-3 text-[10px]">
                              <span className={cn("px-1.5 py-0.5 rounded font-medium", riskBg(opp.risk))}>{opp.risk} Risk</span>
                              <span className="text-muted-foreground">SL: <span className="text-red-400">{opp.suggestedSL}p</span></span>
                              <span className="text-muted-foreground">TP: <span className="text-emerald-400">{opp.suggestedTP}p</span></span>
                              <span className="text-muted-foreground">R:R <span className="font-bold text-foreground">1:{opp.rr}</span></span>
                              <ChevronRight className="w-3 h-3 text-muted-foreground ml-auto" />
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* ── Scanner / Dashboard Tab ── */}
                  {tab === "scanner" && (
                    <div className="p-3 space-y-3 max-h-[480px] overflow-y-auto custom-scrollbar">
                      <div className="grid grid-cols-3 gap-2">
                        {["Bullish", "Bearish", "Neutral"].map((s, i) => {
                          const count = [
                            opportunities.filter((o) => o.direction === "BUY").length,
                            opportunities.filter((o) => o.direction === "SELL").length,
                            ALL_SYMBOLS.length - opportunities.length,
                          ][i];
                          const colors = ["emerald", "red", "yellow"];
                          return (
                            <div key={s} className={`rounded-xl border bg-${colors[i]}-500/5 border-${colors[i]}-500/20 p-2 text-center`}>
                              <div className={`text-lg font-black text-${colors[i]}-400`}>{count}</div>
                              <div className="text-[10px] text-muted-foreground">{s}</div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Volatility alerts */}
                      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-2.5 space-y-1.5">
                        <p className="text-[11px] font-semibold flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-amber-400" />Volatility Alerts</p>
                        {ALL_SYMBOLS.filter((s) => (priceHistory[s.symbol]?.length ?? 0) > 10)
                          .map(({ symbol }) => {
                            const hist = priceHistory[symbol] ?? [];
                            const atr = calcATR(hist);
                            const vol = atr / (hist[hist.length - 1] ?? 1) * 100;
                            return vol > 0.15 ? { symbol, vol } : null;
                          }).filter(Boolean).slice(0, 4).map((item: any) => (
                          <div key={item.symbol} className="flex items-center justify-between text-[10px]">
                            <span className="font-mono font-semibold">{item.symbol}</span>
                            <span className="text-amber-400">⚡ High ({item.vol.toFixed(2)}%)</span>
                          </div>
                        ))}
                        {!ALL_SYMBOLS.some((s) => (priceHistory[s.symbol]?.length ?? 0) > 10) && (
                          <p className="text-[10px] text-muted-foreground">Collecting data…</p>
                        )}
                      </div>

                      {/* Auto-trade */}
                      <div className="rounded-xl bg-white/4 border border-white/10 p-2.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <Label className="text-xs font-semibold cursor-pointer">Auto-Trade Mode</Label>
                            <p className="text-[10px] text-muted-foreground">ARIA trades top signal every 20s</p>
                          </div>
                          <Switch checked={autoTrade} onCheckedChange={(v) => {
                            setAutoTrade(v);
                            setActivityLog((p) => [`${new Date().toLocaleTimeString()} Auto-trade ${v ? "ENABLED" : "DISABLED"}`, ...p].slice(0, 30));
                          }} className="data-[state=checked]:bg-primary" />
                        </div>
                        {autoTrade && (
                          <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2 py-1.5">
                            <p className="text-[10px] text-emerald-400 animate-pulse">● Auto-trade active — min. 72% confidence threshold</p>
                          </div>
                        )}
                      </div>

                      {/* Economic events simulation */}
                      <div className="rounded-xl border border-white/10 p-2.5 space-y-1.5">
                        <p className="text-[11px] font-semibold flex items-center gap-1.5"><Target className="w-3.5 h-3.5 text-primary" />Today's Key Events</p>
                        {[
                          { time: "14:30", event: "US CPI Release", impact: "High" },
                          { time: "15:00", event: "Fed Chair Speech", impact: "High" },
                          { time: "16:30", event: "EUR Retail Sales", impact: "Medium" },
                        ].map((e) => (
                          <div key={e.event} className="flex items-center gap-2 text-[10px]">
                            <span className="text-muted-foreground font-mono w-10">{e.time}</span>
                            <span className="flex-1">{e.event}</span>
                            <span className={cn("px-1.5 py-0.5 rounded text-[9px] font-semibold",
                              e.impact === "High" ? "bg-red-500/20 text-red-400" : "bg-amber-500/20 text-amber-400")}>{e.impact}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* ── Chat Tab ── */}
                  {tab === "chat" && (
                    <>
                      <div className="h-[300px] overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
                        {messages.length === 0 && (
                          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-6">
                            <div className="w-12 h-12 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto mb-2">
                              <Bot className="w-5 h-5 text-primary" />
                            </div>
                            <p className="text-xs font-semibold">ARIA is online</p>
                            <p className="text-[10px] text-muted-foreground mt-1">Your AI co-pilot for <span className="text-primary">{activeSymbol}</span></p>
                          </motion.div>
                        )}
                        {messages.map((msg) => (
                          <motion.div key={msg.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                            className={cn("flex gap-1.5", msg.role === "user" ? "justify-end" : "justify-start")}>
                            {msg.role === "assistant" && (
                              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-primary to-cyan-400 flex items-center justify-center shrink-0 mt-1">
                                <Bot className="w-3 h-3 text-black" />
                              </div>
                            )}
                            <div className={cn("max-w-[83%] rounded-xl px-3 py-2 text-xs leading-relaxed",
                              msg.role === "user" ? "bg-primary/20 border border-primary/30" : "bg-white/5 border border-white/8")}>
                              {msg.content || (msg.streaming && (
                                <span className="flex gap-1 py-0.5">
                                  {[0,1,2].map((i) => (
                                    <motion.span key={i} className="w-1.5 h-1.5 bg-primary rounded-full"
                                      animate={{ y: [0,-4,0] }} transition={{ duration: 0.6, delay: i*0.15, repeat: Infinity }} />
                                  ))}
                                </span>
                              ))}
                            </div>
                            {msg.role === "user" && (
                              <div className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center shrink-0 mt-1">
                                <User className="w-3 h-3" />
                              </div>
                            )}
                          </motion.div>
                        ))}
                        <div ref={bottomRef} />
                      </div>
                      {messages.length === 0 && (
                        <div className="px-3 pb-2 flex flex-wrap gap-1">
                          {QUICK_PROMPTS.map((p) => (
                            <button key={p} onClick={() => sendMessage(p)}
                              className="text-[10px] px-2 py-1 rounded-full border border-primary/20 bg-primary/5 text-primary hover:bg-primary/15 transition-colors">
                              {p}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex gap-1.5 p-2.5 border-t border-white/8">
                        <button onClick={startVoice} disabled={isListening}
                          className={cn("p-1.5 rounded-lg border transition-colors shrink-0",
                            isListening ? "bg-red-500/20 border-red-500/30 text-red-400 animate-pulse" : "border-white/10 text-muted-foreground hover:text-foreground hover:bg-white/5")}>
                          {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        </button>
                        <Input value={input} onChange={(e) => setInput(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && sendMessage(input)}
                          placeholder={`Ask about ${activeSymbol}…`} disabled={isStreaming}
                          className="flex-1 h-8 text-xs bg-white/5 border-white/10 focus-visible:ring-primary/30" />
                        <Button size="sm" onClick={() => sendMessage(input)} disabled={isStreaming || !input.trim()}
                          className="h-8 w-8 p-0 bg-primary hover:bg-primary/90 text-black shrink-0">
                          <Send className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </>
                  )}

                  {/* ── Activity Log Tab ── */}
                  {tab === "log" && (
                    <div className="p-3 space-y-2 max-h-[420px] overflow-y-auto custom-scrollbar">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Activity Log</p>
                        <button onClick={() => setActivityLog([])} className="text-[10px] text-muted-foreground hover:text-foreground">Clear</button>
                      </div>
                      {activityLog.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground"><Activity className="w-8 h-8 mx-auto mb-2 opacity-20" /><p className="text-xs">No activity yet</p></div>
                      ) : activityLog.map((log, i) => (
                        <div key={i} className="text-[10px] font-mono text-muted-foreground border-b border-white/5 pb-1.5">{log}</div>
                      ))}
                    </div>
                  )}

                  {/* Risk disclaimer */}
                  <div className="px-3 py-1.5 border-t border-white/8 flex items-center gap-1.5">
                    <ShieldAlert className="w-3 h-3 text-muted-foreground/50 shrink-0" />
                    <p className="text-[9px] text-muted-foreground/50">Trading involves significant risk. ARIA signals are not financial advice.</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
