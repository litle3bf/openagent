import { useState } from "react";
import { motion, AnimatePresence, Reorder } from "framer-motion";
import { CheckSquare, Check, X, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTasks, type Task } from "./storage";
import { WidgetShell } from "./WidgetShell";

export function QuickTasks({ expanded, onExpandToggle }: { expanded?: boolean; onExpandToggle?: () => void }) {
  const [tasks, setTasks] = useTasks();
  const [input, setInput] = useState("");
  const [date, setDate] = useState("");

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setTasks((prev) => [
      { id: crypto.randomUUID(), text, done: false, date: date || undefined, createdAt: Date.now() },
      ...prev,
    ]);
    setInput("");
    setDate("");
  };

  const toggle = (id: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  };
  const remove = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };
  const reorder = (next: Task[]) => {
    setTasks(() => next);
  };

  return (
    <WidgetShell
      title="Tarefas"
      icon={<CheckSquare />}
      expanded={expanded}
      onExpandToggle={onExpandToggle}
      headerExtra={
        <span className="text-[10px] text-muted-foreground font-mono mr-1">
          {tasks.filter((t) => !t.done).length}
        </span>
      }
    >
      <div className="h-full flex flex-col">
        <form onSubmit={addTask} className="flex items-center gap-1.5 p-2 border-b border-border/40">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Nova tarefa…"
            className="flex-1 bg-transparent text-[12px] outline-none placeholder:text-muted-foreground/70 px-1"
          />
          {expanded && (
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="text-[10px] bg-secondary/50 rounded px-1.5 py-0.5 text-muted-foreground"
            />
          )}
          <button
            type="submit"
            disabled={!input.trim()}
            className="grid place-items-center h-6 w-6 rounded bg-primary/10 text-primary hover:bg-primary/20 disabled:opacity-40"
            title="Adicionar"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </form>
        <div className="flex-1 min-h-0 overflow-y-auto px-1.5 py-1.5">
          {tasks.length === 0 && (
            <div className="text-center text-[11px] text-muted-foreground/80 py-6">
              Sem tarefas. Adicione uma acima.
            </div>
          )}
          <Reorder.Group axis="y" values={tasks} onReorder={reorder} className="space-y-1">
            <AnimatePresence initial={false}>
              {tasks.map((t) => (
                <Reorder.Item
                  key={t.id}
                  value={t}
                  initial={{ opacity: 0, y: -6, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: "auto" }}
                  exit={{ opacity: 0, height: 0, marginTop: 0, marginBottom: 0 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="group flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-secondary/40 cursor-grab active:cursor-grabbing"
                  whileDrag={{ scale: 1.02, boxShadow: "0 8px 24px -12px rgba(0,0,0,0.2)" }}
                >
                  <button
                    type="button"
                    onClick={() => toggle(t.id)}
                    aria-label={t.done ? "Desmarcar" : "Marcar como feito"}
                    className={cn(
                      "h-4 w-4 rounded border grid place-items-center transition-all",
                      t.done
                        ? "bg-primary border-primary text-primary-foreground"
                        : "border-border hover:border-primary",
                    )}
                  >
                    <AnimatePresence>
                      {t.done && (
                        <motion.span
                          initial={{ scale: 0, rotate: -45 }}
                          animate={{ scale: 1, rotate: 0 }}
                          exit={{ scale: 0 }}
                          transition={{ type: "spring", stiffness: 500, damping: 20 }}
                        >
                          <Check className="h-3 w-3" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </button>
                  <motion.span
                    animate={{ opacity: t.done ? 0.5 : 1 }}
                    className={cn("flex-1 text-[12px] truncate", t.done && "line-through text-muted-foreground")}
                  >
                    {t.text}
                  </motion.span>
                  {t.date && (
                    <span className="text-[9px] font-mono text-muted-foreground/80">{t.date.slice(5)}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => remove(t.id)}
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition"
                    aria-label="Remover"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </Reorder.Item>
              ))}
            </AnimatePresence>
          </Reorder.Group>
        </div>
      </div>
    </WidgetShell>
  );
}
