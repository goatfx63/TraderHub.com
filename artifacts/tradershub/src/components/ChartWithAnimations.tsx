import { useEffect, useRef, useState } from "react";
import { ChartOptions, ColorType, createChart, Time } from "lightweight-charts";
import { motion } from "framer-motion";

interface Candle {
  time: Time;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

interface ChartWithAnimationsProps {
  symbol: string;
  height?: number;
  width?: string;
}

export const ChartWithAnimations: React.FC<ChartWithAnimationsProps> = ({
  symbol,
  height = 400,
  width = "100%",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReturnType<typeof createChart> | null>(null);
  const candleSeriesRef = useRef<any>(null);
  const volumeSeriesRef = useRef<any>(null);
  const [candles, setCandles] = useState<Candle[]>([]);

  useEffect(() => {
    if (!containerRef.current) return;

    // Create chart with dark theme for smooth animations
    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: "#1a1a1a" },
        textColor: "#d1d5db",
      },
      width: containerRef.current.clientWidth,
      height,
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
      },
    } as ChartOptions);

    chartRef.current = chart;

    // Create candlestick series with smooth colors
    const candleSeries = chart.addCandlestickSeries({
      upColor: "#10b981",
      downColor: "#ef4444",
      borderUpColor: "#10b981",
      borderDownColor: "#ef4444",
      wickUpColor: "#10b981",
      wickDownColor: "#ef4444",
    });
    candleSeriesRef.current = candleSeries;

    // Create volume series for visual confirmation
    const volumeSeries = chart.addHistogramSeries({
      color: "#3b82f644",
      priceFormat: {
        type: "volume",
      },
    });
    volumeSeriesRef.current = volumeSeries;

    // WebSocket connection for real-time price updates
    const ws = new WebSocket(
      `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/ws`
    );

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "subscribe", symbol }));
    };

    let lastCandleTime = 0;
    let currentCandle: Partial<Candle> | null = null;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);

        if (msg.type === "candle") {
          const { candle } = msg;
          const candleTime = Math.floor(candle.time);

          // Smooth candle transition with animation
          if (currentCandle && candleTime > lastCandleTime) {
            // New candle started - add previous one to history
            setCandles((prev) => {
              const updated = [
                ...prev,
                {
                  time: lastCandleTime as Time,
                  open: currentCandle.open || 0,
                  high: currentCandle.high || 0,
                  low: currentCandle.low || 0,
                  close: currentCandle.close || 0,
                  volume: currentCandle.volume || 0,
                },
              ];
              // Update chart with smooth animation
              candleSeries.setData(updated);
              if (currentCandle.volume) {
                volumeSeries.setData(
                  updated
                    .filter((c) => c.volume)
                    .map((c) => ({
                      time: c.time,
                      value: c.volume || 0,
                    }))
                );
              }
              return updated;
            });
            lastCandleTime = candleTime;
            currentCandle = {
              open: candle.open,
              high: candle.high,
              low: candle.low,
              close: candle.close,
              volume: candle.volume,
            };
          } else if (!currentCandle) {
            // First candle
            lastCandleTime = candleTime;
            currentCandle = {
              open: candle.open,
              high: candle.high,
              low: candle.low,
              close: candle.close,
              volume: candle.volume,
            };
          } else {
            // Update current candle with smooth real-time transitions
            currentCandle = {
              open: currentCandle.open || candle.open,
              high: Math.max(currentCandle.high || 0, candle.high),
              low: Math.min(currentCandle.low || Infinity, candle.low),
              close: candle.close,
              volume: (currentCandle.volume || 0) + (candle.volume || 0),
            };

            // Animate the update without jarring changes
            setCandles((prev) => {
              const updated = [...prev];
              updated[updated.length - 1] = {
                ...updated[updated.length - 1],
                ...currentCandle,
              };
              candleSeries.setData(updated);
              if (currentCandle.volume) {
                volumeSeries.setData(
                  updated
                    .filter((c) => c.volume)
                    .map((c) => ({
                      time: c.time,
                      value: c.volume || 0,
                    }))
                );
              }
              return updated;
            });
          }
        }
      } catch (err) {
        console.error("WebSocket message parse error:", err);
      }
    };

    ws.onerror = () => {
      console.error("WebSocket error for", symbol);
    };

    // Handle responsive resizing
    const handleResize = () => {
      if (containerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: containerRef.current.clientWidth,
        });
      }
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      ws.close();
      if (chartRef.current) {
        chartRef.current.remove();
      }
    };
  }, [symbol]);

  return (
    <motion.div
      ref={containerRef}
      style={{ width, height }}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="rounded-lg border border-gray-700 bg-gray-900 shadow-xl"
    />
  );
};
