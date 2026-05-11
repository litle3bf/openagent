import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTasks } from "./storage";
import { WidgetShell } from "./WidgetShell";

const WEEKDAYS = ["S", "T", "Q", "Q", "S", "S", "D"]; // Mon-Sun (PT)
const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

function ymd(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function MiniCalendar({ expanded, onExpandToggle }: { expanded?: boolean; onExpandToggle?: () => void }) {
  const today = new Date();
  const [cursor, setCursor] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [direction, setDirection] = useState(1);
  const [tasks] = useTasks();
  const [openDay, setOpenDay] = useState<string | null>(null);

  const cells = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1);
    const offset = (first.getDay() + 6) % 7; // make Mon=0
    const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
    const arr: (Date | null)[] = [];
    for (let i = 0; i < offset; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push(new Date(cursor.y, cursor.m, d));
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [cursor]);

  const taskDates = useMemo(() => new Set(tasks.filter((t) => t.date).map((t) => t.date!)), [tasks]);

  const move = (delta: number) => {
    setDirection(delta);
    setCursor((c) => {
      const m = c.m + delta;
      if (m < 0) return { y: c.y - 1, m: 11 };
      if (m > 11) return { y: c.y + 1, m: 0 };
      return { y: c.y, m };
    });
  };

  const todayKey = ymd(today);
  const dayTasks = openDay ? tasks.filter((t) => t.date === openDay) : [];

  return (
    <WidgetShell title="Agenda" icon={<CalendarDays />} expanded={expanded} onExpandToggle={onExpandToggle}>
      <div className="h-full flex flex-col p-2.5">
        <div className="flex items-center justify-between px-1 mb-1.5">
          <button
            onClick={() => move(-1)}
            className="grid place-items-center h-6 w-6 rounded text-muted-foreground hover:text-primary hover:bg-primary/10"
            title="Mês anterior"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <div className="font-serif text-[12px]">
            {MONTHS[cursor.m]} {cursor.y}
          </div>
          <button
            onClick={() => move(1)}
            className="grid place-items-center h-6 w-6 rounded text-muted-foreground hover:text-primary hover:bg-primary/10"
            title="Próximo mês"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-[9px] text-muted-foreground/80 px-0.5">
          {WEEKDAYS.map((w, i) => (
            <div key={i} className="text-center">{w}</div>
          ))}
        </div>

        <div className="relative flex-1 min-h-0 overflow-hidden">
          <AnimatePresence initial={false} mode="wait" custom={direction}>
            <motion.div
              key={`${cursor.y}-${cursor.m}`}
              custom={direction}
              initial={{ x: direction * 24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -direction * 24, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 grid grid-cols-7 grid-rows-6 gap-0.5 px-0.5 pt-1"
            >
              {cells.map((d, i) => {
                if (!d) return <div key={i} />;
                const key = ymd(d);
                const isToday = key === todayKey;
                const has = taskDates.has(key);
                return (
                  <button
                    key={i}
                    onClick={() => setOpenDay(key)}
                    className={cn(
                      "relative grid place-items-center text-[11px] rounded-md transition aspect-square",
                      isToday
                        ? "bg-primary text-primary-foreground font-semibold"
                        : "text-foreground/80 hover:bg-secondary/60",
                    )}
                  >
                    {d.getDate()}
                    {has && (
                      <span
                        className={cn(
                          "absolute bottom-0.5 left-1/2 -translate-x-1/2 h-1 w-1 rounded-full",
                          isToday ? "bg-primary-foreground" : "bg-primary",
                        )}
                      />
                    )}
                  </button>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <AnimatePresence>
        {openDay && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm grid place-items-center p-4"
            onClick={() => setOpenDay(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-border/60 bg-card shadow-lift p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="font-serif text-lg">{openDay}</div>
                <button onClick={() => setOpenDay(null)} className="text-muted-foreground hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              </div>
              {dayTasks.length === 0 ? (
                <div className="text-sm text-muted-foreground">Nenhuma tarefa neste dia.</div>
              ) : (
                <ul className="space-y-1.5">
                  {dayTasks.map((t) => (
                    <li
                      key={t.id}
                      className={cn(
                        "text-sm px-2 py-1.5 rounded border border-border/50 bg-secondary/30",
                        t.done && "line-through text-muted-foreground",
                      )}
                    >
                      {t.text}
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </WidgetShell>
  );
}
