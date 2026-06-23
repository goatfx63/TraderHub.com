import { useState } from "react";
import { useWithdrawFunds, useGetWallet, getGetWalletQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { ArrowUpFromLine, Building2, Bitcoin, CheckCircle2, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

const methods = [
  { id: "bank", label: "Bank Transfer", icon: Building2, time: "1-3 business days" },
  { id: "crypto", label: "Cryptocurrency", icon: Bitcoin, time: "~30 minutes" },
];

export default function Withdraw() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("bank");
  const [destination, setDestination] = useState("");
  const [success, setSuccess] = useState(false);
  const withdrawFunds = useWithdrawFunds();
  const { data: wallet } = useGetWallet();

  const handleWithdraw = () => {
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) { toast({ title: "Enter a valid amount", variant: "destructive" }); return; }
    if (wallet && amt > wallet.balance) { toast({ title: "Insufficient balance", variant: "destructive" }); return; }
    withdrawFunds.mutate({ data: { amount: amt } }, {
      onSuccess: () => {
        toast({ title: `Withdrawal of $${amt.toLocaleString()} initiated` });
        queryClient.invalidateQueries({ queryKey: getGetWalletQueryKey() });
        setSuccess(true);
        setAmount("");
        setDestination("");
        setTimeout(() => setSuccess(false), 3000);
      },
      onError: () => toast({ title: "Withdrawal failed", variant: "destructive" }),
    });
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Withdraw Funds</h1>
        <p className="text-muted-foreground text-sm mt-1">Transfer funds from your trading account</p>
      </div>

      {wallet && (
        <Card className="glass border-primary/20 bg-primary/5">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Available to withdraw</p>
              <p className="text-2xl font-bold font-mono text-primary" data-testid="text-available-balance">
                ${wallet.balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
            <div className="p-3 bg-primary/20 rounded-full">
              <ArrowUpFromLine className="w-6 h-6 text-primary" />
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="glass border-white/10">
        <CardHeader><CardTitle className="text-base font-medium">Withdrawal Method</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {methods.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                data-testid={`button-method-${m.id}`}
                onClick={() => setMethod(m.id)}
                className={cn(
                  "w-full flex items-center gap-4 p-4 rounded-xl border transition-all text-left",
                  method === m.id ? "border-primary/50 bg-primary/5" : "border-white/10 bg-secondary/30 hover:border-white/20"
                )}
              >
                <div className={cn("p-2.5 rounded-lg", method === m.id ? "bg-primary/20" : "bg-secondary/60")}>
                  <Icon className={cn("w-5 h-5", method === m.id ? "text-primary" : "text-muted-foreground")} />
                </div>
                <div className="flex-1">
                  <p className={cn("font-medium text-sm", method === m.id ? "text-foreground" : "text-muted-foreground")}>{m.label}</p>
                  <p className="text-xs text-muted-foreground">{m.time}</p>
                </div>
                {method === m.id && <div className="w-2 h-2 rounded-full bg-primary" />}
              </button>
            );
          })}
        </CardContent>
      </Card>

      <Card className="glass border-white/10">
        <CardHeader><CardTitle className="text-base font-medium">Withdrawal Details</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">
              {method === "bank" ? "Bank Account / IBAN" : "Wallet Address"}
            </Label>
            <Input
              data-testid="input-destination"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder={method === "bank" ? "Enter IBAN or account number" : "Enter crypto wallet address"}
              className="bg-secondary/40 border-white/10"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Amount (USD)</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">$</span>
              <Input
                data-testid="input-withdraw-amount"
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                max={wallet?.balance}
                className="bg-secondary/40 border-white/10 pl-7 text-lg font-mono"
              />
            </div>
            {wallet && amount && parseFloat(amount) > wallet.balance && (
              <div className="flex items-center gap-1.5 mt-2 text-red-400 text-xs">
                <AlertCircle className="w-3.5 h-3.5" />
                Exceeds available balance of ${wallet.balance.toFixed(2)}
              </div>
            )}
          </div>

          <div className="bg-secondary/30 rounded-xl p-3 text-xs space-y-1">
            <div className="flex justify-between text-muted-foreground">
              <span>Processing fee</span><span>Free</span>
            </div>
            <div className="flex justify-between font-medium">
              <span>You will receive</span>
              <span className="text-primary font-mono">${amount ? parseFloat(amount).toLocaleString(undefined, { minimumFractionDigits: 2 }) : "0.00"}</span>
            </div>
          </div>

          <motion.div whileTap={{ scale: 0.98 }}>
            <Button
              data-testid="button-confirm-withdraw"
              onClick={handleWithdraw}
              disabled={withdrawFunds.isPending || !amount || !destination || parseFloat(amount) <= 0}
              className={cn(
                "w-full py-6 text-base font-bold",
                success ? "bg-emerald-500 hover:bg-emerald-600 text-white" : "bg-destructive hover:bg-destructive/90 text-white"
              )}
            >
              {success ? (
                <><CheckCircle2 className="w-5 h-5 mr-2" /> Withdrawal Initiated!</>
              ) : withdrawFunds.isPending ? "Processing..." : (
                <><ArrowUpFromLine className="w-5 h-5 mr-2" /> Withdraw {amount ? `$${parseFloat(amount).toLocaleString()}` : "Funds"}</>
              )}
            </Button>
          </motion.div>
          <p className="text-center text-xs text-muted-foreground">Minimum withdrawal: $20 • Funds verified within 24 hours</p>
        </CardContent>
      </Card>
    </div>
  );
}
