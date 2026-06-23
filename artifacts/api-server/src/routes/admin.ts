import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable, walletsTable, tradesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAdmin } from "../middleware/auth.js";

const router = Router();

router.get("/admin/users", requireAdmin, async (req, res) => {
  try {
    const users = await db.select().from(usersTable).orderBy(usersTable.createdAt);
    const walletsAll = await db.select().from(walletsTable);

    const result = users.map((u) => {
      const demoWallet = walletsAll.find((w) => w.userId === u.id && w.accountType === "demo");
      const realWallet = walletsAll.find((w) => w.userId === u.id && w.accountType === "real");
      return {
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        username: u.username,
        isAdmin: u.isAdmin,
        isVerified: u.isVerified,
        createdAt: u.createdAt.toISOString(),
        demoBalance: demoWallet?.balance ?? 0,
        realBalance: realWallet?.balance ?? 0,
        demoWalletId: demoWallet?.id ?? null,
        realWalletId: realWallet?.id ?? null,
      };
    });
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Error fetching admin users");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.patch("/admin/users/:id/balance", requireAdmin, async (req, res): Promise<void> => {
  try {
    const userId = parseInt(req.params.id, 10);
    const { accountType, balance } = req.body as { accountType: "demo" | "real"; balance: number };
    if (!accountType || typeof balance !== "number" || balance < 0) {
      res.status(400).json({ error: "accountType and balance (>=0) required" }); return;
    }

    const [wallet] = await db.select().from(walletsTable)
      .where(and(eq(walletsTable.userId, userId), eq(walletsTable.accountType, accountType)))
      .limit(1);

    if (!wallet) { res.status(404).json({ error: "Wallet not found" }); return; }

    const [updated] = await db.update(walletsTable)
      .set({ balance, updatedAt: new Date() })
      .where(eq(walletsTable.id, wallet.id))
      .returning();

    res.json({ id: updated.id, userId, accountType, balance: updated.balance });
  } catch (err) {
    req.log.error({ err }, "Error updating balance");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/admin/trades", requireAdmin, async (req, res) => {
  try {
    const trades = await db.select().from(tradesTable).orderBy(tradesTable.openTime);
    const users = await db.select({ id: usersTable.id, email: usersTable.email, displayName: usersTable.displayName })
      .from(usersTable);
    const userMap = new Map(users.map((u) => [u.id, u]));

    res.json(trades.map((t) => {
      const user = userMap.get(t.userId);
      return {
        id: t.id,
        userId: t.userId,
        userEmail: user?.email ?? "unknown",
        userName: user?.displayName ?? "unknown",
        symbol: t.symbol,
        type: t.type,
        volume: t.volume,
        openPrice: t.openPrice,
        closePrice: t.closePrice ?? null,
        status: t.status,
        pnl: t.pnl ?? null,
        accountType: t.accountType,
        openTime: t.openTime.toISOString(),
        closeTime: t.closeTime?.toISOString() ?? null,
      };
    }));
  } catch (err) {
    req.log.error({ err }, "Error fetching admin trades");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/admin/stats", requireAdmin, async (req, res) => {
  try {
    const users = await db.select().from(usersTable);
    const trades = await db.select().from(tradesTable);
    const wallets = await db.select().from(walletsTable);

    const totalRealBalance = wallets
      .filter((w) => w.accountType === "real")
      .reduce((acc, w) => acc + w.balance, 0);
    const openTrades = trades.filter((t) => t.status === "open").length;
    const closedTrades = trades.filter((t) => t.status === "closed").length;
    const totalPnl = trades.reduce((acc, t) => acc + (t.pnl ?? 0), 0);

    res.json({
      totalUsers: users.length,
      verifiedUsers: users.filter((u) => u.isVerified).length,
      totalTrades: trades.length,
      openTrades,
      closedTrades,
      totalPnl,
      totalRealBalance,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching admin stats");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
