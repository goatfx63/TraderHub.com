import { Router } from "express";
import { db } from "@workspace/db";
import { marketsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { LIVE_PRICES } from "../ws/priceFeed.js";

const router = Router();

const DP_MAP: Record<string, number> = {
  BTCUSD: 1, ETHUSD: 2, SPX500: 1, NAS100: 1,
  XAUUSD: 2, XAGUSD: 3, USOIL: 2,
  AAPL: 2, TSLA: 2, NVDA: 2, MSFT: 2, AMZN: 2,
  USDJPY: 3, SOLUSD: 3,
};
function dp(symbol: string) { return DP_MAP[symbol] ?? 5; }

const SIGMA_MAP: Record<string, number> = {
  BTCUSD: 0.60, ETHUSD: 0.70, XRPUSD: 0.80, SOLUSD: 0.75, ADAUSD: 0.75,
  TSLA: 0.45, NVDA: 0.40, AAPL: 0.22, MSFT: 0.20, AMZN: 0.25,
  EURUSD: 0.065, GBPUSD: 0.075, USDJPY: 0.070, USDCHF: 0.060, AUDUSD: 0.080,
  XAUUSD: 0.12, XAGUSD: 0.18, USOIL: 0.30, SPX500: 0.15, NAS100: 0.18,
};

function randn() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

router.get("/markets", async (req, res) => {
  try {
    const markets = await db.select().from(marketsTable);
    res.json(markets.map((m) => ({
      symbol: m.symbol, name: m.name, category: m.category,
      price: LIVE_PRICES[m.symbol] ?? m.price,
      bid:   +(((LIVE_PRICES[m.symbol] ?? m.price) - (m.spread ?? 0) / 2)).toFixed(dp(m.symbol)),
      ask:   +(((LIVE_PRICES[m.symbol] ?? m.price) + (m.spread ?? 0) / 2)).toFixed(dp(m.symbol)),
      change24h: m.change24h, change24hPercent: m.change24hPercent,
      high24h: m.high24h, low24h: m.low24h, volume24h: m.volume24h,
      spread: m.spread,
    })));
  } catch (err) {
    req.log.error({ err }, "Error fetching markets");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/markets/:symbol", async (req, res): Promise<void> => {
  try {
    const symbol = req.params.symbol.toUpperCase();
    const [market] = await db.select().from(marketsTable).where(eq(marketsTable.symbol, symbol));
    if (!market) { res.status(404).json({ error: "Market not found" }); return; }
    const price = LIVE_PRICES[symbol] ?? market.price;
    res.json({
      symbol: market.symbol, name: market.name, category: market.category,
      price,
      bid:  +(price - (market.spread ?? 0) / 2).toFixed(dp(symbol)),
      ask:  +(price + (market.spread ?? 0) / 2).toFixed(dp(symbol)),
      change24h: market.change24h, change24hPercent: market.change24hPercent,
      high24h: market.high24h, low24h: market.low24h, volume24h: market.volume24h, spread: market.spread,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching market");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /markets/:symbol/candles?timeframe=60  (timeframe in seconds; default 60 = M1)
router.get("/markets/:symbol/candles", async (req, res) => {
  try {
    const symbol  = req.params.symbol.toUpperCase();
    const tf      = Math.max(60, parseInt(req.query["timeframe"] as string) || 60);
    const count   = Math.min(500, parseInt(req.query["count"] as string) || 300);

    const [market] = await db.select().from(marketsTable).where(eq(marketsTable.symbol, symbol));
    const endPrice = LIVE_PRICES[symbol] ?? market?.price ?? 1.08;
    const sigma    = SIGMA_MAP[symbol] ?? 0.20;
    const decimals = dp(symbol);

    // dt scaled for the chosen timeframe (vs 1-min baseline)
    const dtMin    = tf / 60;                       // candle duration in minutes
    const dtYear   = dtMin / (252 * 6.5 * 60);     // fraction of trading year
    const drift    = 0.00003 * dtMin;               // drift per candle

    const now         = Math.floor(Date.now() / 1000);
    const latestStart = Math.floor(now / tf) * tf;

    // Walk backwards to find a plausible start price
    let startP = endPrice;
    for (let i = 0; i < count; i++) {
      const logR = (drift - 0.5 * sigma * sigma * dtYear) + sigma * Math.sqrt(dtYear) * randn();
      startP /= Math.exp(logR);
    }
    startP = Math.max(startP, endPrice * 0.3);
    startP = Math.min(startP, endPrice * 3.0);

    const totalLogDrift  = Math.log(endPrice / startP);
    const perCandleDrift = totalLogDrift / count + drift;

    const candles: any[] = [];
    let price = startP;

    for (let i = 0; i < count; i++) {
      const candleTime = latestStart - (count - i) * tf;
      const open = +price.toFixed(decimals);

      // Simulate intra-candle movement
      let hi = open, lo = open, close = open;
      const ticks = 3 + Math.floor(Math.random() * 4);
      for (let t = 0; t < ticks; t++) {
        const logR = (perCandleDrift / ticks - 0.5 * sigma * sigma * dtYear / ticks)
          + sigma * Math.sqrt(dtYear / ticks) * randn();
        close = +(close * Math.exp(logR)).toFixed(decimals);
        hi = Math.max(hi, close);
        lo = Math.min(lo, close);
      }
      // Occasional wick spike (5% chance)
      if (Math.random() < 0.05) {
        const mag = sigma * 0.4 * Math.abs(randn());
        if (Math.random() < 0.5) hi = +(hi * (1 + mag)).toFixed(decimals);
        else                      lo = +(lo * (1 - mag)).toFixed(decimals);
      }
      // Clamp high >= open, close and low <= open, close
      hi = Math.max(hi, open, close);
      lo = Math.min(lo, open, close);

      const volume = Math.floor(100 + Math.random() * 900 * (1 + sigma * 10)) * Math.ceil(dtMin);
      candles.push({ time: candleTime, open, high: +hi.toFixed(decimals), low: +lo.toFixed(decimals), close, volume });
      price = close;
    }

    // Current in-progress candle
    const livePx = LIVE_PRICES[symbol] ?? endPrice;
    const lastClose = candles[candles.length - 1]?.close ?? +livePx.toFixed(decimals);
    candles.push({
      time: latestStart, open: lastClose,
      high: +Math.max(lastClose, livePx).toFixed(decimals),
      low:  +Math.min(lastClose, livePx).toFixed(decimals),
      close: +livePx.toFixed(decimals), volume: 0,
    });

    res.json(candles);
  } catch (err) {
    req.log.error({ err }, "Error fetching candles");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
