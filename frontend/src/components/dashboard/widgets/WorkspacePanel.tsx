import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, FolderOpen, ArrowRight } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { QuickTasks } from "./QuickTasks";
import { QuickNotes } from "./QuickNotes";
import { MiniCalendar } from "./MiniCalendar";
import { WorldClocks } from "./WorldClocks";

type Props = { open: boolean; onClose: () => void };

const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;

export function WorkspacePanel({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const sections: { node: React.ReactNode; h: string }[] = [
    { node: <QuickTasks />, h: "h-[240px]" },
    { node: <QuickNotes />, h: "h-[180px]" },
    { node: <MiniCalendar />, h: "h-[300px]" },
    { node: <WorldClocks />, h: "h-[150px]" },
  ];

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-background/40 backdrop-blur-[2px]"
          />
          <motion.aside
            key="panel"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
            className="fixed top-0 right-0 bottom-0 z-50 w-[380px] max-w-[92vw] bg-card/95 backdrop-blur-xl border-l border-border/70 shadow-[-12px_0_40px_-12px_rgba(0,0,0,0.18)] flex flex-col"
            role="dialog"
            aria-label="Workspace"
          >
            <header className="h-12 shrink-0 flex items-center gap-2 px-4 border-b border-border/60">
              <span className="font-serif text-sm">Workspace</span>
              <button
                onClick={onClose}
                aria-label="Fechar"
                className="ml-auto grid place-items-center h-7 w-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-3">
              {sections.map((s, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: 0.05 + i * 0.05, ease: EASE_OUT_EXPO }}
                  className={s.h}
                >
                  {s.node}
                </motion.div>
              ))}

              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.05 + sections.length * 0.05, ease: EASE_OUT_EXPO }}
                className="rounded-[14px] border border-border/60 bg-background/60 p-3 flex items-center gap-3"
              >
                <span className="grid place-items-center h-9 w-9 rounded-md bg-primary/10 text-primary">
                  <FolderOpen className="h-4 w-4" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium">Arquivos</div>
                  <div className="text-[11px] text-muted-foreground">Gerencie no painel dedicado</div>
                </div>
                <Link
                  to="/dashboard/files"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium"
                >
                  Abrir <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </motion.div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
