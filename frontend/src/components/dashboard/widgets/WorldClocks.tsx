import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Clock, Plus, X, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLocalStorageState } from "./storage";
import { WidgetShell } from "./WidgetShell";

type City = { id: string; label: string; tz: string };

const DEFAULTS: City[] = [
  { id: "sao_paulo", label: "São Paulo", tz: "America/Sao_Paulo" },
  { id: "tokyo", label: "Tokyo", tz: "Asia/Tokyo" },
  { id: "new_york", label: "New York", tz: "America/New_York" },
];

const CATALOG: City[] = [
  ...DEFAULTS,
  { id: "london", label: "London", tz: "Europe/London" },
  { id: "paris", label: "Paris", tz: "Europe/Paris" },
  { id: "berlin", label: "Berlin", tz: "Europe/Berlin" },
  { id: "madrid", label: "Madrid", tz: "Europe/Madrid" },
  { id: "lisbon", label: "Lisbon", tz: "Europe/Lisbon" },
  { id: "moscow", label: "Moscow", tz: "Europe/Moscow" },
  { id: "dubai", label: "Dubai", tz: "Asia/Dubai" },
  { id: "shanghai", label: "Shanghai", tz: "Asia/Shanghai" },
  { id: "hong_kong", label: "Hong Kong", tz: "Asia/Hong_Kong" },
  { id: "singapore", label: "Singapore", tz: "Asia/Singapore" },
  { id: "seoul", label: "Seoul", tz: "Asia/Seoul" },
  { id: "sydney", label: "Sydney", tz: "Australia/Sydney" },
  { id: "los_angeles", label: "Los Angeles", tz: "America/Los_Angeles" },
  { id: "chicago", label: "Chicago", tz: "America/Chicago" },
  { id: "mexico_city", label: "Mexico City", tz: "America/Mexico_City" },
  { id: "buenos_aires", label: "Buenos Aires", tz: "America/Argentina/Buenos_Aires" },
  { id: "rio", label: "Rio de Janeiro", tz: "America/Sao_Paulo" },
];

function fmtTime(tz: string, d: Date) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}
function fmtDay(tz: string, d: Date) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", day: "2-digit", month: "short" }).format(d);
}

export function WorldClocks({ expanded, onExpandToggle }: { expanded?: boolean; onExpandToggle?: () => void }) {
  const [cities, setCities] = useLocalStorageState<City[]>("cb-world-clocks-v1", DEFAULTS);
  const [now, setNow] = useState<Date>(() => new Date());
  const [picker, setPicker] = useState<{ slot: number } | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30 * 1000);
    return () => window.clearInterval(id);
  }, []);

  const filtered = useMemo(
    () =>
      CATALOG.filter((c) =>
        c.label.toLowerCase().includes(query.trim().toLowerCase()) ||
        c.tz.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [query],
  );

  const swap = (slot: number, c: City) => {
    setCities((prev) => prev.map((p, i) => (i === slot ? c : p)));
    setPicker(null);
    setQuery("");
  };

  return (
    <WidgetShell title="Relógios" icon={<Clock />} expanded={expanded} onExpandToggle={onExpandToggle}>
      <div className={cn("h-full grid gap-2 p-3", expanded ? "grid-cols-3" : "grid-cols-3")}>
        {cities.map((c, i) => {
          const time = fmtTime(c.tz, now);
          const day = fmtDay(c.tz, now);
          return (
            <button
              key={c.id + i}
              onClick={() => setPicker({ slot: i })}
              className="group relative rounded-xl border border-border/60 bg-secondary/30 hover:border-primary/50 hover:bg-primary/5 transition p-2 text-left flex flex-col justify-center items-center"
              title="Trocar cidade"
            >
              <div className="font-serif text-[11px] text-muted-foreground truncate w-full text-center">{c.label}</div>
              <div className="mt-0.5 font-mono tabular-nums text-foreground text-xl tracking-tight">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={time}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18 }}
                    className="inline-block"
                  >
                    {time}
                  </motion.span>
                </AnimatePresence>
              </div>
              <div className="text-[9px] text-muted-foreground/80 mt-0.5">{day}</div>
            </button>
          );
        })}
      </div>

      <AnimatePresence>
        {picker !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm grid place-items-center p-4"
            onClick={() => {
              setPicker(null);
              setQuery("");
            }}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-border/60 bg-card shadow-lift p-4"
            >
              <div className="flex items-center gap-2 mb-3">
                <Search className="h-4 w-4 text-muted-foreground" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar cidade ou fuso…"
                  className="flex-1 bg-transparent text-sm outline-none"
                />
                <button onClick={() => setPicker(null)} className="text-muted-foreground hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto rounded-md border border-border/50">
                {filtered.length === 0 && (
                  <div className="text-center text-xs text-muted-foreground py-6">Nada encontrado</div>
                )}
                {filtered.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => swap(picker!.slot, c)}
                    className="w-full text-left px-3 py-2 hover:bg-primary/5 flex items-center gap-3 border-b border-border/30 last:border-b-0"
                  >
                    <span className="font-serif text-sm">{c.label}</span>
                    <span className="ml-auto font-mono text-[10px] text-muted-foreground">{c.tz}</span>
                    <span className="font-mono text-xs text-primary tabular-nums">{fmtTime(c.tz, now)}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </WidgetShell>
  );
}
