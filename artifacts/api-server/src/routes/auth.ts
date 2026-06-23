import { Router } from "express";
import { db } from "@workspace/db";
import { usersTable, walletsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { hashPassword, comparePassword, generateOtp, signToken } from "../lib/auth.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

// Admin emails — all receive $700 real balance and admin privileges
const ADMIN_EMAILS = new Set(["nyeripublo@gmail.com", "nyeripubo@gmail.com"]);

router.post("/auth/register", async (req, res): Promise<void> => {
  try {
    const { email, password, displayName, username } = req.body as {
      email: string; password: string; displayName: string; username: string;
    };
    if (!email || !password || !displayName || !username) {
      res.status(400).json({ error: "All fields are required" }); return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters" }); return;
    }

    const existing = await db.select().from(usersTable)
      .where(eq(usersTable.email, email.toLowerCase())).limit(1);
    if (existing.length > 0) {
      res.status(409).json({ error: "Email already registered" }); return;
    }

    const existingUsername = await db.select().from(usersTable)
      .where(eq(usersTable.username, username.toLowerCase())).limit(1);
    if (existingUsername.length > 0) {
      res.status(409).json({ error: "Username already taken" }); return;
    }

    const passwordHash = await hashPassword(password);
    const isAdmin = ADMIN_EMAILS.has(email.toLowerCase());
    const otp = generateOtp();
    const otpExpiry = new Date(Date.now() + 15 * 60 * 1000); // 15 mins

    const [user] = await db.insert(usersTable).values({
      email: email.toLowerCase(),
      username: username.toLowerCase(),
      displayName,
      passwordHash,
      isAdmin,
      isVerified: false,
      otpCode: otp,
      otpExpiry,
    }).returning();

    // Create demo wallet ($10,000 for everyone)
    await db.insert(walletsTable).values({
      userId: user.id,
      accountType: "demo",
      balance: 10000,
      totalDeposited: 10000,
      totalWithdrawn: 0,
      totalPnl: 0,
    });

    // Create real wallet ($700 for admin, $0 for others)
    const realBalance = isAdmin ? 700 : 0;
    await db.insert(walletsTable).values({
      userId: user.id,
      accountType: "real",
      balance: realBalance,
      totalDeposited: realBalance,
      totalWithdrawn: 0,
      totalPnl: 0,
    });

    req.log.info({ email, otp }, "User registered — OTP (demo mode, would be emailed)");

    res.status(201).json({
      message: "Account created. Please verify your email with the OTP.",
      userId: user.id,
      // In a real app this would be emailed. For simulation we return it.
      demoOtp: otp,
    });
  } catch (err) {
    req.log.error({ err }, "Error registering user");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/auth/verify-otp", async (req, res): Promise<void> => {
  try {
    const { userId, otp } = req.body as { userId: number; otp: string };
    if (!userId || !otp) {
      res.status(400).json({ error: "userId and otp are required" }); return;
    }

    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }
    if (user.isVerified) { res.status(400).json({ error: "Already verified" }); return; }
    if (!user.otpCode || user.otpCode !== otp) {
      res.status(400).json({ error: "Invalid OTP code" }); return;
    }
    if (user.otpExpiry && user.otpExpiry < new Date()) {
      res.status(400).json({ error: "OTP expired. Please request a new one." }); return;
    }

    await db.update(usersTable).set({
      isVerified: true,
      otpCode: null,
      otpExpiry: null,
    }).where(eq(usersTable.id, userId));

    const token = signToken({ userId: user.id, email: user.email, isAdmin: user.isAdmin });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        username: user.username,
        isAdmin: user.isAdmin,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (err) {
    req.log.error({ err }, "Error verifying OTP");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/auth/resend-otp", async (req, res): Promise<void> => {
  try {
    const { userId } = req.body as { userId: number };
    if (!userId) { res.status(400).json({ error: "userId is required" }); return; }
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }
    if (user.isVerified) { res.status(400).json({ error: "Already verified" }); return; }

    const otp = generateOtp();
    const otpExpiry = new Date(Date.now() + 15 * 60 * 1000);
    await db.update(usersTable).set({ otpCode: otp, otpExpiry }).where(eq(usersTable.id, userId));

    req.log.info({ userId, otp }, "OTP resent (demo mode)");
    res.json({ message: "OTP resent", demoOtp: otp });
  } catch (err) {
    req.log.error({ err }, "Error resending OTP");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post("/auth/login", async (req, res): Promise<void> => {
  try {
    const { email, password } = req.body as { email: string; password: string };
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required" }); return;
    }

    const [user] = await db.select().from(usersTable)
      .where(eq(usersTable.email, email.toLowerCase())).limit(1);
    if (!user || !user.passwordHash) {
      res.status(401).json({ error: "Invalid email or password" }); return;
    }

    const valid = await comparePassword(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Invalid email or password" }); return;
    }

    if (!user.isVerified) {
      // Re-generate OTP for convenience
      const otp = generateOtp();
      const otpExpiry = new Date(Date.now() + 15 * 60 * 1000);
      await db.update(usersTable).set({ otpCode: otp, otpExpiry }).where(eq(usersTable.id, user.id));
      res.status(403).json({
        error: "Email not verified",
        userId: user.id,
        requiresVerification: true,
        demoOtp: otp,
      });
      return;
    }

    const token = signToken({ userId: user.id, email: user.email, isAdmin: user.isAdmin });

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        username: user.username,
        isAdmin: user.isAdmin,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (err) {
    req.log.error({ err }, "Error logging in");
    res.status(500).json({ error: "Internal server error" });
  }
});

router.get("/auth/me", requireAuth, async (req, res): Promise<void> => {
  try {
    const [user] = await db.select().from(usersTable)
      .where(eq(usersTable.id, req.user!.userId)).limit(1);
    if (!user) { res.status(404).json({ error: "User not found" }); return; }
    res.json({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      username: user.username,
      isAdmin: user.isAdmin,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt.toISOString(),
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching me");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
