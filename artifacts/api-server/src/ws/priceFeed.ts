import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";
import { logger } from "../lib/logger";

// ─── Instrument config ─────────────────────────────────────────────────────────
interface Instrument {
  basePrice: number;
  sigma: number;    // annualised volatility
  drift: number;    // per-tick base drift
  dp: number;       // decimal places for display
  spread: number;   // normal bid-ask spread
  pip: number;      // smallest price unit (1 pip)
  tickSize: number; // minimum price move (usually 1 pip, sometimes 0.1 pip)
}

const INSTRUMENTS: Record<string, Instrument> = {
  // Forex — pip = 0.0001, JPY pairs = 0.01
  EURUSD: { basePrice: 1.08542, sigma: 0.065, drift: 0.000002, dp: 5, spread: 0.00012, pip: 0.0001, tickSize: 0.00001 },
  GBPUSD: { basePrice: 1.27831, sigma: 0.075, drift: 0.000003, dp: 5, spread: 0.00015, pip: 0.0001, tickSize: 0.00001 },
  USDJPY: { basePrice: 149.823, sigma: 0.070, drift: 0.000001, dp: 3, spread: 0.012,   pip: 0.01,   tickSize: 0.001  },
  USDCHF: { basePrice: 0.90123, sigma: 0.060, drift: 0.000001, dp: 5, spread: 0.00011, pip: 0.0001, tickSize: 0.00001 },
  AUDUSD: { basePrice: 0.64523, sigma: 0.080, drift: 0.000002, dp: 5, spread: 0.00013, pip: 0.0001, tickSize: 0.00001 },
  USDCAD: { basePrice: 1.36421, sigma: 0.060, drift: 0.000001, dp: 5, spread: 0.00013, pip: 0.0001, tickSize: 0.00001 },
  // Crypto — larger moves, tighter pip
  BTCUSD: { basePrice: 67432.5, sigma: 0.60,  drift: 0.00001,  dp: 1, spread: 8.0,    pip: 1.0,    tickSize: 0.1    },
  ETHUSD: { basePrice: 3241.8,  sigma: 0.70,  drift: 0.00001,  dp: 2, spread: 0.45,   pip: 0.1,    tickSize: 0.01   },
  XRPUSD: { basePrice: 0.5432,  sigma: 0.80,  drift: 0.00001,  dp: 4, spread: 0.0004, pip: 0.0001, tickSize: 0.00001 },
  SOLUSD:  { basePrice: 178.32,  sigma: 0.75,  drift: 0.00001,  dp: 3, spread: 0.05,   pip: 0.01,   tickSize: 0.001  },
  ADAUSD:  { basePrice: 0.4523,  sigma: 0.75,  drift: 0.00001,  dp: 4, spread: 0.0003, pip: 0.0001, tickSize: 0.00001 },
  // Commodities
  XAUUSD:  { basePrice: 2318.4,  sigma: 0.12,  drift: 0.000005, dp: 2, spread: 0.18,   pip: 0.1,    tickSize: 0.01   },
  XAGUSD:  { basePrice: 27.432,  sigma: 0.18,  drift: 0.000004, dp: 3, spread: 0.025,  pip: 0.01,   tickSize: 0.001  },
  USOIL:   { basePrice: 78.43,   sigma: 0.30,  drift: 0.000003, dp: 2, spread: 0.03,   pip: 0.01,   tickSize: 0.01   },
  // Stocks
  AAPL:    { basePrice: 189.45,  sigma: 0.22,  drift: 0.000008, dp: 2, spread: 0.02,   pip: 0.01,   tickSize: 0.01   },
  TSLA:    { basePrice: 248.12,  sigma: 0.45,  drift: 0.000005, dp: 2, spread: 0.05,   pip: 0.01,   tickSize: 0.01   },
  NVDA:    { basePrice: 875.30,  sigma: 0.40,  drift: 0.00001,  dp: 2, spread: 0.10,   pip: 0.01,   tickSize: 0.01   },
  MSFT:    { basePrice: 415.23,  sigma: 0.20,  drift: 0.000008, dp: 2, spread: 0.03,   pip: 0.01,   tickSize: 0.01   },
  AMZN:    { basePrice: 185.67,  sigma: 0.25,  drift: 0.000008, dp: 2, spread: 0.03,   pip: 0.01,   tickSize: 0.01   },
  // Indices — move in full points
  SPX500:  { basePrice: 5280.6,  sigma: 0.15,  drift: 0.000006, dp: 1, spread: 0.25,   pip: 0.25,   tickSize: 0.1    },
  NAS100:  { basePrice: 18432.5, sigma: 0.18,  drift: 0.000007, dp: 1, spread: 0.50,   pip: 0.5,    tickSize: 0.1    },
};

// ─── Market phase ──────────────────────────────────────────────────────────────
type Phase = "bull" | "bear" | "range";
interface PhaseState {
  phase: Phase;
  remaining: number;
  driftMultiplier: number;
  volatilityMult: number;
}

const phases = new Map<string, PhaseState>();

function newPhase(): PhaseState {
  const r = Math.random();
  const phase: Phase = r < 0.40 ? "bull" : r < 0.68 ? "bear" : "range";
  return {
    phase,
    driftMultiplier: phase === "bull" ? 3.5 : phase === "bear" ? -2.5 : 0.3,
    volatilityMult:  phase === "range" ? 0.6 : 1.0 + Math.random() * 0.5,
    // 30–90 seconds of ticks at 250ms = 120–360 ticks
    remaining: Math.floor(120 + Math.random() * 240),
  };
}

function getPhase(symbol: string): PhaseState {
  if (!phases.has(symbol)) phases.set(symbol, newPhase());
  return phases.get(symbol)!;
}

// ─── Price state (per symbol) ──────────────────────────────────────────────────
interface PriceState {
  price: number;
  open: number;
  high: number;
  low: number;
  time: number;         // current 1-minute candle start (seconds)
  volume: number;
  prevClose: number;

  // Momentum / burst state
  momentum: number;     // AR(1) autocorrelated log-return carry-over
  burstTicks: number;   // ticks remaining in current burst (0 = none)
  burstDir: number;     // +1 up, -1 down
  burstPips: number;    // pips per burst tick
  nextBurstIn: number;  // ticks until next burst trigger
  spreadMult: number;   // current spread multiplier (widens during volatility)
}

const priceStates = new Map<string, PriceState>();
const subscribers = new Map<string, Set<WebSocket>>();

export const LIVE_PRICES: Record<string, number> = {};

function q(value: number, tickSize: number, dp: number): number {
  return +( Math.round(value / tickSize) * tickSize ).toFixed(dp);
}

function randn(): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function getOrInit(symbol: string): PriceState {
  if (!priceStates.has(symbol)) {
    const inst = INSTRUMENTS[symbol];
    const base = inst?.basePrice ?? 1.0;
    const candleStart = Math.floor(Date.now() / 1000 / 60) * 60;
    priceStates.set(symbol, {
      price: base, open: base, high: base, low: base,
      time: candleStart, volume: 0, prevClose: base,
      momentum: 0, burstTicks: 0, burstDir: 1, burstPips: 2,
      nextBurstIn: Math.floor(8 + Math.random() * 24),
      spreadMult: 1.0,
    });
    LIVE_PRICES[symbol] = base;
  }
  return priceStates.get(symbol)!;
}

// ─── Main tick engine ──────────────────────────────────────────────────────────
const TICK_MS    = 250;                                  // 4 ticks / second
const DT_YEAR    = TICK_MS / 1000 / (252 * 24 * 3600);  // fraction of trading year per tick

function tickPrice(symbol: string): { tick: object; candle: object } {
  const inst  = INSTRUMENTS[symbol] ?? { basePrice: 1, sigma: 0.2, drift: 0.000005, dp: 5, spread: 0.0001, pip: 0.0001, tickSize: 0.00001 };
  const state = getOrInit(symbol);
  const ps    = getPhase(symbol);

  // ── Phase update ──
  ps.remaining--;
  if (ps.remaining <= 0) phases.set(symbol, newPhase());

  // ── Decide move for this tick ──
  let pipMove: number;

  if (state.burstTicks > 0) {
    // ── Burst mode: consecutive pip movement in same direction ──
    state.burstTicks--;
    // Each burst tick moves burstPips ± small noise
    const noise = (Math.random() < 0.3 ? 1 : 0) * Math.floor(Math.random() * 2);
    pipMove = state.burstDir * (state.burstPips + noise);
    state.spreadMult = Math.min(3.0, state.spreadMult + 0.15); // spread widens during burst
    // Carry momentum forward from burst
    state.momentum = state.burstDir * Math.abs(randn()) * 0.3;
  } else {
    // ── Countdown to next burst ──
    state.nextBurstIn--;
    if (state.nextBurstIn <= 0) {
      // Fire a new burst
      const bullBias = ps.phase === "bull" ? 0.62 : ps.phase === "bear" ? 0.38 : 0.50;
      state.burstDir   = Math.random() < bullBias ? 1 : -1;
      state.burstPips  = Math.floor(2 + Math.random() * 12 * ps.volatilityMult); // 2–14 pips per tick
      state.burstTicks = Math.floor(2 + Math.random() * 9);                      // 2–10 ticks
      state.nextBurstIn = Math.floor(6 + Math.random() * 28);                    // 1.5–7s until next
      // First tick of burst
      pipMove = state.burstDir * state.burstPips;
      state.spreadMult = Math.min(3.0, state.spreadMult + 0.2);
    } else {
      // ── Quiet tick: small GBM with momentum carry-over ──
      const mu        = inst.drift * ps.driftMultiplier;
      const vol       = inst.sigma * ps.volatilityMult;
      const gbm       = (mu - 0.5 * vol * vol) * DT_YEAR + vol * Math.sqrt(DT_YEAR) * randn();
      // AR(1) momentum — makes moves persist briefly (φ = 0.35)
      state.momentum  = 0.35 * state.momentum + 0.65 * gbm;

      // Convert log-return to pip count and quantize
      const rawPips   = (state.price * (Math.exp(state.momentum) - 1)) / inst.pip;
      // Clamp to 0–3 pips in quiet mode, always move at least 0 (can stay flat)
      const absPips   = Math.min(3, Math.abs(rawPips));
      const dir       = rawPips >= 0 ? 1 : -1;
      // 35% chance of flat tick (no movement) — real markets pause often
      pipMove = Math.random() < 0.35 ? 0 : dir * Math.max(1, Math.round(absPips));
      // Spread slowly normalises
      state.spreadMult = Math.max(1.0, state.spreadMult * 0.92);
    }

    // ── Rare news spike: sudden 10–40 pip move (0.4% chance / tick) ──
    if (Math.random() < 0.004) {
      const spikeDir  = Math.random() < 0.5 ? 1 : -1;
      const spikePips = Math.floor(10 + Math.random() * 30 * ps.volatilityMult);
      pipMove  += spikeDir * spikePips;
      state.spreadMult = Math.min(5.0, state.spreadMult + 1.5);
      state.momentum   = spikeDir * 0.6; // leave momentum from spike
    }
  }

  // ── Apply the pip move ──
  const newPrice  = state.price + pipMove * inst.pip;
  state.price     = q(newPrice, inst.tickSize, inst.dp);

  // Floor & ceiling guard
  const floor   = inst.basePrice * 0.30;
  const ceiling = inst.basePrice * 3.50;
  if (state.price < floor)   { state.price = q(floor * (1 + Math.random() * 0.002), inst.tickSize, inst.dp); state.momentum = 0.3; }
  if (state.price > ceiling) { state.price = q(ceiling * (1 - Math.random() * 0.002), inst.tickSize, inst.dp); state.momentum = -0.3; }

  LIVE_PRICES[symbol] = state.price;

  // ── Candle management (1-minute buckets) ──
  const nowSec      = Math.floor(Date.now() / 1000);
  const candleStart = Math.floor(nowSec / 60) * 60;

  if (candleStart > state.time) {
    // Roll to new candle
    state.prevClose = state.price;
    state.open = state.price;
    state.high = state.price;
    state.low  = state.price;
    state.time = candleStart;
    state.volume = 0;
  } else {
    state.high = Math.max(state.high, state.price);
    state.low  = Math.min(state.low,  state.price);
  }

  // Volume: spike when price moves a lot
  const pipMoved   = Math.abs(pipMove);
  const baseVolume = Math.floor(50 + Math.random() * 200);
  const burstBonus = state.burstTicks > 0 ? Math.floor(pipMoved * 80) : 0;
  state.volume += baseVolume + burstBonus;

  // ── Dynamic spread (widens during volatility) ──
  const halfSpread = (inst.spread * state.spreadMult) / 2;
  const bid = q(Math.max(state.price - halfSpread, 0.0001), inst.tickSize, inst.dp);
  const ask = q(state.price + halfSpread, inst.tickSize, inst.dp);

  return {
    tick: {
      type: "tick", symbol,
      price: state.price, bid, ask,
      time: nowSec,
      phase: ps.phase,
      pip: pipMove,             // how many pips this tick moved
      burst: state.burstTicks > 0,
    },
    candle: {
      type: "candle", symbol,
      candle: {
        time: state.time,
        open:   state.open,
        high:   state.high,
        low:    state.low,
        close:  state.price,
        volume: state.volume,
      },
    },
  };
}

// ─── WebSocket server ──────────────────────────────────────────────────────────
export function initWebSocketServer(server: Server): void {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", (ws: WebSocket) => {
    const subSymbols = new Set<string>();

    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === "subscribe" && msg.symbol) {
          const sym = (msg.symbol as string).toUpperCase();
          subSymbols.add(sym);
          if (!subscribers.has(sym)) subscribers.set(sym, new Set());
          subscribers.get(sym)!.add(ws);
          // Send current price immediately
          const state = getOrInit(sym);
          const inst  = INSTRUMENTS[sym];
          ws.send(JSON.stringify({
            type: "tick", symbol: sym,
            price: state.price,
            bid:   state.price,
            ask:   state.price,
            time:  Math.floor(Date.now() / 1000),
            phase: getPhase(sym).phase,
            pip: 0, burst: false,
          }));
          ws.send(JSON.stringify({
            type: "candle", symbol: sym,
            candle: { time: state.time, open: state.open, high: state.high, low: state.low, close: state.price, volume: state.volume },
          }));
        }
        if (msg.type === "unsubscribe" && msg.symbol) {
          const sym = (msg.symbol as string).toUpperCase();
          subSymbols.delete(sym);
          subscribers.get(sym)?.delete(ws);
        }
      } catch { /* ignore */ }
    });

    ws.on("close", () => subSymbols.forEach((s) => subscribers.get(s)?.delete(ws)));
    ws.on("error", (err) => logger.warn({ err }, "WS client error"));
  });

  // Pre-warm all instruments
  Object.keys(INSTRUMENTS).forEach((s) => getOrInit(s));

  // ── Tick loop: 250 ms ──────────────────────────────────────────────────────
  setInterval(() => {
    // Tick subscribed symbols first (real-time)
    subscribers.forEach((clients, symbol) => {
      const { tick, candle } = tickPrice(symbol);
      if (clients.size === 0) return;
      const tm = JSON.stringify(tick);
      const cm = JSON.stringify(candle);
      clients.forEach((ws) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(tm);
          ws.send(cm);
        }
      });
    });
    // Tick un-subscribed symbols to keep LIVE_PRICES fresh for trade opens
    Object.keys(INSTRUMENTS).forEach((sym) => {
      if (!subscribers.has(sym) || subscribers.get(sym)!.size === 0) tickPrice(sym);
    });
  }, TICK_MS);

  logger.info("WebSocket price feed server started at /ws");
}
