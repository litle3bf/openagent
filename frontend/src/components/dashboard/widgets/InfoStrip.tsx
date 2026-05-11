import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Globe,
  MousePointerClick,
  Terminal as TerminalIcon,
  Camera,
  FileText,
  Sparkles,
  Mail,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";

const HISTORY_KEY = "openagent-history";
const SESSION_START_KEY = "cb_session_start_v1";

type ActivityItem = {
  ts: number;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

type Stats = { actions: number; spent: number; activeHours: number };

const QUICK_PROMPTS: Array<{
  Icon: React.ComponentType<{ className?: string }>;
  label: string;
  prompt: string;
}> = [
  { Icon: Mail, label: "Resumir emails", prompt: "Abra meu Gmail e me dê um resumo dos últimos emails não lidos." },
  { Icon: Activity, label: "Status do dia", prompt: "Me dê um resumo do que você fez hoje." },
  { Icon: Search, label: "Pesquisar", prompt: "Pesquise no Google: " },
  { Icon: Camera, label: "Screenshot", prompt: "Tire um screenshot da tela atual." },
];

function iconForTool(name: string) {
  const n = name.toLowerCase();
  if (n.includes("bash") || n.includes("shell") || n.includes("terminal")) return TerminalIcon;
  if (n.includes("screenshot") || n.includes("camera")) return Camera;
  if (n.includes("browser") || n.includes("open") || n.includes("nav")) return Globe;
  if (n.includes("click") || n.includes("mouse")) return MousePointerClick;
  if (n.includes("write") || n.includes("edit") || n.includes("file")) return FileText;
  return Activity;
}

function relativeTime(ts: number) {
  const diff = Math.max(0, Date.now() - ts);
  const m = Math.floor(diff / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `${m}min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function readHistory(): any[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function deriveActivity(history: any[]): ActivityItem[] {
  const out: ActivityItem[] = [];
  // walk from most recent backwards
  for (let i = history.length - 1; i >= 0 && out.length < 3; i--) {
    const m = history[i];
    if (m?.role !== "assistant" || !Array.isArray(m.blocks)) continue;
    for (let j = m.blocks.length - 1; j >= 0 && out.length < 3; j--) {
      const b = m.blocks[j];
      if (b?.kind !== "tool") continue;
      const name = b.name ?? "tool";
      const input = b.input ?? {};
      let label = name;
      if (input.url) label = `Abriu ${String(input.url).replace(/^https?:\/\//, "").split("/")[0]}`;
      else if (input.command) label = String(input.command).slice(0, 36);
      else if (input.path) label = `${name}: ${String(input.path).split("/").pop()}`;
      else label = name;
      out.push({ ts: Date.now() - (out.length + 1) * 60_000, label, icon: iconForTool(name) });
    }
  }
  return out;
}

function deriveStats(history: any[]): Stats {
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  let actions = 0;
  for (const m of history) {
    if (m?.role !== "assistant" || !Array.isArray(m.blocks)) continue;
    for (const b of m.blocks) if (b?.kind === "tool") actions++;
  }
  // session-active hours
  let start = Number(sessionStorage.getItem(SESSION_START_KEY));
  if (!start) {
    start = Date.now();
    sessionStorage.setItem(SESSION_START_KEY, String(start));
  }
  const activeHours = Math.max(0, (Date.now() - start) / 3_600_000);
  // mock cost: $0.05 per action
  const spent = actions * 0.05;
  return { actions, spent, activeHours };
}

function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [display, setDisplay] = useState(value);
  useEffect(() => {
    const start = display;
    const delta = value - start;
    if (delta === 0) return;
    const dur = 300;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(start + delta * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <span className="font-mono tabular-nums">{format(display)}</span>;
}

function dispatchPrompt(text: string) {
  window.dispatchEvent(new CustomEvent("openagent:prompt", { detail: { text } }));
}

export function InfoStrip() {
  const [history, setHistory] = useState<any[]>(() =>
    typeof window === "undefined" ? [] : readHistory(),
  );
  const [collapsed, setCollapsed] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setHistory(readHistory());
      setTick((t) => t + 1);
    }, 4000);
    const onStorage = (e: StorageEvent) => {
      if (e.key === HISTORY_KEY) setHistory(readHistory());
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const activity = useMemo(() => deriveActivity(history), [history, tick]);
  const stats = useMemo(() => deriveStats(history), [history, tick]);

  return (
    <div className="shrink-0 h-[92px] rounded-[14px] border border-border/60 bg-gradient-to-b from-card/80 to-card/50 backdrop-blur-sm overflow-hidden">
      {/* Mobile collapse toggle */}
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="md:hidden w-full flex items-center justify-between px-3 h-8 text-[11px] text-muted-foreground"
        aria-expanded={!collapsed}
      >
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3 w-3 text-primary" /> Resumo
        </span>
        {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
      </button>

      <div
        className={cn(
          "grid gap-px bg-border/40 h-full",
          "md:grid-cols-3",
          collapsed ? "hidden md:grid" : "grid grid-cols-1",
        )}
      >
        {/* LEFT — Activity feed */}
        <section className="bg-card/60 px-3 py-2 min-w-0 min-h-0 overflow-hidden flex flex-col">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground/70 mb-1 font-mono">
            Atividade
          </div>
          <ul className="space-y-1 overflow-y-auto min-h-0 flex-1 pr-1">
            <AnimatePresence initial={false}>
              {activity.length === 0 && (
                <li className="text-[11px] text-muted-foreground italic">Sem ações ainda.</li>
              )}
              {activity.map((a, i) => {
                const Icon = a.icon;
                return (
                  <motion.li
                    key={`${a.label}-${i}`}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -6 }}
                    transition={{ duration: 0.2, delay: i * 0.08 }}
                    className="flex items-center gap-2 text-[11px] truncate"
                  >
                    <Icon className="h-3 w-3 text-primary shrink-0" />
                    <span className="font-mono text-muted-foreground shrink-0">
                      Há {relativeTime(a.ts)}
                    </span>
                    <span className="text-muted-foreground/60">·</span>
                    <span className="text-foreground/85 truncate">{a.label}</span>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </section>

        {/* MIDDLE — Quick stats */}
        <section className="bg-card/60 px-3 py-2 min-w-0 min-h-0 overflow-hidden">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground/70 mb-1 font-mono">
            Hoje
          </div>
          <div className="flex items-center gap-4 h-[44px]">
            <Stat
              label="ações"
              value={
                <CountUp value={stats.actions} format={(n) => Math.round(n).toString()} />
              }
            />
            <span className="h-6 w-px bg-border/60" />
            <Stat
              label="gastos"
              value={
                <span className="font-mono tabular-nums">
                  $<CountUp value={stats.spent} format={(n) => n.toFixed(2)} />
                </span>
              }
            />
            <span className="h-6 w-px bg-border/60" />
            <Stat
              label="ativo"
              value={
                <span className="font-mono tabular-nums">
                  <CountUp value={stats.activeHours} format={(n) => n.toFixed(1)} />h
                </span>
              }
            />
          </div>
        </section>

        {/* RIGHT — Quick prompts */}
        <section className="bg-card/60 px-3 py-2 min-w-0 min-h-0 overflow-hidden flex flex-col">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground/70 mb-1 font-mono">
            Prompts rápidos
          </div>
          <div className="flex flex-wrap gap-1.5 overflow-y-auto min-h-0 flex-1 pr-1">
            {QUICK_PROMPTS.map((p) => {
              const Icon = p.Icon;
              return (
                <motion.button
                  key={p.label}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: "spring", stiffness: 400, damping: 24 }}
                  onClick={() => dispatchPrompt(p.prompt)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-secondary/40 hover:bg-primary/10 hover:border-primary/40 px-2.5 py-1 text-[11px] text-foreground/85 transition-colors shadow-sm"
                >
                  <Icon className="h-3.5 w-3.5 text-primary" />
                  <span className="truncate">{p.label}</span>
                </motion.button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-base font-semibold text-foreground">{value}</span>
      <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-mono">
        {label}
      </span>
    </div>
  );
}
