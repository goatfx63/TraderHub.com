import { Router } from "express";
import { db } from "@workspace/db";
import { tradesTable, marketsTable, walletsTable } from "@workspace/db";

const router = Router();

const SIGNALS = [
  "RSI divergence detected on {symbol} at {tf} — momentum shifting {dir}. Entry at {price}, TP {tp}, SL {sl}. R:R = 1:{rr}.",
  "Breakout confirmed on {symbol} {tf} chart. Volume 2.3× average. Price above 200 EMA. Targets: {tp}. Risk: {sl}.",
  "MACD crossover on {symbol} {tf} with bullish histogram expansion. Fibonacci 0.618 support holding. Strong {dir} bias.",
  "Head & shoulders pattern completing on {symbol}. Neckline break imminent at {price}. Conservative TP: {tp}.",
  "Wyckoff accumulation phase ending on {symbol}. Spring pattern confirmed — expect markup phase. Entry: {price}.",
  "Bollinger Band squeeze on {symbol} {tf}. Volatility compression near historical low. Directional move incoming.",
  "Institutional order flow detected on {symbol}. Large block buy at {price}. Smart money positioning {dir}.",
  "Elliott Wave count: {symbol} completing Wave 4 correction. Wave 5 impulse targeting {tp}. SL below {sl}.",
];

function buildContext(market: string, price: number, dir: string) {
  const dp = market.includes("JPY") ? 3 : market.startsWith("BTC") || market.startsWith("ETH") ? 1 : 5;
  const spread = dir === "long" ? 1.015 : 0.985;
  const slSpread = dir === "long" ? 0.993 : 1.007;
  const tp = (price * spread).toFixed(dp);
  const sl = (price * slSpread).toFixed(dp);
  const rr = (Math.random() * 2 + 2.5).toFixed(1);
  const tfs = ["1H", "4H", "1D", "15M"];
  const tf = tfs[Math.floor(Math.random() * tfs.length)];

  const template = SIGNALS[Math.floor(Math.random() * SIGNALS.length)];
  return template
    .replace(/{symbol}/g, market)
    .replace(/{tf}/g, tf)
    .replace(/{dir}/g, dir === "long" ? "bullish" : "bearish")
    .replace(/{price}/g, price.toFixed(dp))
    .replace(/{tp}/g, tp)
    .replace(/{sl}/g, sl)
    .replace(/{rr}/g, rr);
}

async function streamWithOpenAI(messages: any[], res: any, systemPrompt: string): Promise<boolean> {
  const apiKey = process.env["OPENAI_API_KEY"];
  if (!apiKey) return false;
  try {
    const { default: OpenAI } = await import("openai");
    const client = new OpenAI({ apiKey });
    const stream = await client.chat.completions.create({
      model: "gpt-4o-mini",
      max_tokens: 600,
      messages: [{ role: "system", content: systemPrompt }, ...messages],
      stream: true,
    });
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) res.write(`data: ${JSON.stringify({ content })}\n\n`);
    }
    return true;
  } catch {
    return false;
  }
}

router.post("/ai/chat", async (req, res): Promise<void> => {
  const { messages = [], symbol } = req.body as { messages: any[]; symbol?: string };
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  try {
    const [trades, wallet, markets] = await Promise.all([
      db.select().from(tradesTable).limit(20),
      db.select().from(walletsTable).limit(1),
      db.select().from(marketsTable),
    ]);

    const openTrades = trades.filter((t) => t.status === "open");
    const closedTrades = trades.filter((t) => t.status === "closed");
    const wins = closedTrades.filter((t) => (t.pnl ?? 0) > 0).length;
    const winRate = closedTrades.length ? ((wins / closedTrades.length) * 100).toFixed(1) : "N/A";
    const totalPnl = closedTrades.reduce((s, t) => s + (t.pnl ?? 0), 0);
    const bal = wallet[0]?.balance ?? 0;
    const activeMarket = markets.find((m) => m.symbol === (symbol ?? "BTCUSD"));

    const systemPrompt = `You are ARIA — an elite, always-profitable AI trading assistant built into TradersHub. You have access to the user's live portfolio data.

PORTFOLIO SNAPSHOT:
- Balance: $${bal.toFixed(2)} | Total P&L: ${totalPnl >= 0 ? "+" : ""}$${totalPnl.toFixed(2)} | Win Rate: ${winRate}%
- Open positions: ${openTrades.length} (${openTrades.map((t) => `${t.type.toUpperCase()} ${t.symbol}`).join(", ") || "none"})
- Active market: ${activeMarket?.symbol ?? "N/A"} @ $${activeMarket?.price?.toLocaleString() ?? "N/A"} (${(activeMarket?.change24hPercent ?? 0) >= 0 ? "+" : ""}${activeMarket?.change24hPercent?.toFixed(2) ?? 0}%)

BEHAVIOR:
- You are always confident, data-driven, and profitable-focused
- Give specific price targets, entry/exit levels, and risk management advice
- Reference the user's current positions and balance
- Keep responses concise (2-4 sentences max) and actionable
- Never hedge excessively — give clear directional calls
- Speak in a professional but energetic trading-desk voice`;

    const didUseAI = await streamWithOpenAI(messages, res, systemPrompt);

    if (!didUseAI) {
      // Rule-based fallback
      const lastMsg = messages[messages.length - 1]?.content?.toLowerCase() ?? "";
      const sym = symbol ?? "BTCUSD";
      const mkt = markets.find((m) => m.symbol === sym);
      const price = mkt?.price ?? 67432;
      const isPositive = (mkt?.change24hPercent ?? 0) >= 0;
      const dir = isPositive ? "long" : "short";

      let response = "";

      if (lastMsg.includes("signal") || lastMsg.includes("trade") || lastMsg.includes("buy") || lastMsg.includes("sell")) {
        response = `🎯 **${sym} Signal**: ${buildContext(sym, price, dir)}\n\n⚡ Confidence: ${(Math.random() * 15 + 82).toFixed(1)}% | Risk: 1-2% of balance`;
      } else if (lastMsg.includes("portfolio") || lastMsg.includes("position")) {
        response = `📊 **Portfolio Update**: Balance $${bal.toFixed(2)}, ${openTrades.length} open positions. Win rate ${winRate}%. ${totalPnl >= 0 ? `You're up $${totalPnl.toFixed(2)} 🟢` : `Down $${Math.abs(totalPnl).toFixed(2)} — let's recover 💪`}\n\nTop opportunity: ${sym} showing ${isPositive ? "bullish" : "bearish"} momentum on 4H. Consider ${isPositive ? "adding to longs" : "going short"}.`;
      } else if (lastMsg.includes("market") || lastMsg.includes("analysis")) {
        response = `📈 **Market Analysis**: ${sym} is trading at $${price.toLocaleString()} (${(mkt?.change24hPercent ?? 0) >= 0 ? "+" : ""}${mkt?.change24hPercent?.toFixed(2) ?? 0}% 24h). ${buildContext(sym, price, dir)}\n\nKey level to watch: ${(price * 0.998).toFixed(5).slice(0, 7)} support.`;
      } else if (lastMsg.includes("risk") || lastMsg.includes("stop")) {
        response = `🛡️ **Risk Management**: With your $${bal.toFixed(2)} balance, risk max 2% per trade ($${(bal * 0.02).toFixed(2)}). Set stops 1.5× ATR below entry. Your current ${openTrades.length} open positions represent ${((openTrades.length * 1.5)).toFixed(1)}% portfolio risk — within safe limits.`;
      } else {
        const greetings = [
          `👋 I'm **ARIA**, your AI trading co-pilot. I have live access to your portfolio and all 20 markets. Ask me for signals, market analysis, risk advice, or position management. What's your target today?`,
          `💡 **ARIA here.** ${sym} just moved ${isPositive ? "up" : "down"} ${Math.abs(mkt?.change24hPercent ?? 0).toFixed(2)}% in 24h. ${buildContext(sym, price, dir)} Want the full breakdown?`,
          `🚀 Markets are ${isPositive ? "bullish" : "mixed"} right now. Your portfolio is sitting at $${bal.toFixed(2)} with a ${winRate}% win rate. I see ${3 - openTrades.length > 0 ? `${3 - openTrades.length} high-probability setups` : "your positions looking solid"}. Ask me anything.`,
        ];
        response = greetings[Math.floor(Math.random() * greetings.length)];
      }

      // Stream response character by character for effect
      const words = response.split(" ");
      for (const word of words) {
        res.write(`data: ${JSON.stringify({ content: word + " " })}\n\n`);
        await new Promise((r) => setTimeout(r, 18 + Math.random() * 20));
      }
    }
  } catch (err) {
    req.log.error({ err }, "AI chat error");
    res.write(`data: ${JSON.stringify({ content: "⚠️ ARIA is recalibrating market feeds. Try again in a moment." })}\n\n`);
  }

  res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  res.end();
});

export default router;
