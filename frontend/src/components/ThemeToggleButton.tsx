import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/theme";

export function ThemeToggleButton() {
  const { theme, toggle, isToggling } = useTheme();
  const isDark = theme === "dark";

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (isToggling) return;
    const r = e.currentTarget.getBoundingClientRect();
    toggle({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  };

  return (
    <button
      onClick={handleClick}
      disabled={isToggling}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`group relative grid place-items-center h-7 w-7 rounded-md text-muted-foreground transition hover:text-primary hover:bg-primary/10 ${
        isToggling ? "cursor-wait opacity-60" : ""
      }`}
      style={{ overflow: "hidden" }}
    >
      <motion.span
        key={isDark ? "moon" : "sun"}
        initial={{ rotate: -90, scale: 0.4, opacity: 0 }}
        animate={{ rotate: 0, scale: [1, 0.9, 1.05, 1], opacity: 1 }}
        exit={{ rotate: 90, scale: 0.4, opacity: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="grid place-items-center"
      >
        {isDark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      </motion.span>
      <span className="pointer-events-none absolute top-full mt-1 right-0 whitespace-nowrap rounded bg-foreground px-1.5 py-0.5 text-[10px] font-medium text-background opacity-0 transition group-hover:opacity-100 z-20">
        {isDark ? "Light mode" : "Dark mode"}
      </span>
    </button>
  );
}
