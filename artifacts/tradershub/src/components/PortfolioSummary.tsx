import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import axios from "axios";

interface PortfolioStats {
  totalBalance: number;
  totalDeposited: number;
  totalPnl: number;
  unrealizedPnl: number;
  realizedPnl: number;
  openTradesCount: number;
  closedTradesCount: number;
  winRate: string;
  totalTrades: number;
}

/**
 * Portfolio summary component with live stats and smooth animations
 */
export const PortfolioSummary: React.FC = () => {
  const [stats, setStats] = useState<PortfolioStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await axios.get("/api/trades/portfolio-summary");
        setStats(res.data);
      } catch (err) {
        console.error("Error fetching portfolio summary:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
    const interval = setInterval(fetchStats, 5000);

    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return <div className="text-gray-400">Loading portfolio...</div>;
  }

  if (!stats) {
    return <div className="text-red-400">Failed to load portfolio</div>;
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  };

  return (
    <motion.div
      className="grid grid-cols-1 md:grid-cols-3 gap-4"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <motion.div variants={itemVariants}>
        <Card className="p-6 border-gray-700 bg-gray-900">
          <p className="text-sm text-gray-400">Total Balance</p>
          <p className="text-3xl font-bold text-white">${stats.totalBalance.toFixed(2)}</p>
        </Card>
      </motion.div>

      <motion.div variants={itemVariants}>
        <Card className="p-6 border-gray-700 bg-gray-900">
          <p className="text-sm text-gray-400">Total P&L</p>
          <p
            className={`text-3xl font-bold ${
              stats.totalPnl >= 0 ? "text-green-500" : "text-red-500"
            }`}
          >
            ${stats.totalPnl.toFixed(2)}
          </p>
        </Card>
      </motion.div>

      <motion.div variants={itemVariants}>
        <Card className="p-6 border-gray-700 bg-gray-900">
          <p className="text-sm text-gray-400">Win Rate</p>
          <p className="text-3xl font-bold text-blue-500">{stats.winRate}%</p>
          <p className="text-xs text-gray-500 mt-2">{stats.totalTrades} trades</p>
        </Card>
      </motion.div>

      <motion.div variants={itemVariants}>
        <Card className="p-6 border-gray-700 bg-gray-900">
          <p className="text-sm text-gray-400">Unrealized P&L</p>
          <p
            className={`text-2xl font-bold ${
              stats.unrealizedPnl >= 0 ? "text-green-500" : "text-red-500"
            }`}
          >
            ${stats.unrealizedPnl.toFixed(2)}
          </p>
        </Card>
      </motion.div>

      <motion.div variants={itemVariants}>
        <Card className="p-6 border-gray-700 bg-gray-900">
          <p className="text-sm text-gray-400">Open Positions</p>
          <p className="text-3xl font-bold text-white">{stats.openTradesCount}</p>
        </Card>
      </motion.div>

      <motion.div variants={itemVariants}>
        <Card className="p-6 border-gray-700 bg-gray-900">
          <p className="text-sm text-gray-400">Closed Trades</p>
          <p className="text-3xl font-bold text-white">{stats.closedTradesCount}</p>
        </Card>
      </motion.div>
    </motion.div>
  );
};
