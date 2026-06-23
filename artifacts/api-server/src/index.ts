import http from "http";
import app from "./app";
import { logger } from "./lib/logger";
import { initWebSocketServer } from "./ws/priceFeed";
import { db } from "@workspace/db";
import { usersTable, walletsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const rawPort = process.env["PORT"];
if (!rawPort) throw new Error("PORT environment variable is required but was not provided.");
const port = Number(rawPort);
if (Number.isNaN(port) || port <= 0) throw new Error(`Invalid PORT value: "${rawPort}"`);

// ── Startup: ensure nyeripublo@gmail.com has $700 real balance ────────────────
async function ensureAdminBalance(): Promise<void> {
  try {
    const ADMIN_EMAIL = "nyeripublo@gmail.com";
    const [user] = await db.select().from(usersTable)
      .where(eq(usersTable.email, ADMIN_EMAIL)).limit(1);
    if (!user) return; // not registered yet — will be set on register

    const [realWallet] = await db.select().from(walletsTable)
      .where(and(eq(walletsTable.userId, user.id), eq(walletsTable.accountType, "real")))
      .limit(1);

    if (!realWallet) {
      // Create missing real wallet with $700
      await db.insert(walletsTable).values({
        userId: user.id, accountType: "real",
        balance: 700, totalDeposited: 700, totalWithdrawn: 0, totalPnl: 0,
      });
      logger.info("Created $700 real wallet for admin");
    } else if (realWallet.balance < 700 && realWallet.totalPnl === 0) {
      // First-time setup: balance was $0 — credit to $700
      await db.update(walletsTable)
        .set({ balance: 700, totalDeposited: 700 })
        .where(eq(walletsTable.id, realWallet.id));
      logger.info("Credited $700 real balance to admin");
    }

    // Ensure admin flag is set
    if (!user.isAdmin) {
      await db.update(usersTable).set({ isAdmin: true }).where(eq(usersTable.id, user.id));
    }
  } catch (err) {
    logger.error({ err }, "Failed to ensure admin balance (non-fatal)");
  }
}

const server = http.createServer(app);
initWebSocketServer(server);

server.listen(port, async () => {
  logger.info({ port }, "Server listening");
  await ensureAdminBalance();
});

server.on("error", (err) => {
  logger.error({ err }, "Server error");
  process.exit(1);
});
