import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type Theme = "light" | "dark";

type ThemeCtx = {
  theme: Theme;
  toggle: (origin?: { x: number; y: number }) => void;
  isToggling: boolean;
};

const Ctx = createContext<ThemeCtx | null>(null);

const STORAGE_KEY = "theme";
const COOLDOWN_MS = 800;

function getInitial(): Theme {
  if (typeof window === "undefined") return "light";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {}
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(t: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", t === "dark");
  root.style.colorScheme = t;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [isToggling, setIsToggling] = useState(false);
  const cooldown = useRef(false);

  // Hydrate from storage on mount (avoid SSR mismatch by syncing after first paint)
  useEffect(() => {
    const t = getInitial();
    setTheme(t);
    applyTheme(t);
  }, []);

  const toggle = useCallback(
    (origin?: { x: number; y: number }) => {
      if (cooldown.current) return;
      cooldown.current = true;
      setIsToggling(true);

      const next: Theme = theme === "dark" ? "light" : "dark";

      const doSwap = () => {
        applyTheme(next);
        setTheme(next);
        try {
          localStorage.setItem(STORAGE_KEY, next);
        } catch {}
      };

      // Compute origin and radius for the radial reveal
      const x = origin?.x ?? window.innerWidth / 2;
      const y = origin?.y ?? window.innerHeight / 2;
      const maxR = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );

      const supportsVT =
        typeof (document as any).startViewTransition === "function" &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (supportsVT) {
        const transition = (document as any).startViewTransition(() => doSwap());
        transition.ready
          .then(() => {
            const clipFrom = `circle(0 at ${x}px ${y}px)`;
            const clipTo = `circle(${maxR}px at ${x}px ${y}px)`;
            document.documentElement.animate(
              { clipPath: [clipFrom, clipTo] },
              {
                duration: 600,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                pseudoElement: "::view-transition-new(root)",
              },
            );
          })
          .catch(() => {});
      } else {
        // Fallback: overlay div with expanding clip-path
        const overlay = document.createElement("div");
        const overlayBg = next === "dark" ? "#1A1815" : "#FAF9F5";
        overlay.style.cssText = `
          position: fixed; inset: 0; z-index: 2147483646;
          background: ${overlayBg};
          clip-path: circle(0 at ${x}px ${y}px);
          pointer-events: none;
          will-change: clip-path;
          transition: clip-path 600ms cubic-bezier(0.22, 1, 0.36, 1);
        `;
        document.body.appendChild(overlay);
        // force reflow then expand
        void overlay.offsetWidth;
        overlay.style.clipPath = `circle(${maxR}px at ${x}px ${y}px)`;
        // swap theme around midway so reveal looks correct
        window.setTimeout(doSwap, 300);
        window.setTimeout(() => overlay.remove(), 700);
      }

      window.setTimeout(() => {
        cooldown.current = false;
        setIsToggling(false);
      }, COOLDOWN_MS);
    },
    [theme],
  );

  return <Ctx.Provider value={{ theme, toggle, isToggling }}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTheme outside ThemeProvider");
  return v;
}
