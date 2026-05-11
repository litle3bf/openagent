import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Settings as SettingsIcon } from "lucide-react";
import { ConnectionPill } from "./ConnectionPill";
import { cn } from "@/lib/utils";

type Clock = { name: string; tz: string; flag: string };
type Currency = { pair: string; label: string };

const DEFAULT_CLOCKS: Clock[] = [
  { name: "BSB", tz: "America/Sao_Paulo", flag: "🇧🇷" },
  { name: "TYO", tz: "Asia/Tokyo", flag: "🇯🇵" },
  { name: "NYC", tz: "America/New_York", flag: "🇺🇸" },
];

const DEFAULT_CURRENCIES: Currency[] = [
  { pair: "USD-BRL", label: "USD" },
  { pair: "EUR-BRL", label: "EUR" },
  { pair: "BTC-BRL", label: "BTC" },
];

const CURRENCY_CACHE_KEY = "cb_currency_cache_v1";
const CURRENCY_TTL_MS = 5 * 60 * 1000;

function fmtTime(tz: string) {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date());
  } catch {
    return "--:--";
  }
}

function fmtCurrency(value: number, pair: string) {
  if (pair.startsWith("BTC")) {
    if (value >= 1000) return `${Math.round(value / 1000)}k`;
    return value.toFixed(0);
  }
  return value.toFixed(2);
}

function Sep() {
  return <span className="h-3.5 w-px bg-border/70 mx-1.5" />;
}

function PulseValue({ value, className = "" }: { value: string | number; className?: string }) {
  return (
    <AnimatePresence mode="wait">
      <motion.span
        key={String(value)}
        initial={{ scale: 1.06, opacity: 0.6 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.2 }}
        className={cn("tabular-nums", className)}
      >
        {value}
      </motion.span>
    </AnimatePresence>
  );
}

export function TopInfoBar({ uptime = "53h" }: { uptime?: string }) {
  const [now, setNow] = useState(Date.now());
  const [rates, setRates] = useState<Record<string, number>>({});

  // tick clocks
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // currencies
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      // try cache
      try {
        const raw = localStorage.getItem(CURRENCY_CACHE_KEY);
        if (raw) {
          const cached = JSON.parse(raw) as { ts: number; data: Record<string, number> };
          if (Date.now() - cached.ts < CURRENCY_TTL_MS) {
            setRates(cached.data);
            return;
          }
        }
      } catch {
        /* ignore */
      }

      try {
        const pairs = DEFAULT_CURRENCIES.map((c) => c.pair).join(",");
        const res = await fetch(`https://economia.awesomeapi.com.br/last/${pairs}`);
        if (!res.ok) return;
        const data = await res.json();
        const out: Record<string, number> = {};
        for (const c of DEFAULT_CURRENCIES) {
          const key = c.pair.replace("-", "");
          const entry = data[key];
          if (entry?.bid) out[c.pair] = parseFloat(entry.bid);
        }
        if (cancelled) return;
        setRates(out);
        try {
          localStorage.setItem(
            CURRENCY_CACHE_KEY,
            JSON.stringify({ ts: Date.now(), data: out }),
          );
        } catch {
          /* ignore */
        }
      } catch {
        /* network */
      }
    };

    load();
    const id = window.setInterval(load, CURRENCY_TTL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  return (
    <div className="h-9 shrink-0 flex items-center gap-2 px-3 rounded-[14px] border border-border/60 bg-card/60 backdrop-blur-sm text-[11px]">
      {/* Machine status */}
      <span className="inline-flex items-center gap-1.5 shrink-0 min-w-0">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500/60 animate-ping" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
        </span>
        <span className="text-muted-foreground">Tokyo</span>
        <span className="hidden sm:inline text-foreground/80">· Running</span>
        <span className="font-mono text-foreground/70">{uptime}</span>
      </span>

      {/* Middle: clocks + currencies (scrollable when tight) */}
      <div className="flex-1 min-w-0 flex items-center gap-3 overflow-x-auto no-scrollbar">
        <Sep />
        <div className="flex items-center gap-3 shrink-0">
          {DEFAULT_CLOCKS.map((c) => {
            const t = fmtTime(c.tz);
            void now;
            return (
              <span
                key={c.tz}
                title={c.tz}
                className="inline-flex items-center gap-1.5 text-foreground/80"
              >
                <span className="text-[12px] leading-none">{c.flag}</span>
                <span className="text-muted-foreground font-mono">{c.name}</span>
                <PulseValue value={t} className="font-mono text-foreground" />
              </span>
            );
          })}
        </div>

        <Sep />

        <div className="hidden md:flex items-center gap-3 shrink-0">
          {DEFAULT_CURRENCIES.map((c) => {
            const v = rates[c.pair];
            return (
              <span
                key={c.pair}
                title={c.pair}
                className="inline-flex items-center gap-1.5"
              >
                <span className="text-muted-foreground font-mono">{c.label}</span>
                <PulseValue
                  value={v ? fmtCurrency(v, c.pair) : "—"}
                  className="font-mono text-foreground"
                />
              </span>
            );
          })}
        </div>
      </div>

      {/* Right cluster — pinned */}
      <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-border/60">
        <ConnectionPill />
        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-muted-foreground font-mono">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full rounded-full bg-rose-500/60 animate-ping" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-rose-500" />
          </span>
          Live
        </span>
        <button
          type="button"
          aria-label="Personalizar barra"
          title="Personalizar barra (em breve)"
          className="grid place-items-center h-6 w-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition"
        >
          <SettingsIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
