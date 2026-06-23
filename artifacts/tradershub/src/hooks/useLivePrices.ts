import { useEffect, useRef, useState, useCallback } from "react";

export interface PriceTick {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  time: number;
  phase?: string;
}

export interface CandleUpdate {
  symbol: string;
  candle: { time: number; open: number; high: number; low: number; close: number; volume: number };
}

type PriceMap = Record<string, number>;
type TickMap  = Record<string, PriceTick>;

const WS_URL = (() => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  const host = window.location.host;
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${host}${base}/ws`;
})();

export function useLivePrices(symbols: string[]) {
  const [prices, setPrices]           = useState<PriceMap>({});
  const [ticks, setTicks]             = useState<TickMap>({});
  const [lastCandles, setLastCandles] = useState<Record<string, CandleUpdate["candle"]>>({});
  const wsRef        = useRef<WebSocket | null>(null);
  const symbolsRef   = useRef<string[]>(symbols);
  symbolsRef.current = symbols;

  const subscribe = useCallback((ws: WebSocket, syms: string[]) => {
    syms.forEach((s) => {
      if (s) ws.send(JSON.stringify({ type: "subscribe", symbol: s }));
    });
  }, []);

  useEffect(() => {
    let reconnectTimer: ReturnType<typeof setTimeout>;
    let ws: WebSocket;
    let dead = false;

    const connect = () => {
      if (dead) return;
      try {
        ws = new WebSocket(WS_URL);
        wsRef.current = ws;

        ws.onopen = () => subscribe(ws, symbolsRef.current);

        ws.onmessage = (e) => {
          try {
            const msg = JSON.parse(e.data) as any;
            if (msg.type === "tick") {
              const tick: PriceTick = {
                symbol: msg.symbol,
                price:  msg.price,
                bid:    msg.bid ?? msg.price,
                ask:    msg.ask ?? msg.price,
                time:   msg.time,
                phase:  msg.phase,
              };
              setPrices((prev) => ({ ...prev, [msg.symbol]: msg.price }));
              setTicks((prev)  => ({ ...prev, [msg.symbol]: tick }));
            } else if (msg.type === "candle") {
              setLastCandles((prev) => ({ ...prev, [msg.symbol]: msg.candle }));
            }
          } catch { /* ignore */ }
        };

        ws.onclose = () => {
          if (!dead) reconnectTimer = setTimeout(connect, 2500);
        };
        ws.onerror = () => ws.close();
      } catch { /* ignore */ }
    };

    connect();
    return () => {
      dead = true;
      clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [subscribe]);

  // Re-subscribe when symbols change
  useEffect(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      subscribe(wsRef.current, symbols);
    }
  }, [symbols.join(","), subscribe]); // eslint-disable-line

  return { prices, ticks, lastCandles };
}
