import { Router } from "express";
import { db } from "@workspace/db";
import { walletsTable, transactionsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { DepositFundsBody, WithdrawFundsBody } from "@workspace/api-zod";
import { requireAuth, optionalAuth } from "../middleware/auth.js";

const router = Router();

// GET /api/wallet?accountType=demo|real
router.get("/wallet", optionalAuth, async (req, res): Promise<void> => {
  try {
    const userId = req.user?.userId ?? 1;
    const accountType = (req.query["accountType"] as string) ?? "demo";
    const wallets = await db.select().from(walletsTable)
      .where(and(eq(walletsTable.userId, userId), eq(walletsTable.accountType, accountType)))
      .limit(1);
    const wallet = wallets[0];
    if (!wallet) {
      res.status(404).json({ error: "Wallet not found" }); return;
    }
    res.json({
      id: wallet.id,
      balance: wallet.balance,
      currency: wallet.currency,
      accountType: wallet.accountType,
      totalDeposited: wallet.totalDeposited,
      totalWithdrawn: wallet.totalWithdrawn,
      totalPnl: wallet.totalPnl,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching wallet");
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /api/wallet/both — returns both demo and real wallets
router.get("/wallet/both", optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.userId ?? 1;
    const wallets = await db.select().from(walletsTable).where(eq(walletsTable.userId, userId));
    const demo = wallets.find((w) => w.accountType === "demo");
    const real = wallets.find((w) => w.accountType === "real");
    res.json({
      demo: demo ? { id: demo.id, balance: demo.balance, currency: demo.currency, totalPnl: demo.totalPnl } : null,
      real: real ? { id: real.id, balance: real.balance, currency: real.currency, totalPnl: real.totalPnl } : null,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching both wallets");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/wallet/transactions", optionalAuth, async (req, res) => {
  try {
    const userId = req.user?.userId ?? 1;
    const accountType = (req.query["accountType"] as string) ?? "demo";
    const wallets = await db.select().from(walletsTable)
      .where(and(eq(walletsTable.userId, userId), eq(walletsTable.accountType, accountType))).limit(1);
    if (!wallets[0]) { res.json([]); return; }
    const txs = await db.select().from(transactionsTable)
      .where(eq(transactionsTable.walletId, wallets[0].id))
      .orderBy(transactionsTable.createdAt);
    res.json(txs.map((t) => ({
      id: t.id, type: t.type, amount: t.amount, currency: t.currency,
      timestamp: t.createdAt.toISOString(), status: t.status, description: t.description,
    })));
  } catch (err) {
    req.log.error({ err }, "Error fetching transactions");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/wallet/deposit", optionalAuth, async (req, res): Promise<void> => {
  try {
    const parsed = DepositFundsBody.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Invalid amount" }); return; }
    const { amount } = parsed.data;
    if (amount <= 0) { res.status(400).json({ error: "Amount must be positive" }); return; }

    const userId = req.user?.userId ?? 1;
    const accountType = (req.body.accountType as string) ?? "demo";
    const wallets = await db.select().from(walletsTable)
      .where(and(eq(walletsTable.userId, userId), eq(walletsTable.accountType, accountType))).limit(1);
    const wallet = wallets[0];
    if (!wallet) { res.status(404).json({ error: "Wallet not found" }); return; }

    const [updated] = await db.update(walletsTable).set({
      balance: wallet.balance + amount,
      totalDeposited: wallet.totalDeposited + amount,
    }).where(eq(walletsTable.id, wallet.id)).returning();

    await db.insert(transactionsTable).values({
      walletId: wallet.id,
      type: "deposit", amount,
      description: `Deposit of $${amount.toFixed(2)}`, status: "completed",
    });

    res.json({ id: updated.id, balance: updated.balance, currency: updated.currency, accountType: updated.accountType, totalDeposited: updated.totalDeposited, totalWithdrawn: updated.totalWithdrawn, totalPnl: updated.totalPnl });
  } catch (err) {
    req.log.error({ err }, "Error depositing funds");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/wallet/withdraw", optionalAuth, async (req, res): Promise<void> => {
  try {
    const parsed = WithdrawFundsBody.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Invalid amount" }); return; }
    const { amount } = parsed.data;

    const userId = req.user?.userId ?? 1;
    const accountType = (req.body.accountType as string) ?? "demo";
    const wallets = await db.select().from(walletsTable)
      .where(and(eq(walletsTable.userId, userId), eq(walletsTable.accountType, accountType))).limit(1);
    const wallet = wallets[0];
    if (!wallet) { res.status(404).json({ error: "Wallet not found" }); return; }
    if (wallet.balance < amount) { res.status(400).json({ error: "Insufficient balance" }); return; }

    const [updated] = await db.update(walletsTable).set({
      balance: wallet.balance - amount,
      totalWithdrawn: wallet.totalWithdrawn + amount,
    }).where(eq(walletsTable.id, wallet.id)).returning();

    await db.insert(transactionsTable).values({
      walletId: wallet.id,
      type: "withdrawal", amount,
      description: `Withdrawal of $${amount.toFixed(2)}`, status: "completed",
    });

    res.json({ id: updated.id, balance: updated.balance, currency: updated.currency, accountType: updated.accountType, totalDeposited: updated.totalDeposited, totalWithdrawn: updated.totalWithdrawn, totalPnl: updated.totalPnl });
  } catch (err) {
    req.log.error({ err }, "Error withdrawing funds");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
