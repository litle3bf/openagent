import type { CSSProperties } from "react";

/** Anthropic-style 4-point asterisk/sparkle. */
export function Sparkle({
  size = 24,
  className = "",
  style,
}: {
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <path
        d="M50 4 C 52 32, 68 48, 96 50 C 68 52, 52 68, 50 96 C 48 68, 32 52, 4 50 C 32 48, 48 32, 50 4 Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Decorative cluster of floating sparkles, absolute-positioned by parent. */
export function SparkleField({ className = "" }: { className?: string }) {
  const items = [
    { top: "8%",  left: "6%",  size: 28, op: 0.22, delay: "0s",   color: "text-primary" },
    { top: "18%", left: "88%", size: 44, op: 0.14, delay: "1.2s", color: "text-primary" },
    { top: "62%", left: "4%",  size: 18, op: 0.30, delay: "2.4s", color: "text-primary" },
    { top: "78%", left: "82%", size: 36, op: 0.18, delay: "0.6s", color: "text-primary" },
    { top: "40%", left: "94%", size: 14, op: 0.40, delay: "3s",   color: "text-primary" },
    { top: "88%", left: "40%", size: 22, op: 0.22, delay: "1.8s", color: "text-muted-foreground" },
    { top: "12%", left: "48%", size: 12, op: 0.45, delay: "2.2s", color: "text-primary" },
  ];
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {items.map((it, i) => (
        <div
          key={i}
          className={`absolute animate-drift ${it.color}`}
          style={{
            top: it.top,
            left: it.left,
            opacity: it.op,
            animationDelay: it.delay,
          }}
        >
          <Sparkle size={it.size} />
        </div>
      ))}
    </div>
  );
}
