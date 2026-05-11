import { motion } from "framer-motion";
import { Target, LayoutGrid, Monitor } from "lucide-react";
import { cn } from "@/lib/utils";

export type ViewMode = "focus" | "workspace" | "immersive";

const OPTIONS: { id: ViewMode; label: string; tip: string; Icon: any }[] = [
  { id: "focus", label: "Focus", tip: "Layout padrão", Icon: Target },
  { id: "workspace", label: "Workspace", tip: "Mais espaço pra widgets", Icon: LayoutGrid },
  { id: "immersive", label: "Imersivo", tip: "Só desktop, tela cheia", Icon: Monitor },
];

export function ViewModeToggle({ mode, onChange }: { mode: ViewMode; onChange: (m: ViewMode) => void }) {
  return (
    <div className="inline-flex items-center gap-0.5 rounded-full border border-border/60 bg-secondary/30 p-0.5">
      {OPTIONS.map((opt) => {
        const active = mode === opt.id;
        const Icon = opt.Icon;
        return (
          <motion.button
            key={opt.id}
            onClick={() => onChange(opt.id)}
            whileTap={{ scale: 0.97 }}
            transition={{ duration: 0.15 }}
            title={opt.tip}
            aria-pressed={active}
            className={cn(
              "relative inline-flex items-center gap-1.5 rounded-full px-2.5 h-7 text-[11px] font-medium transition-colors",
              active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId="view-mode-pill"
                transition={{ type: "spring", stiffness: 400, damping: 30 }}
                className="absolute inset-0 rounded-full bg-primary shadow-sm"
              />
            )}
            <span className="relative inline-flex items-center gap-1.5">
              <Icon className="h-3 w-3" />
              <span className="hidden sm:inline">{opt.label}</span>
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}
