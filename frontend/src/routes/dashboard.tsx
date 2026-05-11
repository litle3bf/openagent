import { useEffect, useState } from "react";
import {
  createFileRoute, Link, Outlet, useRouterState,
} from "@tanstack/react-router";
import {
  Settings, MessageSquare, PanelLeft, FolderOpen,
} from "lucide-react";
import { Sparkle } from "@/components/sparkle";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";

export const Route = createFileRoute("/dashboard")({ component: DashboardLayout });

const NAV = [
  { to: "/dashboard", label: "Chat", icon: MessageSquare, end: true },
  { to: "/dashboard/files", label: "Files", icon: FolderOpen },
  { to: "/dashboard/settings", label: "Settings", icon: Settings },
] as const;

const SIDEBAR_KEY = "cb_sidebar_open";

function DashboardLayout() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem(SIDEBAR_KEY);
    if (stored !== null) setSidebarOpen(stored === "1");
  }, []);

  const toggleSidebar = () => {
    setSidebarOpen((v) => {
      const next = !v;
      localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      return next;
    });
  };

  const isActive = (to: string, end?: boolean) => end ? path === to : path === to || path.startsWith(to + "/");

  return (
    <div className="h-screen flex bg-background">
      <aside
        className={`hidden md:flex flex-col border-r border-border/60 bg-sidebar overflow-hidden transition-[width] duration-200 ease-out ${sidebarOpen ? "w-60" : "w-0 border-r-0"}`}
      >
        <div className="w-60 flex flex-col h-full">
          <Link to="/" className="flex items-center gap-2 h-14 px-5 font-display font-semibold tracking-tight border-b border-border/60">
            <Sparkle size={18} className="text-primary" />
            OpenAgent
          </Link>
          <div className="px-5 py-3 border-b border-border/60 text-xs flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500/60 animate-ping" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span className="text-muted-foreground">Tokyo · Running</span>
            <span className="ml-auto text-foreground font-medium">53h</span>
          </div>
          <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto">
            {NAV.map((n) => (
              <Link key={n.to} to={n.to}
                className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition ${isActive(n.to, "end" in n ? n.end : false) ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}>
                <n.icon className="h-4 w-4" />{n.label}
              </Link>
            ))}
          </nav>
          <div className="p-2 border-t border-border/60">
            <div className="px-3 py-1.5 text-[11px] font-mono text-muted-foreground truncate">self-hosted</div>
          </div>
        </div>
      </aside>
      <main className="flex-1 min-w-0 flex flex-col overflow-hidden pb-14 md:pb-0">
        <div className="h-12 shrink-0 flex items-center gap-3 px-3 border-b border-border/50">
          <button
            onClick={toggleSidebar}
            aria-label="Toggle sidebar"
            className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
          {!sidebarOpen && (
            <div className="flex items-center gap-2">
              <Sparkle size={16} className="text-primary" />
              <span className="font-display text-[15px] tracking-tight">OpenAgent</span>
              <span className="mx-1 h-3 w-px bg-border" />
            </div>
          )}
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500/60 animate-ping" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            Tokyo · Running
          </span>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggleButton />
            <span className="text-xs text-muted-foreground">53h uptime</span>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-hidden">
          <Outlet />
        </div>
      </main>
      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 border-t border-border/60 bg-background/95 backdrop-blur grid grid-cols-3">
        {NAV.map((n) => (
          <Link key={n.to} to={n.to}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] ${isActive(n.to, "end" in n ? n.end : false) ? "text-primary" : "text-muted-foreground"}`}>
            <n.icon className="h-4 w-4" />{n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
