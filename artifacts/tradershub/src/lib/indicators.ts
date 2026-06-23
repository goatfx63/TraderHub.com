export interface CandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// Deduplicate by time, sort ascending — fixes the LW "asc ordered" assertion
export function prepareCandles(raw: any[]): CandleBar[] {
  const map = new Map<number, CandleBar>();
  raw.forEach((c) => map.set(Number(c.time), {
    time: Number(c.time), open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume ?? 0,
  }));
  return Array.from(map.values()).sort((a, b) => a.time - b.time);
}

export function calcSMA(data: number[], period: number): number[] {
  return data.map((_, i) => {
    if (i < period - 1) return NaN;
    const slice = data.slice(i - period + 1, i + 1);
    return slice.reduce((a, b) => a + b, 0) / period;
  });
}

export function calcEMA(data: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const result: number[] = [];
  let ema = NaN;
  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) { result.push(NaN); continue; }
    if (i === period - 1) {
      ema = data.slice(0, period).reduce((a, b) => a + b, 0) / period;
      result.push(ema); continue;
    }
    ema = data[i] * k + ema * (1 - k);
    result.push(ema);
  }
  return result;
}

export function calcRSI(closes: number[], period = 14): number[] {
  if (closes.length < period + 1) return new Array(closes.length).fill(NaN);
  const gains: number[] = [], losses: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    gains.push(d > 0 ? d : 0);
    losses.push(d < 0 ? -d : 0);
  }
  const rsi: number[] = new Array(period).fill(NaN);
  let avgG = gains.slice(0, period).reduce((a, b) => a + b, 0) / period;
  let avgL = losses.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < gains.length; i++) {
    const rs = avgL === 0 ? 100 : avgG / avgL;
    rsi.push(+(100 - 100 / (1 + rs)).toFixed(2));
    avgG = (avgG * (period - 1) + gains[i]) / period;
    avgL = (avgL * (period - 1) + losses[i]) / period;
  }
  return rsi;
}

export function calcMACD(closes: number[], fast = 12, slow = 26, signal = 9) {
  const ema12 = calcEMA(closes, fast);
  const ema26 = calcEMA(closes, slow);
  const macdLine = ema12.map((v, i) => (isNaN(v) || isNaN(ema26[i])) ? NaN : +(v - ema26[i]).toFixed(6));
  const validMacd = macdLine.filter((v) => !isNaN(v));
  const signalRaw = calcEMA(validMacd, signal);
  const offset = macdLine.length - signalRaw.length;
  const signalFull = new Array(offset).fill(NaN).concat(signalRaw);
  const histogram = macdLine.map((v, i) => (isNaN(v) || isNaN(signalFull[i])) ? NaN : +(v - signalFull[i]).toFixed(6));
  return { macdLine, signalLine: signalFull, histogram };
}

export function calcBB(closes: number[], period = 20, mult = 2) {
  const mid = calcSMA(closes, period);
  return mid.map((m, i) => {
    if (isNaN(m)) return { upper: NaN, mid: NaN, lower: NaN };
    const slice = closes.slice(Math.max(0, i - period + 1), i + 1);
    const variance = slice.reduce((a, b) => a + (b - m) ** 2, 0) / slice.length;
    const std = Math.sqrt(variance);
    return { upper: +(m + mult * std).toFixed(6), mid: +m.toFixed(6), lower: +(m - mult * std).toFixed(6) };
  });
}

export function calcStoch(highs: number[], lows: number[], closes: number[], k = 14, d = 3) {
  const kLine: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (i < k - 1) { kLine.push(NaN); continue; }
    const hh = Math.max(...highs.slice(i - k + 1, i + 1));
    const ll = Math.min(...lows.slice(i - k + 1, i + 1));
    kLine.push(ll === hh ? 50 : +((closes[i] - ll) / (hh - ll) * 100).toFixed(2));
  }
  const dLine = calcSMA(kLine.filter((v) => !isNaN(v)), d);
  const offset = kLine.length - dLine.length;
  return { k: kLine, d: new Array(offset).fill(NaN).concat(dLine) };
}
