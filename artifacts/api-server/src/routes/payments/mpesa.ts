import { Router } from "express";
import { db } from "@workspace/db";
import { walletsTable, transactionsTable, usersTable, depositsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { requireAuth, optionalAuth } from "../../middleware/auth.js";
import { logger } from "../../lib/logger.js";
import axios from "axios";

const router = Router();

// M-Pesa Configuration from environment variables
const MPESA_CONFIG = {
  consumerKey: process.env["MPESA_CONSUMER_KEY"] || "",
  consumerSecret: process.env["MPESA_CONSUMER_SECRET"] || "",
  businessShortCode: process.env["MPESA_BUSINESS_SHORT_CODE"] || "174379",
  passKey: process.env["MPESA_PASS_KEY"] || "",
  initiatorName: process.env["MPESA_INITIATOR_NAME"] || "testapi",
  initiatorPassword: process.env["MPESA_INITIATOR_PASSWORD"] || "",
  callbackUrl: process.env["MPESA_CALLBACK_URL"] || "http://localhost:5000/api/payments/mpesa/callback",
  environment: process.env["MPESA_ENVIRONMENT"] || "sandbox",
};

const BASE_URL =
  MPESA_CONFIG.environment === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";

// Get OAuth token for M-Pesa API calls
async function getMpesaToken(): Promise<string> {
  try {
    const auth = Buffer.from(
      `${MPESA_CONFIG.consumerKey}:${MPESA_CONFIG.consumerSecret}`
    ).toString("base64");

    const response = await axios.get(`${BASE_URL}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: {
        Authorization: `Basic ${auth}`,
      },
    });

    return response.data.access_token;
  } catch (err) {
    logger.error({ err }, "Failed to get M-Pesa token");
    throw new Error("Failed to authenticate with M-Pesa");
  }
}

// POST /api/payments/mpesa/stkpush — Initiate STK push payment
router.post("/payments/mpesa/stkpush", optionalAuth, async (req, res): Promise<void> => {
  try {
    const { phoneNumber, amount } = req.body as {
      phoneNumber: string;
      amount: number;
    };
    const userId = req.user?.userId ?? 1;

    if (!phoneNumber || !amount || amount <= 0) {
      res.status(400).json({ error: "Invalid phone number or amount" });
      return;
    }

    // Format phone number: +254... -> 254...
    const formattedPhone = phoneNumber.replace(/^\+/, "");

    const token = await getMpesaToken();
    const timestamp = new Date().toISOString().replace(/[^0-9]/g, "").slice(0, -3);
    const password = Buffer.from(
      `${MPESA_CONFIG.businessShortCode}${MPESA_CONFIG.passKey}${timestamp}`
    ).toString("base64");

    // Create deposit record first for tracking
    const [deposit] = await db.insert(depositsTable).values({
      userId,
      amount,
      method: "mpesa",
      phoneNumber,
      status: "pending",
      mpesaRequestId: `pending_${Date.now()}`,
    }).returning();

    // Initiate STK push via M-Pesa API
    const stkPushResponse = await axios.post(
      `${BASE_URL}/mpesa/stkpush/v1/processrequest`,
      {
        BusinessShortCode: MPESA_CONFIG.businessShortCode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: Math.round(amount),
        PartyA: formattedPhone,
        PartyB: MPESA_CONFIG.businessShortCode,
        PhoneNumber: formattedPhone,
        CallBackURL: MPESA_CONFIG.callbackUrl,
        AccountReference: `DEP${deposit.id}`,
        TransactionDesc: `Deposit to TraderHub - DEP${deposit.id}`,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    // Update deposit with M-Pesa request ID
    await db.update(depositsTable)
      .set({ mpesaRequestId: stkPushResponse.data.CheckoutRequestID })
      .where(eq(depositsTable.id, deposit.id));

    res.json({
      depositId: deposit.id,
      checkoutRequestId: stkPushResponse.data.CheckoutRequestID,
      responseCode: stkPushResponse.data.ResponseCode,
      message: stkPushResponse.data.ResponseDescription,
    });
  } catch (err) {
    logger.error({ err }, "Error initiating STK push");
    res.status(500).json({ error: "Failed to initiate payment" });
  }
});

// POST /api/payments/mpesa/callback — M-Pesa callback webhook
router.post("/payments/mpesa/callback", async (req, res): Promise<void> => {
  try {
    const { Body } = req.body as any;

    if (!Body) {
      res.json({ ResultCode: 1, ResultDesc: "Invalid callback" });
      return;
    }

    const stkCallback = Body.stkCallback;
    const { CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = stkCallback;

    // Find deposit by M-Pesa request ID
    const deposits = await db.select().from(depositsTable)
      .where(eq(depositsTable.mpesaRequestId, CheckoutRequestID));
    const deposit = deposits[0];

    if (!deposit) {
      logger.warn({ CheckoutRequestID }, "Callback for unknown deposit");
      res.json({ ResultCode: 1, ResultDesc: "Deposit not found" });
      return;
    }

    if (ResultCode === 0) {
      // Success - extract metadata
      const metadata = CallbackMetadata.Item || [];
      const mpesaReceiptNumber = metadata.find((item: any) => item.Name === "MpesaReceiptNumber")?.["Value"] || "";
      const transactionAmount = metadata.find((item: any) => item.Name === "Amount")?.["Value"] || 0;

      // Update deposit status to completed
      await db.update(depositsTable)
        .set({
          status: "completed",
          mpesaReceiptNumber,
          completedAt: new Date(),
        })
        .where(eq(depositsTable.id, deposit.id));

      // Credit wallet with deposited amount
      const wallets = await db.select().from(walletsTable)
        .where(and(eq(walletsTable.userId, deposit.userId), eq(walletsTable.accountType, "real")))
        .limit(1);

      if (wallets[0]) {
        const wallet = wallets[0];
        const newBalance = wallet.balance + deposit.amount;
        await db.update(walletsTable)
          .set({
            balance: newBalance,
            totalDeposited: wallet.totalDeposited + deposit.amount,
          })
          .where(eq(walletsTable.id, wallet.id));

        // Record transaction in ledger
        await db.insert(transactionsTable).values({
          walletId: wallet.id,
          type: "deposit",
          amount: deposit.amount,
          description: `M-Pesa deposit - ${mpesaReceiptNumber}`,
          status: "completed",
        });
      }

      logger.info(
        { depositId: deposit.id, mpesaReceiptNumber, amount: transactionAmount },
        "M-Pesa deposit successful"
      );
    } else {
      // Failed or cancelled
      await db.update(depositsTable)
        .set({
          status: "failed",
          completedAt: new Date(),
        })
        .where(eq(depositsTable.id, deposit.id));

      logger.warn(
        { depositId: deposit.id, resultCode: ResultCode, resultDesc: ResultDesc },
        "M-Pesa deposit failed"
      );
    }

    res.json({ ResultCode: 0, ResultDesc: "Received" });
  } catch (err) {
    logger.error({ err }, "Error processing M-Pesa callback");
    res.json({ ResultCode: 1, ResultDesc: "Error processing callback" });
  }
});

// GET /api/payments/mpesa/deposit-status/:depositId — Check deposit status
router.get("/payments/mpesa/deposit-status/:depositId", optionalAuth, async (req, res): Promise<void> => {
  try {
    const depositId = parseInt(req.params.depositId, 10);
    const userId = req.user?.userId ?? 1;

    const deposits = await db.select().from(depositsTable)
      .where(and(eq(depositsTable.id, depositId), eq(depositsTable.userId, userId)));
    const deposit = deposits[0];

    if (!deposit) {
      res.status(404).json({ error: "Deposit not found" });
      return;
    }

    res.json({
      id: deposit.id,
      amount: deposit.amount,
      method: deposit.method,
      status: deposit.status,
      mpesaReceiptNumber: deposit.mpesaReceiptNumber,
      createdAt: deposit.createdAt.toISOString(),
      completedAt: deposit.completedAt?.toISOString() || null,
    });
  } catch (err) {
    logger.error({ err }, "Error fetching deposit status");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
