import { motion } from "framer-motion";
import React from "react";

interface CandleAnimationProps {
  open: number;
  high: number;
  low: number;
  close: number;
  height: number;
  width: number;
  isUp: boolean;
}

/**
 * Individual candle animation component
 * Renders smooth OHLC transitions with wick and body animations
 */
export const CandleAnimation: React.FC<CandleAnimationProps> = ({
  open,
  high,
  low,
  close,
  height,
  width,
  isUp,
}) => {
  const range = high - low;
  const scale = height / range;

  const bodyTop = Math.min(open, close) - low;
  const bodyHeight = Math.abs(close - open);
  const wickTop = 0;
  const wickHeight = range;

  return (
    <motion.svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      initial={{ opacity: 0, scale: 0.5, rotate: -5 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ duration: 0.3, ease: "easeOut", type: "spring", stiffness: 300, damping: 20 }}
    >
      {/* Wick with staggered animation */}
      <motion.line
        x1={width / 2}
        y1={wickTop * scale}
        x2={width / 2}
        y2={(wickTop + wickHeight) * scale}
        stroke={isUp ? "#10b981" : "#ef4444"}
        strokeWidth={1}
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      />

      {/* Body with height animation */}
      <motion.rect
        x={width * 0.1}
        y={bodyTop * scale}
        width={width * 0.8}
        height={Math.max(1, bodyHeight * scale)}
        fill={isUp ? "#10b981" : "#ef4444"}
        initial={{ height: 0, y: (bodyTop + bodyHeight / 2) * scale }}
        animate={{ height: Math.max(1, bodyHeight * scale), y: bodyTop * scale }}
        transition={{ duration: 0.5, ease: "easeOut", delay: 0.1 }}
        rx={1}
      />
    </motion.svg>
  );
};
