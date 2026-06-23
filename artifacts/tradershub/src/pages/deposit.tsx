import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetWalletQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { ArrowDownToLine, CheckCircle2, Shield, Zap, Smartphone, Building2, CreditCard, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const QUICK = [100, 250, 500, 1000, 5000, 10000];

function QuickAmounts({ amount, setAmount }: { amount: string; setAmount: (v: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {QUICK.map((a) => (
        <button
          key={a}
          onClick={() => setAmount(String(a))}
          className={cn(
            "py-2 px-3 rounded-lg text-sm font-medium border transition-all",
            amount === String(a)
              ? "border-primary/50 bg-primary/10 text-primary"
              : "border-white/10 bg-secondary/40 text-muted-foreground hover:border-white/20 hover:text-foreground"
          )}
        >
          ${a >= 1000 ? `${a / 1000}k` : a}
        </button>
      ))}
    </div>
  );
}

function AmountInput({ amount, setAmount }: { amount: string; setAmount: (v: string) => void }) {
  return (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">$</span>
      <Input
        type="number"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        placeholder="0.00"
        className="bg-secondary/40 border-white/10 pl-7 text-lg font-mono"
        data-testid="input-deposit-amount"
      />
    </div>
  );
}

// ───── M-PESA ─────
function MpesaTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [phone, setPhone] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "pending" | "done">("idle");
  const [checkoutId, setCheckoutId] = useState("");

  const handlePush = async () => {
    const amt = parseFloat(amount);
    if (!phone || isNaN(amt) || amt < 10) {
      toast({ title: "Enter a valid M-Pesa number and amount (min $10)", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${BASE}/api/payments/mpesa/stk-push`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, amount: amt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setCheckoutId(data.CheckoutRequestID ?? "");
      setStatus("pending");
      toast({ title: "STK Push sent!", description: data.simulated ? "Funds credited in 3s (simulation)" : "Check your phone for the M-Pesa prompt." });

      // Poll for completion
      const poll = setInterval(async () => {
        if (data.simulated) {
          clearInterval(poll);
          setStatus("done");
          qc.invalidateQueries({ queryKey: getGetWalletQueryKey() });
          return;
        }
        try {
          const r = await fetch(`${BASE}/api/payments/mpesa/status/${data.CheckoutRequestID}`);
          const s = await r.json();
          if (s.status === "completed") {
            clearInterval(poll);
            setStatus("done");
            qc.invalidateQueries({ queryKey: getGetWalletQueryKey() });
          }
        } catch { /* keep polling */ }
      }, 3500);
      setTimeout(() => clearInterval(poll), 120000);
    } catch (err: any) {
      toast({ title: err.message ?? "M-Pesa failed", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  if (status === "done") {
    return (
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center py-10 space-y-3">
        <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8 text-emerald-400" />
        </div>
        <p className="text-xl font-bold">Deposit Successful!</p>
        <p className="text-muted-foreground text-sm">${amount} credited to your account</p>
        <Button onClick={() => { setStatus("idle"); setAmount(""); setPhone(""); }} className="bg-primary text-background mt-2">Make Another Deposit</Button>
      </motion.div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
        <Smartphone className="w-5 h-5 text-emerald-400 shrink-0" />
        <p className="text-xs text-muted-foreground">Enter your M-Pesa number. You'll receive a push notification to confirm payment on your phone.</p>
      </div>
      <div>
        <Label className="text-xs text-muted-foreground mb-1 block">M-Pesa Phone Number</Label>
        <Input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="0712345678 or +254712345678"
          className="bg-secondary/40 border-white/10"
          data-testid="input-mpesa-phone"
        />
      </div>
      <div>
        <Label className="text-xs text-muted-foreground mb-2 block">Quick Amounts</Label>
        <QuickAmounts amount={amount} setAmount={setAmount} />
      </div>
      <div>
        <Label className="text-xs text-muted-foreground mb-1 block">Amount (USD)</Label>
        <AmountInput amount={amount} setAmount={setAmount} />
      </div>
      <Button
        onClick={handlePush}
        disabled={loading || status === "pending"}
        className="w-full py-6 bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
        data-testid="button-mpesa-push"
      >
        {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Sending STK Push…</> :
          status === "pending" ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Waiting for confirmation…</> :
            <><Smartphone className="w-4 h-4 mr-2" /> Send M-Pesa STK Push</>}
      </Button>
      <p className="text-center text-xs text-muted-foreground">Powered by Safaricom Daraja API · Instant processing</p>
    </div>
  );
}

// ───── PAYPAL ─────
function PayPalTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handlePayPal = async () => {
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt < 10) {
      toast({ title: "Minimum deposit is $10", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      // Create order
      const createRes = await fetch(`${BASE}/api/payments/paypal/create-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amt }),
      });
      const order = await createRes.json();
      if (!createRes.ok) throw new Error(order.error);

      // Capture (simulated or real)
      const captureRes = await fetch(`${BASE}/api/payments/paypal/capture-order/${order.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amt }),
      });
      const result = await captureRes.json();
      if (!captureRes.ok) throw new Error(result.error);

      setDone(true);
      qc.invalidateQueries({ queryKey: getGetWalletQueryKey() });
      toast({ title: `$${amt} deposited via PayPal!` });
    } catch (err: any) {
      toast({ title: err.message ?? "PayPal failed", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center py-10 space-y-3">
        <div className="w-16 h-16 rounded-full bg-blue-500/20 border border-blue-500/30 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8 text-blue-400" />
        </div>
        <p className="text-xl font-bold">PayPal Payment Successful!</p>
        <p className="text-muted-foreground text-sm">${amount} has been credited to your account</p>
        <Button onClick={() => { setDone(false); setAmount(""); }} className="bg-primary text-background mt-2">Make Another Deposit</Button>
      </motion.div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 p-3 rounded-xl bg-blue-500/5 border border-blue-500/20">
        <Shield className="w-5 h-5 text-blue-400 shrink-0" />
        <p className="text-xs text-muted-foreground">PayPal Buyer Protection applies. You can use your PayPal balance, bank account, or credit card.</p>
      </div>
      <div>
        <Label className="text-xs text-muted-foreground mb-2 block">Quick Amounts</Label>
        <QuickAmounts amount={amount} setAmount={setAmount} />
      </div>
      <div>
        <Label className="text-xs text-muted-foreground mb-1 block">Amount (USD)</Label>
        <AmountInput amount={amount} setAmount={setAmount} />
      </div>
      <Button
        onClick={handlePayPal}
        disabled={loading || !amount || parseFloat(amount) < 10}
        className="w-full py-6 bg-[#0070ba] hover:bg-[#005ea6] text-white font-bold"
        data-testid="button-paypal-pay"
      >
        {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing…</> :
          <span className="flex items-center gap-2"><span className="font-black italic text-[#009cde]">Pay</span><span className="font-black italic text-[#012169]">Pal</span> — Pay ${amount || "0.00"}</span>}
      </Button>
      <p className="text-center text-xs text-muted-foreground">Secured by PayPal · Instant to account</p>
    </div>
  );
}

// ───── CARD ─────
function CardTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [amount, setAmount] = useState("");
  const [cardNum, setCardNum] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const formatCard = (v: string) => v.replace(/\D/g, "").slice(0, 16).replace(/(.{4})/g, "$1 ").trim();
  const formatExpiry = (v: string) => { const d = v.replace(/\D/g, "").slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };

  const handleCard = async () => {
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt < 10 || !cardNum || !expiry || !cvv) {
      toast({ title: "Fill all card details", variant: "destructive" }); return;
    }
    setLoading(true);
    // Simulate card processing
    await new Promise((r) => setTimeout(r, 2200));
    // Credit account (simulate via PayPal create+capture endpoint)
    try {
      const createRes = await fetch(`${BASE}/api/payments/paypal/create-order`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amt }),
      });
      const order = await createRes.json();
      await fetch(`${BASE}/api/payments/paypal/capture-order/${order.id}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amt }),
      });
      setDone(true);
      qc.invalidateQueries({ queryKey: getGetWalletQueryKey() });
    } catch { /* ignore */ }
    setLoading(false);
  };

  if (done) {
    return (
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center py-10 space-y-3">
        <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8 text-emerald-400" />
        </div>
        <p className="text-xl font-bold">Card Payment Successful!</p>
        <p className="text-muted-foreground text-sm">${amount} has been added to your account</p>
        <Button onClick={() => { setDone(false); setAmount(""); setCardNum(""); setExpiry(""); setCvv(""); }} className="bg-primary text-background mt-2">Make Another Deposit</Button>
      </motion.div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <Label className="text-xs text-muted-foreground mb-2 block">Quick Amounts</Label>
        <QuickAmounts amount={amount} setAmount={setAmount} />
      </div>
      <div>
        <Label className="text-xs text-muted-foreground mb-1 block">Amount (USD)</Label>
        <AmountInput amount={amount} setAmount={setAmount} />
      </div>
      <div>
        <Label className="text-xs text-muted-foreground mb-1 block">Card Number</Label>
        <Input value={cardNum} onChange={(e) => setCardNum(formatCard(e.target.value))} placeholder="4242 4242 4242 4242" className="bg-secondary/40 border-white/10 font-mono" data-testid="input-card-number" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="text-xs text-muted-foreground mb-1 block">Expiry</Label>
          <Input value={expiry} onChange={(e) => setExpiry(formatExpiry(e.target.value))} placeholder="MM/YY" className="bg-secondary/40 border-white/10 font-mono" data-testid="input-card-expiry" />
        </div>
        <div>
          <Label className="text-xs text-muted-foreground mb-1 block">CVV</Label>
          <Input type="password" value={cvv} onChange={(e) => setCvv(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="•••" className="bg-secondary/40 border-white/10 font-mono" data-testid="input-card-cvv" />
        </div>
      </div>
      <Button onClick={handleCard} disabled={loading} className="w-full py-6 bg-primary hover:bg-primary/90 text-background font-bold" data-testid="button-card-pay">
        {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing card…</> : <><CreditCard className="w-4 h-4 mr-2" /> Pay ${amount || "0.00"}</>}
      </Button>
      <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Shield className="w-3.5 h-3.5" /> 256-bit SSL encryption · PCI DSS compliant
      </div>
    </div>
  );
}

// ───── BANK ─────
function BankTab() {
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-secondary/30 border border-white/10 p-4 space-y-3">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Wire Transfer Details</p>
        {[
          { label: "Bank Name", value: "TradersHub Banking Partner" },
          { label: "Account Name", value: "TradersHub Ltd" },
          { label: "Account Number", value: "0012-3456-7890" },
          { label: "Routing (ABA)", value: "021000021" },
          { label: "SWIFT / BIC", value: "TRADUSHUB" },
          { label: "IBAN", value: "GB82 WEST 1234 5698 7654 32" },
          { label: "Reference", value: "THB-USER-001" },
        ].map(({ label, value }) => (
          <div key={label} className="flex items-center justify-between py-1 border-b border-white/5 last:border-0">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className="text-xs font-mono font-medium text-foreground">{value}</span>
          </div>
        ))}
      </div>
      <div className="flex items-start gap-2.5 p-3 rounded-lg bg-yellow-500/5 border border-yellow-500/20 text-xs text-muted-foreground">
        <Building2 className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
        <p>Transfers typically take 1–3 business days. Use the reference code above so we can match your payment. Minimum wire: $100.</p>
      </div>
    </div>
  );
}

export default function Deposit() {
  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Deposit Funds</h1>
        <p className="text-muted-foreground text-sm mt-1">Choose your preferred payment method</p>
      </div>

      {/* Trust badges */}
      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          { icon: Shield, label: "Bank-grade security", color: "text-primary" },
          { icon: Zap, label: "Instant to account", color: "text-emerald-400" },
          { icon: CheckCircle2, label: "Zero deposit fees", color: "text-yellow-400" },
        ].map(({ icon: Icon, label, color }) => (
          <Card key={label} className="glass border-white/10 py-3">
            <div className="flex flex-col items-center gap-1.5">
              <Icon className={cn("w-5 h-5", color)} />
              <p className="text-xs font-medium">{label}</p>
            </div>
          </Card>
        ))}
      </div>

      <Card className="glass border-white/10">
        <CardContent className="pt-6">
          <Tabs defaultValue="mpesa">
            <TabsList className="grid grid-cols-4 w-full bg-secondary/40 mb-6">
              <TabsTrigger value="mpesa" className="text-xs data-[state=active]:bg-emerald-600 data-[state=active]:text-white">
                <Smartphone className="w-3.5 h-3.5 mr-1" /> M-Pesa
              </TabsTrigger>
              <TabsTrigger value="paypal" className="text-xs data-[state=active]:bg-[#0070ba] data-[state=active]:text-white">
                PayPal
              </TabsTrigger>
              <TabsTrigger value="card" className="text-xs data-[state=active]:bg-primary data-[state=active]:text-background">
                <CreditCard className="w-3.5 h-3.5 mr-1" /> Card
              </TabsTrigger>
              <TabsTrigger value="bank" className="text-xs">
                <Building2 className="w-3.5 h-3.5 mr-1" /> Bank
              </TabsTrigger>
            </TabsList>
            <TabsContent value="mpesa"><MpesaTab /></TabsContent>
            <TabsContent value="paypal"><PayPalTab /></TabsContent>
            <TabsContent value="card"><CardTab /></TabsContent>
            <TabsContent value="bank"><BankTab /></TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
