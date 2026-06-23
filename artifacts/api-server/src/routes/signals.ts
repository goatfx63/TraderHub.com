import { Router } from "express";
import { db } from "@workspace/db";
import { signalsTable } from "@workspace/db";

const router = Router();

router.get("/signals", async (req, res) => {
  try {
    const signals = await db.select().from(signalsTable);
    res.json(signals.map((s) => ({
      id: s.id, symbol: s.symbol, direction: s.direction, strength: s.strength,
      confidence: s.confidence, entryPrice: s.entryPrice, targetPrice: s.targetPrice,
      stopLoss: s.stopLoss, timeframe: s.timeframe, reasoning: s.reasoning,
      timestamp: s.createdAt.toISOString(), status: s.status,
    })));
  } catch (err) {
    req.log.error({ err }, "Error fetching signals");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
