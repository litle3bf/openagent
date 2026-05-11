import { motion } from "framer-motion";
import { Maximize2, Minimize2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  icon?: React.ReactNode;
  expanded?: boolean;
  onExpandToggle?: () => void;
  headerExtra?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
};

export function WidgetShell({ title, icon, expanded, onExpandToggle, headerExtra, children, className }: Props) {
  return (
    <motion.div
      layout
      transition={{ type: "spring", stiffness: 260, damping: 28 }}
      className={cn(
        "relative h-full rounded-[16px] border border-border/70 bg-card shadow-sm overflow-hidden flex flex-col",
        className,
      )}
    >
      <div className="flex items-center gap-2 px-3 h-8 border-b border-border/50 bg-secondary/30 shrink-0">
        {icon && <span className="text-primary [&_svg]:h-3.5 [&_svg]:w-3.5">{icon}</span>}
        <span className="font-serif text-[13px] tracking-tight">{title}</span>
        <div className="ml-auto flex items-center gap-1">
          {headerExtra}
          {onExpandToggle && (
            <button
              type="button"
              onClick={onExpandToggle}
              aria-label={expanded ? "Minimizar" : "Expandir"}
              title={expanded ? "Minimizar" : "Expandir"}
              className="grid place-items-center h-6 w-6 rounded text-muted-foreground hover:text-primary hover:bg-primary/10 transition"
            >
              {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-hidden">{children}</div>
    </motion.div>
  );
}
