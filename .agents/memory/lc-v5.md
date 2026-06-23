---
name: Lightweight Charts v5 API Changes
description: Breaking API changes in lightweight-charts v5 vs v4, and React integration gotchas.
---

**Rule:** Use `chart.addSeries(CandlestickSeries, options)` not `chart.addCandlestickSeries(options)`.

**Why:** lightweight-charts v5 removed the convenience methods (addCandlestickSeries, addLineSeries, etc.) in favour of a unified `addSeries(SeriesDefinition, opts)` pattern. `CandlestickSeries` is a named export from the package.

**How to apply:**
- Static import: `import { createChart, CandlestickSeries, ColorType, CrosshairMode } from 'lightweight-charts'`
- Series creation: `chart.addSeries(CandlestickSeries, { upColor: '...', ... })`
- NEVER use dynamic `import("lightweight-charts")` in a useEffect — the ref div must already be in the DOM when the chart initializes. If the chart container is conditionally rendered (e.g., hidden while loading), the ref is null and initialization silently fails. Always render the chart div unconditionally; use CSS/absolute overlay for loading states.
- When calling `series.update(candle)`, the candle time must be >= the last candle's time. If using WS tick updates (1-min buckets) over historical candles (1-hr buckets), align the time with `Math.floor(time/3600)*3600` and wrap in try-catch.
