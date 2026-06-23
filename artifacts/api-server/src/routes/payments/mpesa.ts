import { Router } from "express";
import axios from "axios";
import { db } from "@workspace/db";
import { walletsTable, transactionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

const MPESA_BASE = process.env["MPESA_LIVE"] === "true"
  ? "https://api.safaricom.co.ke"
  : "https://sandbox.safaricom.co.ke";

async function getMpesaToken(): Promise<string | null> {
  const key = process.env["MPESA_CONSUMER_KEY"];
  const secret = process.env["MPESA_CONSUMER_SECRET"];
  if (!key || !secret) return null;
  try {
    const creds = Buffer.from(`${key}:${secret}`).toString("base64");
    const { data } = await axios.get(
      `${MPESA_BASE}/oauth/v1/generate?grant_type=client_credentials`,
      { headers: { Authorization: `Basic ${creds}` } }
    );
    return data.access_token;
  } catch {
    return null;
  }
}

function mpesaTimestamp(): string {
  return new Date().toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
}

function mpesaPassword(shortcode: string, passkey: string, timestamp: string): string {
  return Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");
}

// POST /api/payments/mpesa/stk-push
router.post("/payments/mpesa/stk-push", async (req, res): Promise<void> => {
  const { phone, amount } = req.body as { phone: string; amount: number };

  if (!phone || !amount || amount < 10) {
    res.status(400).json({ error: "Phone number and amount (min $10) required" });
    return;
  }

  const shortcode = process.env["MPESA_SHORTCODE"];
  const passkey = process.env["MPESA_PASSKEY"];
  const callbackUrl = process.env["MPESA_CALLBACK_URL"] ?? `${process.env["REPLIT_DOMAINS"]?.split(",")[0] ?? "https://example.com"}/api/payments/mpesa/callback`;

  // Simulate if no credentials
  if (!shortcode || !passkey) {
    // Sandbox simulation — auto-credit after 3s
    const wallets = await db.select().from(walletsTable).limit(1);
    if (wallets[0]) {
      setTimeout(async () => {
        const w = wallets[0];
        await db.update(walletsTable).set({
          balance: w.balance + amount,
          totalDeposited: w.totalDeposited + amount,
        }).where(eq(walletsTable.id, w.id));
        await db.insert(transactionsTable).values({
          type: "deposit",
          amount,
          description: `M-Pesa deposit (simulated) from ${phone}`,
          status: "completed",
        });
      }, 3000);
    }
    res.json({
      success: true,
      simulated: true,
      CheckoutRequestID: `sim_${Date.now()}`,
      message: "STK Push sent (simulated) — your account will be credited in 3 seconds.",
    });
    return;
  }

  const token = await getMpesaToken();
  if (!token) { res.status(500).json({ error: "Failed to authenticate with M-Pesa" }); return; }

  const timestamp = mpesaTimestamp();
  const password = mpesaPassword(shortcode, passkey, timestamp);
  const sanitizedPhone = phone.replace(/^0/, "254").replace(/^\+/, "");

  try {
    const { data } = await axios.post(
      `${MPESA_BASE}/mpesa/stkpush/v1/processrequest`,
      {
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: Math.round(amount),
        PartyA: sanitizedPhone,
        PartyB: shortcode,
        PhoneNumber: sanitizedPhone,
        CallBackURL: callbackUrl,
        AccountReference: "TradersHub",
        TransactionDesc: `TradersHub deposit $${amount}`,
      },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    res.json({ success: true, ...data });
  } catch (err: any) {
    req.log.error({ err }, "M-Pesa STK push failed");
    res.status(500).json({ error: err?.response?.data?.errorMessage ?? "STK Push failed" });
  }
});

// POST /api/payments/mpesa/callback
router.post("/payments/mpesa/callback", async (req, res): Promise<void> => {
  const body = req.body?.Body?.stkCallback;
  if (body?.ResultCode === 0) {
    const amount = body.CallbackMetadata?.Item?.find((i: any) => i.Name === "Amount")?.Value ?? 0;
    const phone = body.CallbackMetadata?.Item?.find((i: any) => i.Name === "PhoneNumber")?.Value ?? "";
    const wallets = await db.select().from(walletsTable).limit(1);
    if (wallets[0]) {
      const w = wallets[0];
      await db.update(walletsTable).set({
        balance: w.balance + amount,
        totalDeposited: w.totalDeposited + amount,
      }).where(eq(walletsTable.id, w.id));
      await db.insert(transactionsTable).values({
        type: "deposit",
        amount,
        description: `M-Pesa deposit from ${phone}`,
        status: "completed",
      });
    }
  }
  res.json({ ResultCode: 0, ResultDesc: "Accepted" });
});

// GET /api/payments/mpesa/status/:checkoutId
router.get("/payments/mpesa/status/:checkoutId", async (req, res): Promise<void> => {
  const { checkoutId } = req.params;
  if (checkoutId.startsWith("sim_")) {
    res.json({ status: "completed", simulated: true });
    return;
  }
  const shortcode = process.env["MPESA_SHORTCODE"];
  const passkey = process.env["MPESA_PASSKEY"];
  const token = await getMpesaToken();
  if (!token || !shortcode || !passkey) { res.status(503).json({ error: "M-Pesa not configured" }); return; }

  const timestamp = mpesaTimestamp();
  const password = mpesaPassword(shortcode, passkey, timestamp);
  try {
    const { data } = await axios.post(
      `${MPESA_BASE}/mpesa/stkpushquery/v1/query`,
      { BusinessShortCode: shortcode, Password: password, Timestamp: timestamp, CheckoutRequestID: checkoutId },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    res.json({ status: data.ResultCode === "0" ? "completed" : "pending", raw: data });
  } catch {
    res.json({ status: "pending" });
  }
});

export default router;
