import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, XCircle, Clock, Image as ImageIcon, RotateCw, Search } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Sparkle } from "@/components/sparkle";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";
import { HISTORY_TASKS } from "@/lib/mockData";
import { toast } from "sonner";

export const Route = createFileRoute("/dashboard/settings")({ component: SettingsPage });

const LS_KEY = "openagent-settings";

type SettingsState = {
  language: string;
  defaultMode: string;
  maxActions: number;
  systemPrompt: string;
  apiKey: string;
  model: string;
  notifyTaskComplete: boolean;
  devMode: boolean;
};

const DEFAULTS: SettingsState = {
  language: "en",
  defaultMode: "agent",
  maxActions: 20,
  systemPrompt: "",
  apiKey: "",
  model: "claude-sonnet-4-5",
  notifyTaskComplete: true,
  devMode: false,
};

function loadSettings(): SettingsState {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return DEFAULTS;
  }
}

function SettingsPage() {
  const [s, setS] = useState<SettingsState>(DEFAULTS);
  useEffect(() => setS(loadSettings()), []);

  const update = <K extends keyof SettingsState>(k: K, v: SettingsState[K]) =>
    setS((prev) => ({ ...prev, [k]: v }));

  const save = () => {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
    toast.success("Settings saved");
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto p-6 md:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <Sparkle size={18} className="text-primary" />
          <div>
            <h1 className="font-display text-2xl tracking-tight">Settings</h1>
            <p className="text-xs text-muted-foreground mt-0.5 font-mono">self-hosted</p>
          </div>
        </div>

        <Tabs defaultValue="general" className="space-y-4">
          <TabsList className="grid grid-cols-3 md:grid-cols-6 w-full">
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="agent">Agent</TabsTrigger>
            <TabsTrigger value="api">API</TabsTrigger>
            <TabsTrigger value="usage">Usage</TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="advanced">Advanced</TabsTrigger>
          </TabsList>

          {/* GENERAL */}
          <TabsContent value="general" className="space-y-4">
            <Card><CardContent className="p-5 space-y-4">
              <div className="font-semibold text-sm">Appearance</div>
              <div className="flex items-center justify-between text-sm">
                <span>Theme</span>
                <ThemeToggleButton />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lang">Language</Label>
                <select
                  id="lang"
                  value={s.language}
                  onChange={(e) => update("language", e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="en">English</option>
                  <option value="pt">Português</option>
                  <option value="es">Español</option>
                </select>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>Show top info bar</span>
                <Switch checked={s.notifyTaskComplete} onCheckedChange={(v) => update("notifyTaskComplete", v)} />
              </div>
              <Button onClick={save}>Save</Button>
            </CardContent></Card>
          </TabsContent>

          {/* AGENT */}
          <TabsContent value="agent" className="space-y-4">
            <Card><CardContent className="p-5 space-y-4">
              <div className="font-semibold text-sm">Agent behavior</div>
              <div className="space-y-2">
                <Label>Default mode</Label>
                <select
                  value={s.defaultMode}
                  onChange={(e) => update("defaultMode", e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="agent">Agent (autonomous)</option>
                  <option value="ask">Ask (single response)</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="max">Max actions per task</Label>
                <Input
                  id="max" type="number" min={1} max={100}
                  value={s.maxActions}
                  onChange={(e) => update("maxActions", parseInt(e.target.value || "0", 10))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sp">System prompt override</Label>
                <Textarea
                  id="sp" rows={6} className="font-mono text-xs"
                  placeholder="Leave empty to use default"
                  value={s.systemPrompt}
                  onChange={(e) => update("systemPrompt", e.target.value)}
                />
              </div>
              <Button onClick={save}>Save</Button>
            </CardContent></Card>
          </TabsContent>

          {/* API */}
          <TabsContent value="api" className="space-y-4">
            <Card><CardContent className="p-5 space-y-4">
              <div className="font-semibold text-sm">Anthropic API</div>
              <div className="space-y-2">
                <Label htmlFor="key">API key</Label>
                <Input
                  id="key" type="password" placeholder="sk-ant-…"
                  className="font-mono text-xs"
                  value={s.apiKey}
                  onChange={(e) => update("apiKey", e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">Stored locally in your browser.</p>
              </div>
              <div className="space-y-2">
                <Label>Model</Label>
                <select
                  value={s.model}
                  onChange={(e) => update("model", e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm font-mono"
                >
                  <option value="claude-sonnet-4-5">claude-sonnet-4-5</option>
                  <option value="claude-opus-4">claude-opus-4</option>
                  <option value="claude-haiku-4">claude-haiku-4</option>
                </select>
              </div>
              <Button onClick={save}>Save</Button>
            </CardContent></Card>
          </TabsContent>

          {/* USAGE */}
          <TabsContent value="usage" className="space-y-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard label="Hours used" value="62.4h" sub="of 100h">
                <Progress value={62.4} className="mt-3 h-1" />
              </StatCard>
              <StatCard label="Tasks" value="184" sub="this month" />
              <StatCard label="Captchas" value="342" sub="this month" />
              <StatCard label="Files created" value="47" sub="this month" />
            </div>
            <Card><CardContent className="p-5">
              <div className="font-semibold text-sm mb-3">Cost history</div>
              <ul className="text-sm space-y-2 font-mono">
                {[
                  ["May 2026", "$12.40"],
                  ["Apr 2026", "$8.92"],
                  ["Mar 2026", "$15.10"],
                ].map(([m, v]) => (
                  <li key={m} className="flex justify-between border-b border-border/50 pb-1.5">
                    <span className="text-muted-foreground">{m}</span><span>{v}</span>
                  </li>
                ))}
              </ul>
            </CardContent></Card>
          </TabsContent>

          {/* HISTORY */}
          <TabsContent value="history" className="space-y-3">
            <HistorySection />
          </TabsContent>

          {/* ADVANCED */}
          <TabsContent value="advanced" className="space-y-4">
            <Card><CardContent className="p-5 space-y-4">
              <div className="font-semibold text-sm">Developer options</div>
              <div className="flex items-center justify-between text-sm">
                <div>
                  <div>Debug mode</div>
                  <div className="text-[11px] text-muted-foreground">Verbose logs in console</div>
                </div>
                <Switch checked={s.devMode} onCheckedChange={(v) => update("devMode", v)} />
              </div>
              <div className="flex items-center justify-between text-sm">
                <div>
                  <div>Reset local data</div>
                  <div className="text-[11px] text-muted-foreground">Clears chat history & settings</div>
                </div>
                <Button
                  variant="destructive" size="sm"
                  onClick={() => {
                    localStorage.clear();
                    toast.success("Local data cleared");
                    setS(DEFAULTS);
                  }}
                >
                  Clear
                </Button>
              </div>
              <Button onClick={save}>Save</Button>
            </CardContent></Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, children }: { label: string; value: string; sub: string; children?: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-mono">{label}</div>
        <div className="mt-1 font-display text-2xl tracking-tight">{value}</div>
        <div className="text-[11px] text-muted-foreground mt-0.5">{sub}</div>
        {children}
      </CardContent>
    </Card>
  );
}

function HistorySection() {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "success" | "failed">("all");
  const tasks = HISTORY_TASKS.filter((t) =>
    (filter === "all" || t.status === filter) &&
    (q === "" || t.title.toLowerCase().includes(q.toLowerCase()))
  );
  return (
    <>
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks…" className="pl-9 h-9" />
        </div>
        <div className="flex gap-1.5">
          {(["all", "success", "failed"] as const).map((f) => (
            <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)} className="capitalize h-9">{f}</Button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        {tasks.map((t) => (
          <Card key={t.id}><CardContent className="p-3 flex items-center gap-3">
            <div className={`h-7 w-7 rounded-full grid place-items-center shrink-0 ${t.status === "success" ? "bg-emerald-500/10 text-emerald-500" : "bg-destructive/10 text-destructive"}`}>
              {t.status === "success" ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="text-sm truncate">{t.title}</div>
                <Badge variant="secondary" className="text-[9px]">{t.category}</Badge>
              </div>
              <div className="text-[11px] text-muted-foreground truncate">{t.summary}</div>
              <div className="text-[10px] text-muted-foreground flex items-center gap-3 mt-0.5 font-mono">
                <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{t.when}</span>
                <span>{(t.durationMs / 1000).toFixed(1)}s</span>
                <span className="inline-flex items-center gap-1"><ImageIcon className="h-3 w-3" />{t.screenshots}</span>
              </div>
            </div>
            <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => toast.success(`Re-running "${t.title}"…`)}>
              <RotateCw className="h-3 w-3" /> Re-run
            </Button>
          </CardContent></Card>
        ))}
        {tasks.length === 0 && (
          <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No tasks match.</CardContent></Card>
        )}
      </div>
    </>
  );
}
