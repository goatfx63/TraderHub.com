import { Router } from "express";
import axios from "axios";
import { db } from "@workspace/db";
import { walletsTable, transactionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

const PAYPAL_BASE = process.env["PAYPAL_LIVE"] === "true"
  ? "https://api-m.paypal.com"
  : "https://api-m.sandbox.paypal.com";

async function getPayPalToken(): Promise<string | null> {
  const clientId = process.env["PAYPAL_CLIENT_ID"];
  const secret = process.env["PAYPAL_CLIENT_SECRET"];
  if (!clientId || !secret) return null;
  try {
    const creds = Buffer.from(`${clientId}:${secret}`).toString("base64");
    const { data } = await axios.post(
      `${PAYPAL_BASE}/v1/oauth2/token`,
      "grant_type=client_credentials",
      { headers: { Authorization: `Basic ${creds}`, "Content-Type": "application/x-www-form-urlencoded" } }
    );
    return data.access_token;
  } catch {
    return null;
  }
}

// POST /api/payments/paypal/create-order
router.post("/payments/paypal/create-order", async (req, res): Promise<void> => {
  const { amount } = req.body as { amount: number };
  if (!amount || amount < 10) { res.status(400).json({ error: "Minimum deposit is $10" }); return; }

  const token = await getPayPalToken();

  if (!token) {
    // Simulate order without credentials
    const orderId = `SIM_${Date.now()}`;
    res.json({ id: orderId, simulated: true, status: "CREATED" });
    return;
  }

  try {
    const { data } = await axios.post(
      `${PAYPAL_BASE}/v2/checkout/orders`,
      {
        intent: "CAPTURE",
        purchase_units: [{
          amount: { currency_code: "USD", value: amount.toFixed(2) },
          description: "TradersHub Account Deposit",
        }],
        application_context: { brand_name: "TradersHub", user_action: "PAY_NOW" },
      },
      { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }
    );
    res.json({ id: data.id, status: data.status });
  } catch (err: any) {
    req.log.error({ err }, "PayPal create order failed");
    res.status(500).json({ error: "Failed to create PayPal order" });
  }
});

// POST /api/payments/paypal/capture-order/:id
router.post("/payments/paypal/capture-order/:id", async (req, res): Promise<void> => {
  const { id } = req.params;
  const { amount } = req.body as { amount: number };

  if (id.startsWith("SIM_")) {
    // Simulated — credit immediately
    const wallets = await db.select().from(walletsTable).limit(1);
    if (wallets[0]) {
      const w = wallets[0];
      await db.update(walletsTable).set({
        balance: w.balance + amount,
        totalDeposited: w.totalDeposited + amount,
      }).where(eq(walletsTable.id, w.id));
      await db.insert(transactionsTable).values({
        type: "deposit", amount,
        description: `PayPal deposit (simulated) $${amount.toFixed(2)}`,
        status: "completed",
      });
    }
    res.json({ success: true, simulated: true });
    return;
  }

  const token = await getPayPalToken();
  if (!token) { res.status(503).json({ error: "PayPal not configured" }); return; }

  try {
    const { data } = await axios.post(
      `${PAYPAL_BASE}/v2/checkout/orders/${id}/capture`,
      {},
      { headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }
    );

    if (data.status === "COMPLETED") {
      const capturedAmount = parseFloat(
        data.purchase_units?.[0]?.payments?.captures?.[0]?.amount?.value ?? amount
      );
      const wallets = await db.select().from(walletsTable).limit(1);
      if (wallets[0]) {
        const w = wallets[0];
        await db.update(walletsTable).set({
          balance: w.balance + capturedAmount,
          totalDeposited: w.totalDeposited + capturedAmount,
        }).where(eq(walletsTable.id, w.id));
        await db.insert(transactionsTable).values({
          type: "deposit", amount: capturedAmount,
          description: `PayPal deposit $${capturedAmount.toFixed(2)}`,
          status: "completed",
        });
      }
      res.json({ success: true, amount: capturedAmount });
    } else {
      res.status(400).json({ error: "Payment not completed" });
    }
  } catch (err: any) {
    req.log.error({ err }, "PayPal capture failed");
    res.status(500).json({ error: "PayPal capture failed" });
  }
});

export default router;
