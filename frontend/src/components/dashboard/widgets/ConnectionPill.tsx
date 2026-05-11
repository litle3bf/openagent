import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

type Status = "excellent" | "good" | "slow" | "unstable" | "offline";

const STATUS_LABEL: Record<Status, string> = {
  excellent: "Excelente",
  good: "Boa",
  slow: "Lenta",
  unstable: "Instável",
  offline: "Offline",
};
const STATUS_COLOR: Record<Status, string> = {
  excellent: "bg-emerald-500",
  good: "bg-amber-400",
  slow: "bg-orange-500",
  unstable: "bg-red-500",
  offline: "bg-muted-foreground/50",
};

function classify(latency: number | null): Status {
  if (latency === null) return "offline";
  if (latency < 50) return "excellent";
  if (latency < 150) return "good";
  if (latency < 300) return "slow";
  return "unstable";
}

export function ConnectionPill() {
  const [latency, setLatency] = useState<number | null>(null);
  const [avg, setAvg] = useState<number | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number>(Date.now());
  const [tooltip, setTooltip] = useState(false);
  const samplesRef = useRef<number[]>([]);
  const longSamplesRef = useRef<number[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function ping() {
      const t0 = performance.now();
      try {
        const res = await fetch("/api/ping?t=" + Date.now(), { cache: "no-store" });
        if (!res.ok) throw new Error("bad");
        await res.text();
        const dt = Math.round(performance.now() - t0);
        if (cancelled) return;
        samplesRef.current.push(dt);
        if (samplesRef.current.length > 3) samplesRef.current.shift();
        longSamplesRef.current.push(dt);
        if (longSamplesRef.current.length > 12) longSamplesRef.current.shift();
        const smoothed = Math.round(
          samplesRef.current.reduce((a, b) => a + b, 0) / samplesRef.current.length,
        );
        const longAvg = Math.round(
          longSamplesRef.current.reduce((a, b) => a + b, 0) / longSamplesRef.current.length,
        );
        setLatency(smoothed);
        setAvg(longAvg);
        setUpdatedAt(Date.now());
      } catch {
        if (cancelled) return;
        setLatency(null);
        setUpdatedAt(Date.now());
      }
    }

    ping();
    const id = window.setInterval(ping, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const status = classify(latency);
  const dotPulse = status === "unstable" || status === "slow";
  const ago = Math.max(0, Math.round((Date.now() - updatedAt) / 1000));

  return (
    <div className="relative">
      <button
        type="button"
        onMouseEnter={() => setTooltip(true)}
        onMouseLeave={() => setTooltip(false)}
        onFocus={() => setTooltip(true)}
        onBlur={() => setTooltip(false)}
        aria-label={`Conexão ${STATUS_LABEL[status]}`}
        className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-secondary/30 px-2 h-5 text-[10px] font-mono hover:border-primary/50 transition"
      >
        <span className="relative flex h-1.5 w-1.5">
          {dotPulse && (
            <span className={cn("absolute inline-flex h-full w-full rounded-full opacity-70 animate-ping", STATUS_COLOR[status])} />
          )}
          <motion.span
            animate={{ backgroundColor: undefined }}
            transition={{ duration: 0.3 }}
            className={cn("relative inline-flex rounded-full h-1.5 w-1.5 transition-colors", STATUS_COLOR[status])}
          />
        </span>
        <AnimatePresence mode="wait">
          <motion.span
            key={latency ?? "off"}
            initial={{ scale: 1.05, opacity: 0.6 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.2 }}
            className="text-foreground/80 tabular-nums"
          >
            {latency === null ? "—" : `${latency}ms`}
          </motion.span>
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {tooltip && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15 }}
            className="absolute top-full mt-2 right-0 z-[100] w-60 rounded-lg border border-border bg-popover text-popover-foreground shadow-xl p-3 text-xs space-y-1.5"
          >
            <div className="flex justify-between gap-3"><span className="text-muted-foreground">Latência atual</span><span className="font-mono text-foreground">{latency === null ? "—" : `${latency}ms`}</span></div>
            <div className="flex justify-between gap-3"><span className="text-muted-foreground">Média (1 min)</span><span className="font-mono text-foreground">{avg === null ? "—" : `${avg}ms`}</span></div>
            <div className="flex justify-between gap-3"><span className="text-muted-foreground">Status</span><span className="font-medium text-foreground">{STATUS_LABEL[status]}</span></div>
            <div className="flex justify-between gap-3"><span className="text-muted-foreground">Servidor</span><span className="font-mono text-foreground">Tokyo</span></div>
            <div className="flex justify-between gap-3"><span className="text-muted-foreground">Atualizado</span><span className="font-mono text-foreground">{ago}s atrás</span></div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
