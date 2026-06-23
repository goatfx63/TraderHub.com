import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { User, Bell, TrendingUp, Shield, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";

export default function Settings() {
  const { toast } = useToast();
  const [notifications, setNotifications] = useState({
    email: true, push: true, signals: true, trades: true, news: false, promo: false,
  });
  const [trading, setTrading] = useState({
    defaultLot: "0.1", leverage: "1:100", confirmOrders: true, showPnl: true,
  });

  const handleSave = () => {
    toast({ title: "Settings saved", description: "Your preferences have been updated." });
  };

  const sections = [
    {
      title: "Profile", icon: User,
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            { label: "Display Name", value: "Alex Trader", id: "display-name" },
            { label: "Username", value: "you_alex_trader", id: "username" },
            { label: "Email", value: "alex@tradershub.io", id: "email" },
            { label: "Country", value: "United States", id: "country" },
          ].map(({ label, value, id }) => (
            <div key={id}>
              <Label className="text-xs text-muted-foreground mb-1 block">{label}</Label>
              <Input data-testid={`input-${id}`} defaultValue={value} className="bg-secondary/40 border-white/10" />
            </div>
          ))}
          <div className="sm:col-span-2">
            <Label className="text-xs text-muted-foreground mb-1 block">Bio</Label>
            <Input data-testid="input-bio" placeholder="Tell others about your trading style..." className="bg-secondary/40 border-white/10" />
          </div>
        </div>
      )
    },
    {
      title: "Notifications", icon: Bell,
      content: (
        <div className="space-y-4">
          {[
            { key: "email", label: "Email notifications", desc: "Receive updates to your email" },
            { key: "push", label: "Push notifications", desc: "Browser and app alerts" },
            { key: "signals", label: "AI Signal alerts", desc: "Get notified on new signals" },
            { key: "trades", label: "Trade confirmations", desc: "Open/close trade alerts" },
            { key: "news", label: "Market news", desc: "Breaking market updates" },
            { key: "promo", label: "Promotions", desc: "Bonuses and special offers" },
          ].map(({ key, label, desc }) => (
            <div key={key} className="flex items-center justify-between py-1">
              <div>
                <p className="text-sm font-medium">{label}</p>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
              <Switch
                data-testid={`switch-${key}`}
                checked={notifications[key as keyof typeof notifications]}
                onCheckedChange={(v) => setNotifications((n) => ({ ...n, [key]: v }))}
              />
            </div>
          ))}
        </div>
      )
    },
    {
      title: "Trading Preferences", icon: TrendingUp,
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Default Lot Size</Label>
            <Input
              data-testid="input-default-lot"
              type="number"
              value={trading.defaultLot}
              onChange={(e) => setTrading((t) => ({ ...t, defaultLot: e.target.value }))}
              className="bg-secondary/40 border-white/10"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Leverage</Label>
            <Select value={trading.leverage} onValueChange={(v) => setTrading((t) => ({ ...t, leverage: v }))}>
              <SelectTrigger data-testid="select-leverage" className="bg-secondary/40 border-white/10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-card border-white/10">
                {["1:10", "1:50", "1:100", "1:200", "1:500"].map((l) => (
                  <SelectItem key={l} value={l}>{l}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between sm:col-span-2 py-1">
            <div>
              <p className="text-sm font-medium">Confirm orders</p>
              <p className="text-xs text-muted-foreground">Show confirmation dialog before placing trades</p>
            </div>
            <Switch
              data-testid="switch-confirm-orders"
              checked={trading.confirmOrders}
              onCheckedChange={(v) => setTrading((t) => ({ ...t, confirmOrders: v }))}
            />
          </div>
          <div className="flex items-center justify-between sm:col-span-2 py-1">
            <div>
              <p className="text-sm font-medium">Show P&L on positions</p>
              <p className="text-xs text-muted-foreground">Display unrealized profit/loss in real-time</p>
            </div>
            <Switch
              data-testid="switch-show-pnl"
              checked={trading.showPnl}
              onCheckedChange={(v) => setTrading((t) => ({ ...t, showPnl: v }))}
            />
          </div>
        </div>
      )
    },
    {
      title: "Security", icon: Shield,
      content: (
        <div className="space-y-4">
          <div className="flex items-center justify-between p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/20">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <div>
                <p className="text-sm font-medium">Two-Factor Authentication</p>
                <p className="text-xs text-muted-foreground">Your account is protected with 2FA</p>
              </div>
            </div>
            <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-xs">Enabled</Badge>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Current Password</Label>
            <Input data-testid="input-current-password" type="password" placeholder="••••••••" className="bg-secondary/40 border-white/10" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">New Password</Label>
              <Input data-testid="input-new-password" type="password" placeholder="••••••••" className="bg-secondary/40 border-white/10" />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Confirm New Password</Label>
              <Input data-testid="input-confirm-password" type="password" placeholder="••••••••" className="bg-secondary/40 border-white/10" />
            </div>
          </div>
        </div>
      )
    },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Settings</h1>

      <motion.div
        className="space-y-4"
        initial="hidden" animate="visible"
        variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.08 } } }}
      >
        {sections.map(({ title, icon: Icon, content }) => (
          <motion.div key={title} variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0 } }}>
            <Card className="glass border-white/10">
              <CardHeader>
                <CardTitle className="text-base font-medium flex items-center gap-2">
                  <Icon className="w-4 h-4 text-primary" /> {title}
                </CardTitle>
              </CardHeader>
              <CardContent>{content}</CardContent>
            </Card>
          </motion.div>
        ))}
      </motion.div>

      <div className="flex justify-end gap-3">
        <Button variant="outline" className="border-white/10">Reset</Button>
        <Button data-testid="button-save-settings" onClick={handleSave} className="bg-primary text-background font-semibold">
          Save Changes
        </Button>
      </div>
    </div>
  );
}
