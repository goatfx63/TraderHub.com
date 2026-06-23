import { motion } from "framer-motion";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Activity, TrendingUp, ShieldCheck, Zap, ArrowRight, BrainCircuit, BarChart2, Lock } from "lucide-react";

export default function Landing() {
  return (
    <div className="min-h-[100dvh] bg-background text-foreground overflow-hidden selection:bg-primary/30 relative">
      <div className="absolute inset-0 z-0 opacity-10 pointer-events-none overflow-hidden flex items-center justify-center">
        <motion.svg viewBox="0 0 1000 500" className="w-[150%] h-[150%] stroke-primary opacity-30" preserveAspectRatio="none"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 2 }}>
          <motion.path d="M 0,400 L 100,380 L 200,420 L 300,250 L 400,320 L 500,200 L 600,280 L 700,150 L 800,220 L 900,100 L 1000,180"
            fill="none" strokeWidth="3"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 4, ease: "easeInOut" }} />
        </motion.svg>
      </div>

      <header className="relative z-10 border-b border-border/50 bg-background/50 backdrop-blur-xl">
        <div className="container mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/20 text-primary flex items-center justify-center border border-primary/30 shadow-[0_0_15px_rgba(var(--primary),0.3)]">
              <Activity className="w-6 h-6" />
            </div>
            <span className="font-bold text-xl tracking-tight glow-text">TradersHub</span>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" asChild className="hidden md:inline-flex hover:text-primary">
              <Link href="/login">Sign In</Link>
            </Button>
            <Button asChild className="shadow-[0_0_20px_rgba(var(--primary),0.4)]">
              <Link href="/register">
                Get Started Free
                <ArrowRight className="ml-1.5 w-4 h-4" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="relative z-10 pt-24 pb-32">
        <div className="container mx-auto px-6">
          <div className="max-w-4xl mx-auto text-center space-y-8">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full glass text-sm font-medium text-primary border-primary/20">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              Next-Generation Trading Simulation
            </motion.div>

            <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
              className="text-5xl md:text-7xl font-bold tracking-tighter">
              Trade with <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-blue-400 glow-text">Precision.</span>
              <br />Execute with Power.
            </motion.h1>

            <motion.p initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
              className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto">
              Professional-grade simulation tools, real-time AI signals, live candlestick charts with drawing tools, and an AI that trades on your behalf — built for those who take trading seriously.
            </motion.p>

            {/* Balance pills */}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}
              className="flex items-center justify-center gap-4 flex-wrap">
              <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-sm">
                <span className="text-primary font-bold">$10,000</span>
                <span className="text-muted-foreground">Free Demo Balance</span>
              </div>
              <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 text-sm">
                <span className="font-bold">Demo + Real</span>
                <span className="text-muted-foreground">Account Types</span>
              </div>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
              className="pt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" className="w-full sm:w-auto text-lg h-14 px-8 shadow-[0_0_30px_rgba(var(--primary),0.5)] group" asChild>
                <Link href="/register">
                  Start Trading Free
                  <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="w-full sm:w-auto text-lg h-14 px-8 glass hover:bg-white/5 border-white/10" asChild>
                <Link href="/login">Sign In</Link>
              </Button>
            </motion.div>
          </div>

          <div className="mt-24 grid md:grid-cols-3 gap-8">
            <FeatureCard icon={BarChart2} title="Live Candlestick Charts"
              description="Real-time OHLC candles updating every second with professional drawing tools — trend lines, horizontal lines, boxes, and more."
              delay={0.5} />
            <FeatureCard icon={BrainCircuit} title="ARIA AI Auto-Trade"
              description="Let ARIA trade on your behalf using MA crossovers and RSI signals, or review signals and execute manually."
              delay={0.6} />
            <FeatureCard icon={Lock} title="Demo & Real Accounts"
              description="Each user has $10,000 demo and a real account. Practice risk-free on demo, then switch to your real account anytime."
              delay={0.7} />
          </div>

          <div className="mt-16 grid md:grid-cols-3 gap-8">
            <FeatureCard icon={TrendingUp} title="Individual P&L Tracking"
              description="Every trade is tracked per-user. Your profit/loss, open positions, and trade history are completely private."
              delay={0.8} />
            <FeatureCard icon={ShieldCheck} title="Secure Auth + OTP"
              description="Register with email and verify with a 6-digit OTP. JWT sessions keep your account secure across sessions."
              delay={0.9} />
            <FeatureCard icon={Zap} title="Admin Dashboard"
              description="Admins can view all users, edit demo/real balances, and monitor all trades across the platform."
              delay={1.0} />
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-border/50 py-8 text-center text-sm text-muted-foreground">
        <p>TradersHub · Simulation Platform Only · No Real Money Involved</p>
      </footer>
    </div>
  );
}

function FeatureCard({ icon: Icon, title, description, delay }: { icon: any; title: string; description: string; delay: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}
      className="glass p-8 rounded-2xl border border-white/5 hover:border-primary/30 transition-colors group">
      <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
        <Icon className="w-7 h-7 text-primary" />
      </div>
      <h3 className="text-xl font-semibold mb-3">{title}</h3>
      <p className="text-muted-foreground leading-relaxed">{description}</p>
    </motion.div>
  );
}
