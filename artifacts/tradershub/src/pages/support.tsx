import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { MessageCircle, Mail, Clock, CheckCircle2, HelpCircle, Zap, Shield, TrendingUp } from "lucide-react";
import { motion } from "framer-motion";

const faqs = [
  { q: "How do I make my first trade?", a: "Navigate to the Trade page, select a market from the symbol selector, choose Buy or Sell, set your volume (lot size), optionally set take profit and stop loss levels, then click the trade button. Your position will appear in the Open Positions table below the chart." },
  { q: "What is leverage and how does it work?", a: "Leverage allows you to control a larger position with a smaller amount of capital. For example, 1:100 leverage means you can open a $10,000 trade with only $100 in margin. While leverage amplifies gains, it also amplifies losses, so always use appropriate risk management." },
  { q: "How are AI signals generated?", a: "Our AI engine analyzes hundreds of technical indicators, price action patterns, volume data, and market sentiment in real-time. Signals are rated by strength (Weak, Moderate, Strong, Very Strong) and confidence percentage, giving you clear actionable intelligence." },
  { q: "How do I deposit and withdraw funds?", a: "Go to the Deposit page to add funds via card, bank transfer, or cryptocurrency. Withdrawals can be initiated from the Withdraw page. Card deposits are instant, while bank transfers take 1-3 business days. Cryptocurrency deposits take approximately 30 minutes." },
  { q: "What is margin and free margin?", a: "Margin is the collateral held to keep your open positions active. Free margin is the amount available to open new positions. If your free margin drops to zero, you may receive a margin call and your positions could be closed automatically." },
  { q: "How is the P&L calculated?", a: "For a BUY trade: P&L = (Close Price - Open Price) × Volume. For a SELL trade: P&L = (Open Price - Close Price) × Volume. Unrealized P&L is the current profit/loss on open positions. Realized P&L is the final profit/loss after a position is closed." },
  { q: "Is my data and money safe?", a: "TradersHub uses 256-bit SSL encryption, two-factor authentication, and bank-grade security protocols. This is a trading simulator — no real money is involved. Your data is stored securely and never shared with third parties." },
  { q: "How do I read the leaderboard?", a: "The leaderboard ranks traders by total P&L. Tiers (Bronze, Silver, Gold, Platinum, Diamond) are awarded based on performance milestones. Win rate and total trades are also shown to give a complete picture of each trader's performance." },
];

export default function Support() {
  const { toast } = useToast();
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("general");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = () => {
    if (!subject || !message) { toast({ title: "Please fill all fields", variant: "destructive" }); return; }
    setSent(true);
    toast({ title: "Message sent!", description: "Our team will respond within 24 hours." });
    setSubject(""); setMessage(""); setCategory("general");
    setTimeout(() => setSent(false), 3000);
  };

  const contactOptions = [
    { icon: MessageCircle, label: "Live Chat", desc: "Usually replies in < 5 min", badge: "Online", color: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" },
    { icon: Mail, label: "Email Support", desc: "Response in 24 hours", badge: "24/7", color: "bg-primary/20 text-primary border-primary/30" },
    { icon: Clock, label: "Response Time", desc: "Average 2 hours", badge: "Fast", color: "bg-secondary text-muted-foreground border-white/10" },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Support</h1>
        <p className="text-muted-foreground text-sm mt-1">We are here to help you succeed</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {contactOptions.map(({ icon: Icon, label, desc, badge, color }) => (
          <Card key={label} className="glass border-white/10 text-center">
            <CardContent className="pt-6 pb-4">
              <div className="flex items-center justify-center mb-3">
                <div className="p-3 bg-white/5 rounded-full"><Icon className="w-6 h-6 text-primary" /></div>
              </div>
              <p className="font-semibold text-sm">{label}</p>
              <p className="text-xs text-muted-foreground mt-1">{desc}</p>
              <Badge className={`text-xs mt-2 ${color}`}>{badge}</Badge>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* FAQ */}
        <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
          <Card className="glass border-white/10 h-fit">
            <CardHeader>
              <CardTitle className="text-base font-medium flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-primary" /> Frequently Asked Questions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Accordion type="single" collapsible className="space-y-1">
                {faqs.map((faq, i) => (
                  <AccordionItem key={i} value={`faq-${i}`} className="border-white/5" data-testid={`accordion-faq-${i}`}>
                    <AccordionTrigger className="text-sm text-left hover:text-primary hover:no-underline py-3">
                      {faq.q}
                    </AccordionTrigger>
                    <AccordionContent className="text-sm text-muted-foreground pb-3 leading-relaxed">
                      {faq.a}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        </motion.div>

        {/* Contact Form */}
        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
          <Card className="glass border-white/10">
            <CardHeader>
              <CardTitle className="text-base font-medium flex items-center gap-2">
                <Mail className="w-4 h-4 text-primary" /> Send us a Message
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger data-testid="select-category" className="bg-secondary/40 border-white/10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-white/10">
                    {[
                      { value: "general", label: "General Inquiry" },
                      { value: "trading", label: "Trading Issue" },
                      { value: "account", label: "Account & Profile" },
                      { value: "payments", label: "Deposits & Withdrawals" },
                      { value: "technical", label: "Technical Problem" },
                      { value: "signals", label: "AI Signals" },
                    ].map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Subject</Label>
                <Input
                  data-testid="input-support-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Briefly describe your issue..."
                  className="bg-secondary/40 border-white/10"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Message</Label>
                <Textarea
                  data-testid="textarea-support-message"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Please provide as much detail as possible..."
                  rows={5}
                  className="bg-secondary/40 border-white/10 resize-none"
                />
              </div>
              <Button
                data-testid="button-send-message"
                onClick={handleSubmit}
                className={sent ? "w-full bg-emerald-500 hover:bg-emerald-600 text-white font-semibold" : "w-full bg-primary text-background font-semibold"}
              >
                {sent ? <><CheckCircle2 className="w-4 h-4 mr-2" /> Sent!</> : <><Mail className="w-4 h-4 mr-2" /> Send Message</>}
              </Button>

              <div className="flex items-center gap-3 p-3 rounded-xl bg-secondary/30 border border-white/5">
                <Shield className="w-4 h-4 text-primary shrink-0" />
                <p className="text-xs text-muted-foreground">
                  Your message is encrypted and handled by our support team with full confidentiality.
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
