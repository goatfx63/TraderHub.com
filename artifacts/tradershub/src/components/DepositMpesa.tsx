import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import axios from "axios";

interface DepositMpesaProps {
  onSuccess?: () => void;
}

/**
 * M-Pesa deposit component with smooth animations
 * Handles STK push initiation and status polling
 */
export const DepositMpesa: React.FC<DepositMpesaProps> = ({ onSuccess }) => {
  const [phoneNumber, setPhoneNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [depositId, setDepositId] = useState<number | null>(null);
  const [status, setStatus] = useState<"idle" | "pending" | "success" | "failed">("idle");
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await axios.post("/api/payments/mpesa/stkpush", {
        phoneNumber,
        amount: parseFloat(amount),
      });

      setDepositId(response.data.depositId);
      setStatus("pending");
      toast({
        title: "STK Push Sent",
        description: "Check your phone and complete the payment",
      });

      // Poll for deposit status every 5 seconds
      const pollInterval = setInterval(async () => {
        try {
          const statusRes = await axios.get(
            `/api/payments/mpesa/deposit-status/${response.data.depositId}`
          );

          if (statusRes.data.status === "completed") {
            setStatus("success");
            toast({
              title: "Deposit Successful",
              description: `$${amount} added to your wallet`,
            });
            clearInterval(pollInterval);
            setTimeout(() => {
              onSuccess?.();
              setPhoneNumber("");
              setAmount("");
              setStatus("idle");
            }, 2000);
          } else if (statusRes.data.status === "failed") {
            setStatus("failed");
            toast({
              title: "Deposit Failed",
              description: "Payment was not completed",
              variant: "destructive",
            });
            clearInterval(pollInterval);
          }
        } catch (err) {
          // Continue polling on error
        }
      }, 5000);

      // Stop polling after 5 minutes
      setTimeout(() => clearInterval(pollInterval), 300000);
    } catch (err: any) {
      toast({
        title: "Error",
        description: err.response?.data?.error || "Failed to initiate payment",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
      >
        <Card className="p-6 border-gray-700 bg-gray-900">
          <h3 className="mb-4 text-lg font-semibold text-white">M-Pesa Deposit</h3>

          {status === "idle" && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Phone Number
                </label>
                <Input
                  type="tel"
                  placeholder="+254712345678"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="bg-gray-800 border-gray-700 text-white"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Amount (USD)
                </label>
                <Input
                  type="number"
                  placeholder="100"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="bg-gray-800 border-gray-700 text-white"
                  min="10"
                  max="50000"
                  step="0.01"
                  required
                />
              </div>
              <Button
                type="submit"
                disabled={loading || !phoneNumber || !amount}
                className="w-full bg-green-600 hover:bg-green-700"
              >
                {loading ? "Processing..." : "Send STK Push"}
              </Button>
            </form>
          )}

          {status === "pending" && (
            <motion.div className="text-center space-y-4">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                className="inline-block"
              >
                <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full" />
              </motion.div>
              <p className="text-gray-300">Waiting for M-Pesa confirmation...</p>
              <p className="text-sm text-gray-400">Amount: ${amount}</p>
            </motion.div>
          )}

          {status === "success" && (
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="text-center space-y-2"
            >
              <div className="text-4xl text-green-500">✓</div>
              <p className="text-green-500 font-semibold">Deposit Successful!</p>
              <p className="text-gray-400">Your wallet has been updated</p>
            </motion.div>
          )}

          {status === "failed" && (
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="text-center space-y-2"
            >
              <div className="text-4xl text-red-500">✕</div>
              <p className="text-red-500 font-semibold">Payment Failed</p>
              <Button
                onClick={() => setStatus("idle")}
                className="w-full mt-4 bg-gray-700 hover:bg-gray-600"
              >
                Try Again
              </Button>
            </motion.div>
          )}
        </Card>
      </motion.div>
    </AnimatePresence>
  );
};
