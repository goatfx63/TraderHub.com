import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import adminRouter from "./admin";
import dashboardRouter from "./dashboard";
import portfolioRouter from "./portfolio";
import tradesRouter from "./trades";
import marketsRouter from "./markets";
import signalsRouter from "./signals";
import walletRouter from "./wallet";
import leaderboardRouter from "./leaderboard";
import aiRouter from "./ai";
import mpesaRouter from "./payments/mpesa";
import paypalRouter from "./payments/paypal";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(adminRouter);
router.use(dashboardRouter);
router.use(portfolioRouter);
router.use(tradesRouter);
router.use(marketsRouter);
router.use(signalsRouter);
router.use(walletRouter);
router.use(leaderboardRouter);
router.use(aiRouter);
router.use(mpesaRouter);
router.use(paypalRouter);

export default router;
