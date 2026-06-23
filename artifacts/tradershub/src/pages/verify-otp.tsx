import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link, useLocation, useSearch } from "wouter";
import { Activity, ShieldCheck, RefreshCw, Mail, Lock, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
const OTP_LENGTH = 6;
const EXPIRY_SECONDS = 900; // 15 minutes

export default function VerifyOtp() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const userId = Number(params.get("userId"));
  const prefillOtp = params.get("otp") ?? "";
  const emailParam = params.get("email") ?? "";

  const { setAuth } = useAppStore();
  const { toast } = useToast();

  const [digits, setDigits] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(60);
  const [expiry, setExpiry] = useState(EXPIRY_SECONDS);
  const [success, setSuccess] = useState(false);
  const [shake, setShake] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Pre-fill from URL
  useEffect(() => {
    if (prefillOtp && prefillOtp.length === OTP_LENGTH) {
      setDigits(prefillOtp.split(""));
    }
  }, [prefillOtp]);

  // Resend countdown
  useEffect(() => {
    if (resendCountdown <= 0) return;
    const t = setTimeout(() => setResendCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCountdown]);

  // OTP expiry countdown
  useEffect(() => {
    if (expiry <= 0 || success) return;
    const t = setTimeout(() => setExpiry((e) => e - 1), 1000);
    return () => clearTimeout(t);
  }, [expiry, success]);

  const otp = digits.join("");
  const maskedEmail = emailParam
    ? emailParam.replace(/^(.{2})(.*)(@.*)$/, (_, a, b, c) => a + "*".repeat(Math.min(b.length, 4)) + c)
    : "your email";

  const fmtTime = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const handleDigitChange = (i: number, val: string) => {
    const clean = val.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[i] = clean;
    setDigits(next);
    if (clean && i < OTP_LENGTH - 1) inputRefs.current[i + 1]?.focus();
    if (next.join("").length === OTP_LENGTH) verify(next.join(""));
  };

  const handleKeyDown = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      inputRefs.current[i - 1]?.focus();
    }
    if (e.key === "ArrowLeft" && i > 0) inputRefs.current[i - 1]?.focus();
    if (e.key === "ArrowRight" && i < OTP_LENGTH - 1) inputRefs.current[i + 1]?.focus();
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (text.length > 0) {
      const next = [...Array(OTP_LENGTH).fill("")];
      text.split("").forEach((c, i) => { next[i] = c; });
      setDigits(next);
      inputRefs.current[Math.min(text.length, OTP_LENGTH - 1)]?.focus();
      if (text.length === OTP_LENGTH) verify(text);
    }
  };

  const verify = async (code: string) => {
    if (code.length !== OTP_LENGTH || !userId || loading) return;
    setLoading(true);
    try {
      const res = await fetch(`${BASE}/api/auth/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, otp: code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setShake(true);
        setDigits(Array(OTP_LENGTH).fill(""));
        setTimeout(() => { setShake(false); inputRefs.current[0]?.focus(); }, 600);
        toast({ title: "Invalid code", description: data.error ?? "Please try again.", variant: "destructive" });
        return;
      }
      setSuccess(true);
      setAuth(data.token, data.user);
      setTimeout(() => navigate("/dashboard"), 1200);
    } catch {
      toast({ title: "Network error", description: "Please check your connection.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!userId || resendCountdown > 0) return;
    setResending(true);
    try {
      const res = await fetch(`${BASE}/api/auth/resend-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) { toast({ title: "Failed to resend", description: data.error, variant: "destructive" }); return; }
      const newOtp = data.demoOtp as string;
      setDigits(newOtp.split(""));
      setResendCountdown(60);
      setExpiry(EXPIRY_SECONDS);
      toast({ title: "Code resent", description: "A new verification code has been sent." });
    } catch {
      toast({ title: "Network error", variant: "destructive" });
    } finally {
      setResending(false); }
  };

  return (
    <div className="min-h-[100dvh] bg-background flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background elements */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/5 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-blue-500/5 rounded-full blur-3xl" />
        {/* Grid */}
        <div className="absolute inset-0 opacity-[0.03]"
          style={{ backgroundImage: "linear-gradient(hsl(var(--primary)) 1px,transparent 1px),linear-gradient(90deg,hsl(var(--primary)) 1px,transparent 1px)", backgroundSize: "40px 40px" }} />
      </div>

      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
        className="relative z-10 w-full max-w-md">

        {/* Logo */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-primary/20 text-primary flex items-center justify-center border border-primary/30 shadow-[0_0_20px_rgba(var(--primary),0.2)]">
              <Activity className="w-5 h-5" />
            </div>
            <span className="font-bold text-xl tracking-tight">TradersHub</span>
          </Link>
        </div>

        <div className="glass rounded-2xl border border-white/10 overflow-hidden shadow-2xl">
          {/* Top bar */}
          <div className="h-1.5 bg-gradient-to-r from-primary/60 via-primary to-cyan-400" />

          <div className="p-8">
            <AnimatePresence mode="wait">
              {success ? (
                <motion.div key="success" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                  className="text-center py-6 space-y-4">
                  <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 200 }}
                    className="w-20 h-20 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-10 h-10 text-emerald-400" />
                  </motion.div>
                  <h2 className="text-2xl font-bold">Verified!</h2>
                  <p className="text-muted-foreground text-sm">Redirecting to your dashboard…</p>
                  <div className="w-8 h-1 bg-primary rounded-full mx-auto animate-pulse" />
                </motion.div>
              ) : (
                <motion.div key="form" className="space-y-6">
                  {/* Header */}
                  <div className="text-center space-y-3">
                    <div className="relative w-16 h-16 mx-auto">
                      <div className="absolute inset-0 rounded-full bg-primary/10 border border-primary/20 animate-ping opacity-30" />
                      <div className="relative w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
                        <Mail className="w-7 h-7 text-primary" />
                      </div>
                    </div>
                    <div>
                      <h1 className="text-2xl font-bold tracking-tight">Check your email</h1>
                      <p className="text-muted-foreground text-sm mt-1.5">
                        We sent a 6-digit verification code to
                      </p>
                      <p className="font-semibold text-foreground text-sm mt-0.5">{maskedEmail}</p>
                    </div>
                  </div>

                  {/* Expiry bar */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><Lock className="w-3 h-3" /> Code expires in</span>
                      <span className={cn("font-mono font-semibold", expiry < 120 ? "text-red-400" : "text-primary")}>
                        {fmtTime(expiry)}
                      </span>
                    </div>
                    <div className="h-1 rounded-full bg-white/5 overflow-hidden">
                      <motion.div className="h-full rounded-full bg-primary"
                        animate={{ width: `${(expiry / EXPIRY_SECONDS) * 100}%` }}
                        transition={{ duration: 1, ease: "linear" }} />
                    </div>
                  </div>

                  {/* OTP inputs */}
                  <motion.div
                    animate={shake ? { x: [-8, 8, -8, 8, -4, 4, 0] } : {}}
                    transition={{ duration: 0.5 }}
                    className="flex gap-2.5 justify-center"
                    onPaste={handlePaste}
                  >
                    {digits.map((d, i) => (
                      <motion.div key={i}
                        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.05 }}>
                        <input
                          ref={(el) => { inputRefs.current[i] = el; }}
                          type="text"
                          inputMode="numeric"
                          maxLength={1}
                          value={d}
                          onChange={(e) => handleDigitChange(i, e.target.value)}
                          onKeyDown={(e) => handleKeyDown(i, e)}
                          onFocus={(e) => e.target.select()}
                          disabled={loading || success}
                          className={cn(
                            "w-11 h-14 text-center text-xl font-bold rounded-xl border-2 bg-secondary/60 transition-all outline-none",
                            "focus:border-primary focus:bg-primary/5 focus:shadow-[0_0_0_3px_rgba(var(--primary),0.15)]",
                            d ? "border-primary/60 bg-primary/8 text-foreground" : "border-white/10 text-muted-foreground",
                            shake ? "border-red-500/60" : "",
                            "caret-transparent"
                          )}
                        />
                      </motion.div>
                    ))}
                  </motion.div>

                  {/* Hint */}
                  <div className="bg-primary/5 border border-primary/15 rounded-xl px-4 py-3 flex gap-3 items-start">
                    <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Your code is valid for 15 minutes. TradersHub will <span className="text-foreground font-medium">never</span> ask for your code over the phone or chat.
                    </p>
                  </div>

                  {/* Verify button */}
                  <Button className="w-full h-12 font-semibold text-base shadow-[0_0_20px_rgba(var(--primary),0.3)]"
                    onClick={() => verify(otp)}
                    disabled={loading || otp.length !== OTP_LENGTH}>
                    {loading ? (
                      <span className="flex items-center gap-2.5">
                        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        Verifying…
                      </span>
                    ) : (
                      <span className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4" />
                        Verify & Access Account
                      </span>
                    )}
                  </Button>

                  {/* Resend */}
                  <div className="text-center space-y-2">
                    <p className="text-sm text-muted-foreground">Didn't receive the code?</p>
                    <button onClick={handleResend} disabled={resending || resendCountdown > 0}
                      className="flex items-center gap-1.5 text-sm text-primary hover:text-primary/80 mx-auto transition-colors disabled:opacity-40 font-medium">
                      <RefreshCw className={cn("w-3.5 h-3.5", resending && "animate-spin")} />
                      {resendCountdown > 0 ? `Resend in ${resendCountdown}s` : "Resend verification code"}
                    </button>
                  </div>

                  <div className="pt-2 text-center border-t border-white/8">
                    <Link href="/login" className="text-xs text-muted-foreground hover:text-primary transition-colors">
                      ← Back to sign in
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-6">
          Protected by TradersHub Security · 256-bit SSL Encryption
        </p>
      </motion.div>
    </div>
  );
}
