import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { WorkspacePanel } from "./widgets/WorkspacePanel";
import { ConnectionPill } from "./widgets/ConnectionPill";
import { TopInfoBar } from "./widgets/TopInfoBar";
import { InfoStrip } from "./widgets/InfoStrip";
import {
  ArrowRight,
  Maximize2,
  Minimize2,
  Lock,
  KeyRound,
  Repeat,
  Activity,
  X,
  File as FileIcon,
  Folder,
  Link2,
  ChevronDown,
  LayoutGrid,
  ChevronRight,
  Wrench,
  Square,
  Paperclip,
  Trash2,
  Globe,
  MousePointerClick,
  LogOut,
  Keyboard,
  Eye,
  Camera,
  Code2,
  Terminal as TerminalIcon,
  Bookmark,
  Loader2,
  AlertTriangle,
  ArrowUp,
  Upload,
  Download,
  Pencil,
  Copy,
  ExternalLink,
  FileText,
  FileImage,
  FileCode,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Sparkle } from "@/components/sparkle";
import { useNavigate } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { TEMPLATE_LIBRARY } from "@/lib/mockData";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";


const DESKTOP_URL =
  (import.meta.env.VITE_DESKTOP_URL as string | undefined) ??
  "https://198-13-53-179.sslip.io/guacamole/#/client/MQBjAHBvc3RncmVzcWw=";
const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined) ??
  "https://198-13-53-179.sslip.io";

const HISTORY_KEY = "openagent-history";
const MAX_HISTORY = 30;
const MAX_IMAGES = 4;
const MAX_IMG_BYTES = 5 * 1024 * 1024;
const MIN_IMG_DIM = 256;

/* ============================== types ============================== */

type ChatRole = "user" | "assistant";
type ChatStatus = "streaming" | "done" | "error" | "aborted";

type ToolBlock = {
  kind: "tool";
  id: string;
  name?: string;
  input?: any;
  command?: string;
  output?: string;
  exitCode?: number;
  hasImage?: boolean;
  imageData?: string; // base64 (with data: prefix)
};
type TextBlock = { kind: "text"; text: string };
type Block = TextBlock | ToolBlock;

type ChatImage = { media_type: string; data: string; preview: string };

type ChatMsg = {
  role: ChatRole;
  blocks: Block[];
  images?: ChatImage[];
  error?: string;
  status?: ChatStatus;
  exitReason?: string;
  turn?: number;
  maxTurn?: number;
};

type Suggestion = { label: string; prompt: string };

type FileEntry = { name: string; type: "file" | "dir" | "link"; size?: number; mtime?: string };

/* ============================== root =============================== */

export function DashboardWorkspace() {
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [showDebugTerminal, setShowDebugTerminal] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);

  // Hidden Cmd/Ctrl+Shift+T to open the debug terminal
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === "T" || e.key === "t")) {
        e.preventDefault();
        setShowDebugTerminal((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative h-full flex flex-col gap-2 md:gap-2.5">
      <TopInfoBar />
      <div className="flex-1 min-h-0 grid gap-2 md:gap-2.5 grid-cols-1 md:grid-cols-[35fr_65fr] grid-rows-[minmax(0,1fr)]">
        <div className="relative z-20 min-w-0 min-h-0 h-full overflow-hidden">
          <ChatCard />
        </div>
        <div className="relative z-0 min-w-0 min-h-0 h-full overflow-hidden">
          <PCCard />
        </div>
      </div>
      <InfoStrip />

      {/* Floating workspace button */}
      <motion.button
        type="button"
        onClick={() => setWorkspaceOpen(true)}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        aria-label="Workspace"
        title="Workspace"
        className="fixed bottom-5 right-5 z-30 grid place-items-center h-11 w-11 rounded-full bg-primary/90 text-primary-foreground shadow-lg backdrop-blur hover:bg-primary transition-colors"
      >
        <LayoutGrid className="h-5 w-5" />
      </motion.button>

      <WorkspacePanel open={workspaceOpen} onClose={() => setWorkspaceOpen(false)} />

      <AnimatePresence>
        {showFullscreen && <FullscreenPC onClose={() => setShowFullscreen(false)} />}
      </AnimatePresence>

      {/* Hidden debug terminal — Cmd/Ctrl+Shift+T */}
      <AnimatePresence>
        {showDebugTerminal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowDebugTerminal(false)}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm grid place-items-center p-6"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl h-[60vh]"
            >
              <TerminalCard />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}


/* =============================== Shell ============================= */

function Shell({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`relative h-full rounded-[20px] border border-border/70 bg-card shadow-lift overflow-hidden flex flex-col ${className}`}
    >
      {children}
    </div>
  );
}

/* =========================== Chat helpers ========================== */

function loadHistory(): ChatMsg[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

function saveHistory(messages: ChatMsg[]) {
  if (typeof window === "undefined") return;
  try {
    const trimmed = messages.slice(-MAX_HISTORY);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore quota */
  }
}

async function fileToImage(file: File): Promise<ChatImage | null> {
  if (!file.type.startsWith("image/")) {
    toast.error("Apenas imagens são suportadas");
    return null;
  }

  let blob: Blob = file;
  let mediaType = file.type;

  // Compress > 5MB to JPEG q80
  if (blob.size > MAX_IMG_BYTES) {
    try {
      blob = await compressToJpeg(file, 0.8);
      mediaType = "image/jpeg";
    } catch {
      toast.error("Falha ao comprimir imagem");
      return null;
    }
  }

  // Check dimensions
  const dims = await getImageDimensions(blob);
  if (!dims || dims.w < MIN_IMG_DIM || dims.h < MIN_IMG_DIM) {
    toast.error("Imagem muito pequena (mínimo 256x256)");
    return null;
  }

  const dataUrl = await blobToDataUrl(blob);
  const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
  return { media_type: mediaType, data: base64, preview: dataUrl };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function getImageDimensions(blob: Blob): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

async function compressToJpeg(file: File, quality: number): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width;
  canvas.height = bmp.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0);
  return await new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      "image/jpeg",
      quality,
    ),
  );
}

function parseSSE(raw: string): { event: string; data: string } | null {
  const lines = raw.split("\n");
  let event = "message";
  const dataLines: string[] = [];
  for (const line of lines) {
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).replace(/^ /, ""));
  }
  if (!dataLines.length && event === "message") return null;
  return { event, data: dataLines.join("\n") };
}

/* =============================== Chat ============================== */

function ChatCard() {
  const [messages, setMessages] = useState<ChatMsg[]>(() => loadHistory());
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [pendingImages, setPendingImages] = useState<ChatImage[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [retryFn, setRetryFn] = useState<null | (() => void)>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, suggestions]);

  useEffect(() => saveHistory(messages), [messages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const addImages = useCallback(
    async (files: File[]) => {
      if (!files.length) return;
      const slots = MAX_IMAGES - pendingImages.length;
      if (slots <= 0) {
        toast.error(`Máximo de ${MAX_IMAGES} imagens por mensagem`);
        return;
      }
      const accepted: ChatImage[] = [];
      for (const f of files.slice(0, slots)) {
        const img = await fileToImage(f);
        if (img) accepted.push(img);
      }
      if (accepted.length) setPendingImages((p) => [...p, ...accepted]);
    },
    [pendingImages.length],
  );

  // Paste handler
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.kind === "file") {
          const f = it.getAsFile();
          if (f && f.type.startsWith("image/")) files.push(f);
        }
      }
      if (files.length) {
        e.preventDefault();
        addImages(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addImages]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const send = useCallback(
    async (text: string, imagesOverride?: ChatImage[], opts?: { asContinue?: boolean }) => {
      const asContinue = !!opts?.asContinue;
      const t = asContinue ? "(continue)" : text.trim();
      const images = asContinue ? [] : (imagesOverride ?? pendingImages);
      if (!asContinue && !t && images.length === 0) return;
      if (running) return;
      if (!asContinue) setInput("");
      setPendingImages([]);
      setSuggestions([]);
      setRetryFn(null);

      const history = messages.flatMap((m) => {
        const content = m.blocks
          .filter((b): b is TextBlock => b.kind === "text")
          .map((b) => b.text)
          .join("");
        return content ? [{ role: m.role, content }] : [];
      });

      setMessages((m) => [
        ...m,
        ...(asContinue
          ? []
          : [
              {
                role: "user" as ChatRole,
                blocks: t ? [{ kind: "text" as const, text: t }] : [],
                images: images.length ? images : undefined,
                status: "done" as ChatStatus,
              },
            ]),
        { role: "assistant", blocks: [], status: "streaming" },
      ]);
      setRunning(true);

      const ctrl = new AbortController();
      abortRef.current = ctrl;

      const updateAssistant = (fn: (msg: ChatMsg) => ChatMsg) => {
        setMessages((all) => {
          const copy = [...all];
          const idx = copy.length - 1;
          if (idx < 0 || copy[idx].role !== "assistant") return all;
          copy[idx] = fn(copy[idx]);
          return copy;
        });
      };

      const upsertTool = (id: string, patch: Partial<ToolBlock>) => {
        updateAssistant((msg) => {
          const blocks = [...msg.blocks];
          const i = blocks.findIndex((b) => b.kind === "tool" && b.id === id);
          if (i >= 0) {
            blocks[i] = { ...(blocks[i] as ToolBlock), ...patch };
          } else {
            blocks.push({ kind: "tool", id, ...patch });
          }
          return { ...msg, blocks };
        });
      };

      const appendText = (delta: string) => {
        updateAssistant((msg) => {
          const blocks = [...msg.blocks];
          const last = blocks[blocks.length - 1];
          if (last && last.kind === "text") {
            blocks[blocks.length - 1] = { kind: "text", text: last.text + delta };
          } else {
            blocks.push({ kind: "text", text: delta });
          }
          return { ...msg, blocks };
        });
      };

      let aborted = false;
      let gotAnyText = false;

      try {
        const body: any = { message: t, history };
        if (images.length) {
          body.images = images.map((i) => ({ media_type: i.media_type, data: i.data }));
        }
        const res = await fetch(`${API_URL}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          const msg = `Erro ${res.status}`;
          toast.error(msg);
          throw new Error(msg);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });

          let idx;
          while ((idx = buf.indexOf("\n\n")) !== -1) {
            const raw = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            const ev = parseSSE(raw);
            if (!ev) continue;
            handleEvent(ev);
          }
        }

        function handleEvent({ event, data }: { event: string; data: string }) {
          let parsed: any = {};
          try {
            parsed = data ? JSON.parse(data) : {};
          } catch {
            parsed = { raw: data };
          }
          switch (event) {
            case "text":
              if (typeof parsed.delta === "string") {
                gotAnyText = true;
                appendText(parsed.delta);
              }
              break;
            case "tool_use":
              upsertTool(String(parsed.id), {
                name: parsed.name,
                input: parsed.input,
              });
              break;
            case "tool_run":
              upsertTool(String(parsed.id), { command: parsed.command });
              break;
            case "tool_result":
              upsertTool(String(parsed.id), {
                output: parsed.output,
                exitCode: parsed.exit_code,
                hasImage: !!parsed.has_image,
                imageData: parsed.image
                  ? parsed.image.startsWith("data:")
                    ? parsed.image
                    : `data:image/png;base64,${parsed.image}`
                  : undefined,
              });
              break;
            case "suggestions":
              if (Array.isArray(parsed.items)) {
                setSuggestions(
                  parsed.items
                    .filter((it: any) => it && it.label && it.prompt)
                    .slice(0, 4),
                );
              }
              break;
            case "error":
              updateAssistant((msg) => ({
                ...msg,
                error: parsed.message ?? "Error",
                status: "error",
              }));
              break;
            case "done":
              updateAssistant((msg) => ({
                ...msg,
                status: "done",
                exitReason: typeof parsed.exit_reason === "string" ? parsed.exit_reason : msg.exitReason,
              }));
              break;
            case "stop_reason":
              updateAssistant((msg) => ({
                ...msg,
                turn: typeof parsed.turn === "number" ? parsed.turn : msg.turn,
                maxTurn: 20,
              }));
              break;
            default:
              break;
          }
        }
      } catch (e: any) {
        if (e?.name === "AbortError") {
          aborted = true;
        } else {
          updateAssistant((msg) => ({
            ...msg,
            error: e?.message ?? "Network error",
            status: "error",
          }));
          // Offer retry
          setRetryFn(() => () => send(text, images, opts));
          toast.error("Conexão perdida — toque para retomar");
        }
      } finally {
        // Cleanup orphan tool_run blocks (no result)
        updateAssistant((msg) => {
          const blocks = msg.blocks.filter(
            (b) =>
              b.kind !== "tool" ||
              (b as ToolBlock).output !== undefined ||
              (b as ToolBlock).exitCode !== undefined ||
              !((b as ToolBlock).command || (b as ToolBlock).name),
          );
          let next: ChatMsg = { ...msg, blocks };
          if (aborted) {
            if (!gotAnyText) {
              next = {
                ...next,
                blocks: [...blocks, { kind: "text", text: "[interrompido]" }],
              };
            }
            next.status = "aborted";
          } else if (!next.status || next.status === "streaming") {
            next.status = "done";
          }
          return next;
        });
        setRunning(false);
        abortRef.current = null;
      }
    },
    [messages, running, pendingImages],
  );

  const onSuggestionClick = (s: Suggestion) => {
    setSuggestions([]);
    void send(s.prompt);
  };

  // Listen for quick-prompt dispatches from InfoStrip
  useEffect(() => {
    const onPrompt = (e: Event) => {
      const detail = (e as CustomEvent<{ text: string }>).detail;
      if (!detail?.text) return;
      if (running) {
        setInput((prev) => (prev ? prev : detail.text));
        return;
      }
      void send(detail.text);
    };
    window.addEventListener("openagent:prompt", onPrompt as EventListener);
    return () => window.removeEventListener("openagent:prompt", onPrompt as EventListener);
  }, [send, running]);

  const clearChat = () => {
    abortRef.current?.abort();
    setMessages([]);
    setSuggestions([]);
    setPendingImages([]);
    setRetryFn(null);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch {
      /* ignore */
    }
  };

  return (
    <Shell className="chat-panel relative z-20">
      <div className="px-4 py-3 border-b border-border/60 flex items-center gap-2">
        <span className="text-primary"><Sparkle size={14} /></span>
        <span className="font-serif text-base">Claude</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="ml-1 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-mono text-muted-foreground hover:text-foreground hover:bg-secondary border border-border/60"
            >
              Templates <ChevronDown className="h-3 w-3" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-72">
            <DropdownMenuLabel className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
              Quick prompts
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {TEMPLATE_LIBRARY.map((t) => (
              <DropdownMenuItem
                key={t.id}
                onSelect={() => setInput(t.prompt)}
                className="flex flex-col items-start gap-0.5 py-2"
              >
                <span className="text-[12px]">{t.name}</span>
                <span className="text-[10px] text-muted-foreground line-clamp-1">{t.description}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {running && (
          <span className="ml-auto text-[10px] text-primary inline-flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" /> working
          </span>
        )}
        <button
          type="button"
          onClick={clearChat}
          aria-label="Limpar conversa"
          className={`${running ? "" : "ml-auto"} rounded-md p-1 text-muted-foreground hover:text-foreground hover:bg-secondary`}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div
        ref={dropRef}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const files = Array.from(e.dataTransfer.files).filter((f) =>
            f.type.startsWith("image/"),
          );
          if (files.length) addImages(files);
        }}
        className={`relative z-10 flex-1 min-h-0 overflow-hidden bg-background ${dragOver ? "ring-2 ring-primary/60" : ""}`}
      >
        <div ref={scroller} className="chat-messages h-full p-4 space-y-2 chat-scroll">
          {messages.length === 0 && (
            <div className="text-[12px] text-muted-foreground">
              Send a command — Claude will drive your machine.
            </div>
          )}
          <AnimatePresence initial={false}>
            {messages.map((m, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}
                className={`message-bubble text-[12px] leading-relaxed max-w-[92%] min-w-0 rounded-2xl px-3 py-2 space-y-1.5 overflow-hidden ${
                  m.role === "user"
                    ? "ml-auto bg-primary/15 text-foreground rounded-br-sm"
                    : "bg-card border border-border/60 rounded-bl-sm"
                }`}
              >
                {m.images && m.images.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pb-1">
                    {m.images.map((img, k) => (
                      <img
                        key={k}
                        src={img.preview ?? `data:${img.media_type};base64,${img.data}`}
                        alt=""
                        className="h-16 w-16 object-cover rounded-md border border-border/60"
                      />
                    ))}
                  </div>
                )}
                {m.blocks.map((b, j) =>
                  b.kind === "text" ? (
                    <div key={j} className="whitespace-pre-wrap min-w-0 max-w-full">{b.text}</div>
                  ) : (
                    <ToolBubble key={j} block={b} />
                  ),
                )}
                {m.role === "assistant" &&
                  m.blocks.length === 0 &&
                  m.status === "streaming" && <TypingDots />}
                {m.role === "assistant" &&
                  m.status === "streaming" &&
                  typeof m.turn === "number" && (
                    <div className="text-[10px] text-muted-foreground inline-flex items-center gap-1">
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      working
                    </div>
                  )}
                {m.error && (
                  <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1 flex items-start gap-1.5">
                    <AlertTriangle className="h-3 w-3 mt-0.5 shrink-0" />
                    <span>{m.error}</span>
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>

          {(() => {
            const last = messages[messages.length - 1];
            const showContinue =
              !running &&
              last &&
              last.role === "assistant" &&
              last.status === "done" &&
              last.exitReason === "max_turns";
            if (showContinue) {
              return (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => void send("", undefined, { asContinue: true })}
                    className="text-[11px] rounded-full bg-primary text-primary-foreground hover:bg-primary/90 px-3 py-1 inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <ArrowRight className="h-3 w-3" />
                    Continuar tarefa
                  </button>
                </div>
              );
            }
            if (suggestions.length > 0) {
              return (
                <div className="pt-1 -mx-1 overflow-x-auto">
                  <div className="flex gap-1.5 px-1">
                    {suggestions.map((s, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => onSuggestionClick(s)}
                        className="shrink-0 text-[11px] rounded-full bg-secondary text-foreground/80 hover:bg-secondary/80 px-2.5 py-1 border border-border/60 shadow-sm"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            }
            return null;
          })()}

          {retryFn && !running && (
            <button
              type="button"
              onClick={() => {
                const fn = retryFn;
                setRetryFn(null);
                fn();
              }}
              className="text-[11px] text-red-700 underline"
            >
              Conexão perdida — clicar pra retomar
            </button>
          )}
        </div>
      </div>

      {pendingImages.length > 0 && (
        <div className="px-3 pt-2 flex flex-wrap gap-1.5 border-t border-border/60 bg-card">
          {pendingImages.map((img, i) => (
            <div key={i} className="relative">
              <img
                src={img.preview}
                alt=""
                className="h-12 w-12 object-cover rounded-md border border-border/60"
              />
              <button
                type="button"
                onClick={() =>
                  setPendingImages((p) => p.filter((_, k) => k !== i))
                }
                className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-foreground text-background inline-flex items-center justify-center"
                aria-label="Remover imagem"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="relative z-30 px-3 py-2 border-t border-border/60 bg-card flex items-center gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) addImages(files);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="h-7 w-7 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary inline-flex items-center justify-center"
          aria-label="Anexar imagem"
        >
          <Paperclip className="h-3.5 w-3.5" />
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Send a command…"
          className="flex-1 text-[12px] rounded-full border border-border/60 px-3 py-1.5 bg-secondary/30 outline-none focus:border-primary/60 placeholder:text-muted-foreground"
        />
        {running ? (
          <button
            type="button"
            onClick={stop}
            className="h-7 w-7 rounded-full bg-red-600 text-white inline-flex items-center justify-center hover:bg-red-700"
            aria-label="Parar"
          >
            <Square className="h-3 w-3" fill="currentColor" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim() && pendingImages.length === 0}
            className="h-7 w-7 rounded-full bg-primary text-primary-foreground inline-flex items-center justify-center disabled:opacity-50"
            aria-label="Enviar"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </form>
    </Shell>
  );
}

/* ============================ Tool UI ============================== */

function toolMeta(block: ToolBlock): {
  Icon: React.ComponentType<{ className?: string }>;
  title: React.ReactNode;
  oneLiner?: React.ReactNode;
} {
  const name = block.name ?? "tool";
  const input = block.input ?? {};
  switch (name) {
    case "browser_open":
      return {
        Icon: Globe,
        title: <>Navegando para <span className="font-mono">{String(input.url ?? "")}</span></>,
        oneLiner: input.url ? (
          <span className="font-mono text-[10px] bg-secondary px-1.5 py-0.5 rounded-full">
            {String(input.url)}
          </span>
        ) : null,
      };
    case "browser_click":
      return {
        Icon: MousePointerClick,
        title: <>Clicando em <span className="font-mono">{String(input.target ?? input.selector ?? "")}</span></>,
      };
    case "browser_type": {
      const isPwd =
        input.is_password === true ||
        (typeof input.element_type === "string" && input.element_type === "password");
      return {
        Icon: Keyboard,
        title: (
          <>
            Digitando em <span className="font-mono">{String(input.target ?? input.selector ?? "")}</span>
            {!isPwd && input.text ? (
              <span className="ml-1 text-muted-foreground">: "{String(input.text)}"</span>
            ) : null}
            {isPwd && <span className="ml-1 text-muted-foreground">(senha)</span>}
          </>
        ),
      };
    }
    case "browser_read":
      return { Icon: Eye, title: "Lendo página" };
    case "browser_screenshot":
      return { Icon: Camera, title: "Capturando tela" };
    case "browser_eval":
      return { Icon: Code2, title: "Executando JS" };
    case "bash": {
      const cmd = block.command ?? String(input.command ?? "");
      const first = cmd.split("\n")[0]?.slice(0, 80) ?? "";
      return {
        Icon: TerminalIcon,
        title: <span className="font-mono truncate">{first || "bash"}</span>,
      };
    }
    case "remember":
      return {
        Icon: Bookmark,
        title: <>Anotando: <span className="italic">{String(input.note ?? "")}</span></>,
      };
    default:
      return { Icon: Wrench, title: name };
  }
}

function ToolBubble({ block }: { block: ToolBlock }) {
  const hasResult = block.output !== undefined || block.exitCode !== undefined || block.hasImage;
  const isError = hasResult && block.exitCode !== undefined && block.exitCode !== 0;
  const [open, setOpen] = useState(isError);
  const [showDetails, setShowDetails] = useState(false);
  const { Icon, title, oneLiner } = toolMeta(block);

  // Try to parse browser snapshot from result for one-liner
  const snapshot = useMemo(() => {
    if (!block.output) return null;
    try {
      const j = JSON.parse(block.output);
      if (j && typeof j === "object" && (j.url || j.title)) return j;
    } catch {
      /* not json */
    }
    return null;
  }, [block.output]);

  const isBrowser = (block.name ?? "").startsWith("browser_");

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.18 }}
      className="rounded-lg border border-border/70 bg-secondary/40 text-[11px]"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-1.5 px-2 py-1 text-left"
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        <Icon className="h-3 w-3 text-primary" />
        <span className="font-medium truncate">{title}</span>
        {oneLiner && <span className="ml-1">{oneLiner}</span>}
        {!hasResult ? (
          <span className="ml-auto inline-flex items-center gap-1 text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
          </span>
        ) : (
          <span
            className={`ml-auto h-2 w-2 rounded-full ${
              isError ? "bg-red-500" : "bg-emerald-500"
            }`}
          />
        )}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="px-2 pb-2 space-y-1.5 font-mono">
              {block.command && (
                <pre className="whitespace-pre-wrap break-words bg-[#1a1a1a] text-emerald-300 rounded px-2 py-1">
                  $ {block.command}
                </pre>
              )}

              {block.hasImage && block.imageData && (
                <img
                  src={block.imageData}
                  alt="screenshot"
                  className="rounded border border-border/60 max-h-64 w-auto"
                />
              )}

              {snapshot && isBrowser && (
                <div className="text-[10px] text-foreground/80 bg-card border border-border/60 rounded px-2 py-1">
                  <div className="truncate">
                    {snapshot.title && <span className="font-medium">{snapshot.title}</span>}
                    {snapshot.url && (
                      <span className="ml-1 text-muted-foreground">— {snapshot.url}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDetails((v) => !v)}
                    className="text-primary mt-0.5"
                  >
                    {showDetails ? "Ocultar elementos" : "Ver elementos visíveis"}
                  </button>
                  {showDetails && (
                    <pre className="whitespace-pre-wrap break-words mt-1 max-h-40 overflow-auto">
                      {block.output}
                    </pre>
                  )}
                </div>
              )}

              {!snapshot && block.output !== undefined && (
                <pre
                  className={`whitespace-pre-wrap break-words rounded px-2 py-1 max-h-40 overflow-auto ${
                    isError
                      ? "bg-destructive/10 border border-destructive/30 text-destructive"
                      : "bg-card border border-border/60"
                  }`}
                >
                  {block.output}
                </pre>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function TypingDots() {
  return (
    <span className="inline-flex gap-1 py-1">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 rounded-full bg-muted-foreground/60 animate-bounce"
          style={{ animationDelay: `${i * 120}ms` }}
        />
      ))}
    </span>
  );
}

/* =============================== PC ================================ */

type ToolbarItem = {
  id: string;
  Icon: React.ComponentType<{ className?: string }>;
  label: string;
  url: string;
};

const TOOLBAR_ITEMS: ToolbarItem[] = [
  { id: "files", Icon: Upload, label: "Files", url: "http://localhost:8082" },
  { id: "notas", Icon: FileText, label: "Notas", url: "http://localhost:8083" },
  { id: "senhas", Icon: Lock, label: "Senhas", url: "http://localhost:8084" },
  { id: "2fa", Icon: KeyRound, label: "2FA", url: "http://localhost:8085" },
  { id: "tarefas", Icon: Repeat, label: "Tarefas", url: "http://localhost:8086" },
  { id: "status", Icon: Activity, label: "Status", url: "http://localhost:61208" },
];

const SHORTCUTS: { name: string; url: string }[] = [
  { name: "Gmail", url: "https://gmail.com" },
  { name: "Google Drive", url: "https://drive.google.com" },
  { name: "Notion", url: "https://notion.so" },
  { name: "GitHub", url: "https://github.com" },
  { name: "Aliexpress", url: "https://aliexpress.com" },
  { name: "Shopify", url: "https://shopify.com" },
];

async function openUrlInDesktop(url: string): Promise<boolean> {
  try {
    const r = await fetch(`${API_URL}/api/agent/open-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (!r.ok) throw new Error(String(r.status));
    return true;
  } catch {
    toast.error("Não foi possível abrir. Tente novamente.");
    return false;
  }
}

function PCCard() {
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeWrapRef = useRef<HTMLDivElement>(null);
  const [isFs, setIsFs] = useState(false);
  const [openShortcuts, setOpenShortcuts] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [controlMode, setControlMode] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("pc-control-mode") === "1";
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem("pc-control-mode", controlMode ? "1" : "0");
    }
  }, [controlMode]);

  useEffect(() => {
    const onChange = () => setIsFs(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Auto-enable control mode when entering fullscreen, disable on exit
  useEffect(() => {
    if (isFs) setControlMode(true);
    else setControlMode(false);
  }, [isFs]);

  // ESC exits control mode; click outside iframe also exits
  useEffect(() => {
    if (!controlMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setControlMode(false);
        if (isFs) {
          // prevent browser from also exiting fullscreen on first ESC
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (iframeWrapRef.current && !iframeWrapRef.current.contains(e.target as Node)) {
        setControlMode(false);
      }
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("mousedown", onDocClick);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("mousedown", onDocClick);
    };
  }, [controlMode, isFs]);

  const toggleFullscreen = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (containerRef.current) {
      await containerRef.current.requestFullscreen();
    }
  };

  const handleClick = async (item: ToolbarItem) => {
    setBusy(item.id);
    await openUrlInDesktop(item.url);
    setBusy(null);
  };

  const handleShortcut = async (url: string) => {
    setBusy(url);
    const ok = await openUrlInDesktop(url);
    setBusy(null);
    if (ok) setOpenShortcuts(false);
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full rounded-[20px] border border-border/70 bg-card shadow-lift overflow-hidden flex flex-col"
    >
      <div className="flex items-center gap-1.5 px-3 h-8 border-b border-border/60 bg-secondary/40 shrink-0">
        <div className="text-[10px] text-muted-foreground font-mono truncate">desktop · live</div>

        <div className="ml-2 flex items-center gap-1">
          {TOOLBAR_ITEMS.map((item) => {
            const Icon = item.Icon;
            const loading = busy === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleClick(item)}
                disabled={loading}
                aria-label={item.label}
                title={item.label}
                className="group relative grid place-items-center h-6 w-6 rounded text-muted-foreground transition hover:text-primary hover:bg-primary/10 disabled:opacity-50"
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" />}
              </button>
            );
          })}
          <button
            onClick={() => setOpenShortcuts(true)}
            aria-label="Atalhos"
            title="Atalhos"
            className="grid place-items-center h-6 w-6 rounded text-muted-foreground transition hover:text-primary hover:bg-primary/10"
          >
            <Wrench className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            onClick={toggleFullscreen}
            aria-label={isFs ? "Sair de tela cheia" : "Tela cheia"}
            title={isFs ? "Sair de tela cheia" : "Tela cheia"}
            className="rounded-md p-1 text-muted-foreground hover:text-foreground hover:bg-secondary"
          >
            {isFs ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
      <div className="relative flex-1 min-h-0 bg-letterbox overflow-hidden flex items-center justify-center">
        <div
          ref={iframeWrapRef}
          onDoubleClick={() => setControlMode(true)}
          className={cn(
            "relative iframe-embed overflow-hidden bg-card transition-all duration-200",
            controlMode && "ring-2 ring-primary/40"
          )}
          style={{ width: "100%", height: "100%" }}
          title={controlMode ? undefined : "Modo visualização — clique pra controlar"}
        >
          <iframe
            src={DESKTOP_URL}
            title="Remote desktop"
            allow="fullscreen; clipboard-read; clipboard-write"
            className="block border-0 bg-card w-full h-full"
            scrolling="no"
            style={{ pointerEvents: controlMode ? "auto" : "none" }}
          />
          {!controlMode && (
            <button
              type="button"
              onClick={() => setControlMode(true)}
              aria-label="Assumir controle do desktop"
              className="absolute inset-0 cursor-pointer bg-transparent"
            />
          )}

          <AnimatePresence>
            {controlMode && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className="absolute top-2 right-2 flex items-center gap-1.5 rounded-full bg-background/85 backdrop-blur px-2.5 py-1 text-[10px] font-medium text-primary shadow-sm pointer-events-none"
              >
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-primary/70 animate-ping" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary" />
                </span>
                Controlando
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            key={controlMode ? "exit" : "take"}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => {
              e.stopPropagation();
              setControlMode((v) => !v);
            }}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3.5 py-1.5 text-xs font-semibold shadow-lift transition-transform hover:scale-[1.02] hover:bg-primary/90"
          >
            {controlMode ? (<><LogOut className="h-3.5 w-3.5" />Sair do controle</>) : (<><MousePointerClick className="h-3.5 w-3.5" />Assumir controle</>)}
          </motion.button>
        </div>
      </div>

      <AnimatePresence>
        {openShortcuts && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
            onClick={() => setOpenShortcuts(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 4 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-[20px] border border-border/70 bg-card shadow-lift p-6"
            >
              <div className="mb-1">
                <h2 className="font-display text-2xl tracking-tight">Atalhos rápidos</h2>
                <p className="text-sm text-muted-foreground">
                  Sites e apps que o Claude pode abrir pra você
                </p>
              </div>
              <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {SHORTCUTS.map((s) => (
                  <button
                    key={s.url}
                    onClick={() => handleShortcut(s.url)}
                    disabled={busy === s.url}
                    className="group rounded-xl border border-border/70 bg-secondary/30 p-4 text-left transition hover:border-primary/50 hover:bg-primary/5 disabled:opacity-50"
                  >
                    <div className="font-display text-base">{s.name}</div>
                    <div className="mt-1 font-mono text-[11px] text-muted-foreground truncate">
                      {s.url.replace(/^https?:\/\//, "")}
                    </div>
                    {busy === s.url && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin mt-2 text-primary" />
                    )}
                  </button>
                ))}
              </div>
              <div className="mt-6 flex justify-end">
                <button
                  onClick={() => setOpenShortcuts(false)}
                  className="rounded-md border border-border/70 px-4 py-2 text-sm hover:bg-secondary transition"
                >
                  Cancelar
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FullscreenPC({ onClose }: { onClose: () => void }) {
  // Fullscreen defaults to control mode ON (user clearly wants to interact)
  const [controlMode, setControlMode] = useState(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (controlMode) {
          setControlMode(false);
          e.preventDefault();
          e.stopPropagation();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [controlMode, onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
    >
      <motion.div
        initial={{ scale: 0.97, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.97, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full h-full max-w-[1600px] max-h-[95vh] rounded-2xl overflow-hidden bg-card shadow-lift flex flex-col"
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border/60 bg-secondary/40 shrink-0">
          <div className="text-xs text-muted-foreground font-mono">desktop · live</div>
          <button onClick={onClose} className="ml-auto text-muted-foreground hover:text-foreground p-1">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 bg-letterbox flex items-center justify-center overflow-hidden p-3 sm:p-4">
          <div
            onDoubleClick={() => setControlMode(true)}
            className={cn(
              "relative iframe-embed overflow-hidden bg-card transition-all duration-200",
              controlMode && "ring-2 ring-primary/40"
            )}
            style={{ aspectRatio: "16 / 9", maxWidth: "100%", maxHeight: "100%", height: "100%", width: "auto" }}
            title={controlMode ? undefined : "Modo visualização — clique pra controlar"}
          >
            <iframe
              src={DESKTOP_URL}
              title="Remote desktop fullscreen"
              allow="fullscreen; clipboard-read; clipboard-write"
              className="block border-0 bg-card w-full h-full"
              scrolling="no"
              style={{ pointerEvents: controlMode ? "auto" : "none" }}
            />
            {!controlMode && (
              <button
                type="button"
                onClick={() => setControlMode(true)}
                aria-label="Assumir controle do desktop"
                className="absolute inset-0 cursor-pointer bg-transparent"
              />
            )}

            <AnimatePresence>
              {controlMode && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="absolute top-2 right-2 flex items-center gap-1.5 rounded-full bg-background/85 backdrop-blur px-2.5 py-1 text-[10px] font-medium text-primary shadow-sm pointer-events-none"
                >
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-primary/70 animate-ping" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary" />
                  </span>
                  Controlando
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              key={controlMode ? "exit" : "take"}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => {
                e.stopPropagation();
                setControlMode((v) => !v);
              }}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3.5 py-1.5 text-xs font-semibold shadow-lift transition-transform hover:scale-[1.02] hover:bg-primary/90"
            >
              {controlMode ? (<><LogOut className="h-3.5 w-3.5" />Sair do controle</>) : (<><MousePointerClick className="h-3.5 w-3.5" />Assumir controle</>)}
            </motion.button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ============================== Files ============================== */

const ROOT_PATH = "/root/agent_home";

function getExt(name: string) {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

function FileTypeIcon({ name, className = "h-3.5 w-3.5" }: { name: string; className?: string }) {
  const ext = getExt(name);
  if (["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp"].includes(ext))
    return <FileImage className={`${className} text-[oklch(0.65_0.18_30)]`} />;
  if (["md", "txt", "log", "rst"].includes(ext))
    return <FileText className={`${className} text-muted-foreground`} />;
  if (["js", "ts", "tsx", "jsx", "py", "rb", "go", "rs", "java", "c", "cpp", "html", "css", "json", "yaml", "yml", "toml", "xml", "sh"].includes(ext))
    return <FileCode className={`${className} text-[oklch(0.55_0.15_240)]`} />;
  if (["csv", "xlsx", "xls", "tsv"].includes(ext))
    return <FileSpreadsheet className={`${className} text-[oklch(0.6_0.15_150)]`} />;
  if (["zip", "tar", "gz", "rar", "7z"].includes(ext))
    return <FileArchive className={`${className} text-muted-foreground`} />;
  return <FileIcon className={`${className} text-muted-foreground`} />;
}

function joinPath(base: string, name: string) {
  if (!base || base === "/") return `/${name}`;
  return `${base.replace(/\/$/, "")}/${name}`;
}
function parentPath(p: string) {
  if (!p || p === "/") return "/";
  const trimmed = p.replace(/\/$/, "");
  const i = trimmed.lastIndexOf("/");
  return i <= 0 ? "/" : trimmed.slice(0, i);
}

type CtxMenu = { x: number; y: number; entry: FileEntry } | null;
type PreviewState = { entry: FileEntry; path: string } | null;

export function FilesCard({ expanded, onExpandToggle }: { expanded?: boolean; onExpandToggle?: () => void } = {}) {
  const [path, setPath] = useState<string>(ROOT_PATH);
  const [cwd, setCwd] = useState<string>(ROOT_PATH);
  const [entries, setEntries] = useState<FileEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ctx, setCtx] = useState<CtxMenu>(null);
  const [preview, setPreview] = useState<PreviewState>(null);
  const [renaming, setRenaming] = useState<{ entry: FileEntry; value: string } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const reqId = useRef(0);

  const load = useCallback(async (p: string) => {
    const id = ++reqId.current;
    try {
      const url = `${API_URL}/api/files?path=${encodeURIComponent(p)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (id !== reqId.current) return;
      setCwd(json.cwd ?? p);
      setEntries(Array.isArray(json.entries) ? json.entries : []);
      setError(null);
    } catch (e: any) {
      if (id !== reqId.current) return;
      setError(e?.message ?? "Failed to load");
      setEntries([]);
    }
  }, []);

  useEffect(() => {
    load(path);
    const id = setInterval(() => load(path), 5000);
    return () => clearInterval(id);
  }, [path, load]);

  useEffect(() => {
    const close = () => setCtx(null);
    window.addEventListener("click", close);
    window.addEventListener("scroll", close, true);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("scroll", close, true);
    };
  }, []);

  const sorted = useMemo(() => {
    if (!entries) return null;
    return [...entries].sort((a, b) => {
      const ad = a.type === "dir" ? 0 : 1;
      const bd = b.type === "dir" ? 0 : 1;
      if (ad !== bd) return ad - bd;
      return a.name.localeCompare(b.name);
    });
  }, [entries]);

  const crumbs = useMemo(() => {
    const parts = cwd.split("/").filter(Boolean);
    const out: { label: string; path: string }[] = [{ label: "/", path: "/" }];
    let acc = "";
    for (const p of parts) {
      acc += "/" + p;
      out.push({ label: p, path: acc });
    }
    return out;
  }, [cwd]);

  const onEntryClick = (e: FileEntry) => {
    if (e.type === "dir" || e.type === "link") {
      setPath(joinPath(cwd, e.name));
    } else {
      setPreview({ entry: e, path: joinPath(cwd, e.name) });
    }
  };

  const upload = async (files: File[]) => {
    if (!files.length) return;
    const fd = new FormData();
    fd.append("path", cwd);
    for (const f of files) fd.append("files", f, f.name);
    try {
      const res = await fetch(`${API_URL}/api/files/upload`, { method: "POST", body: fd });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success(`Enviado: ${files.map((f) => f.name).join(", ")}`);
      load(cwd);
    } catch (e: any) {
      toast.error(`Falha no upload: ${e?.message ?? "erro"} (API endpoint not implemented yet)`);
    }
  };

  const downloadEntry = (e: FileEntry) => {
    const url = `${API_URL}/api/files/download?path=${encodeURIComponent(joinPath(cwd, e.name))}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const deleteEntry = async (e: FileEntry) => {
    if (!confirm(`Apagar "${e.name}"?`)) return;
    try {
      const res = await fetch(`${API_URL}/api/files?path=${encodeURIComponent(joinPath(cwd, e.name))}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success(`Apagado: ${e.name}`);
      load(cwd);
    } catch (err: any) {
      toast.error(`Falha ao apagar (API endpoint not implemented yet)`);
    }
  };

  const renameEntry = async (e: FileEntry, newName: string) => {
    if (!newName || newName === e.name) {
      setRenaming(null);
      return;
    }
    try {
      const res = await fetch(`${API_URL}/api/files/rename`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: joinPath(cwd, e.name), to: joinPath(cwd, newName) }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success(`Renomeado para ${newName}`);
      load(cwd);
    } catch {
      toast.error("Falha ao renomear (API endpoint not implemented yet)");
    } finally {
      setRenaming(null);
    }
  };

  const openInDesktop = async (e: FileEntry) => {
    try {
      const res = await fetch(`${API_URL}/api/files/open-in-desktop`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: joinPath(cwd, e.name) }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      toast.success(`Abrindo no desktop: ${e.name}`);
    } catch {
      toast.error("Open in Desktop indisponível (API endpoint not implemented yet)");
    }
  };

  const copyPath = async (e: FileEntry) => {
    const p = joinPath(cwd, e.name);
    try {
      await navigator.clipboard.writeText(p);
      toast.success("Caminho copiado");
    } catch {
      toast.error("Falha ao copiar");
    }
  };

  return (
    <Shell>
      <div className="px-4 py-2 border-b border-border/60 flex items-center gap-2">
        <span className="font-serif text-base">Files</span>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="ml-auto inline-flex items-center gap-1 text-[10px] rounded-full border border-border/60 bg-secondary/40 hover:bg-secondary px-2 py-0.5 text-foreground/80"
          title="Upload"
        >
          <Upload className="h-3 w-3" /> Upload
        </button>
        {onExpandToggle && (
          <button
            type="button"
            onClick={onExpandToggle}
            aria-label={expanded ? "Minimizar" : "Expandir"}
            title={expanded ? "Minimizar" : "Expandir"}
            className="grid place-items-center h-6 w-6 rounded text-muted-foreground hover:text-primary hover:bg-primary/10"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.length) upload(files);
            e.target.value = "";
          }}
        />
      </div>

      {/* breadcrumbs */}
      <div className="px-3 py-1.5 border-b border-border/60 bg-secondary/20 flex items-center gap-1 overflow-x-auto whitespace-nowrap text-[10px] font-mono">
        <button
          type="button"
          onClick={() => setPath(parentPath(cwd))}
          disabled={cwd === "/" || !cwd}
          className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
          title="Voltar"
        >
          <ArrowUp className="h-3 w-3" />
        </button>
        {crumbs.map((c, i) => (
          <span key={i} className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPath(c.path)}
              className="rounded px-1 hover:bg-secondary text-foreground/70 hover:text-primary"
            >
              {c.label}
            </button>
            {i < crumbs.length - 1 && <span className="text-muted-foreground/60">/</span>}
          </span>
        ))}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const files = Array.from(e.dataTransfer.files);
          if (files.length) upload(files);
        }}
        className={`flex-1 p-1.5 font-mono text-[12px] bg-background overflow-y-auto transition-colors ${
          dragOver ? "ring-2 ring-inset ring-primary/60 bg-primary/5" : ""
        }`}
      >
        {error && <div className="px-2 py-1 text-destructive text-[11px]">{error}</div>}
        {!error && entries === null && (
          <div className="space-y-1 px-2 py-1">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-3 w-full rounded bg-secondary animate-pulse" />
            ))}
          </div>
        )}
        {sorted && sorted.length === 0 && !error && (
          <div className="px-2 py-3 text-muted-foreground text-[11px] text-center">
            {dragOver ? "Solte para enviar" : "Pasta vazia · arraste arquivos aqui"}
          </div>
        )}
        <AnimatePresence initial={false}>
          {sorted?.map((e) => {
            const isRenaming = renaming?.entry.name === e.name;
            return (
              <motion.div
                key={e.name}
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12 }}
                onClick={() => !isRenaming && onEntryClick(e)}
                onContextMenu={(ev) => {
                  if (e.type !== "file") return;
                  ev.preventDefault();
                  setCtx({ x: ev.clientX, y: ev.clientY, entry: e });
                }}
                className="group px-2 py-1 rounded-md text-foreground/80 hover:text-primary hover:bg-secondary/60 cursor-pointer flex items-center gap-1.5"
              >
                {e.type === "dir" ? (
                  <Folder className="h-3.5 w-3.5 text-primary" />
                ) : e.type === "link" ? (
                  <Link2 className="h-3.5 w-3.5 text-primary" />
                ) : (
                  <FileTypeIcon name={e.name} />
                )}
                {isRenaming ? (
                  <input
                    autoFocus
                    value={renaming!.value}
                    onClick={(ev) => ev.stopPropagation()}
                    onChange={(ev) => setRenaming({ entry: e, value: ev.target.value })}
                    onKeyDown={(ev) => {
                      if (ev.key === "Enter") renameEntry(e, renaming!.value.trim());
                      if (ev.key === "Escape") setRenaming(null);
                    }}
                    onBlur={() => renameEntry(e, renaming!.value.trim())}
                    className="flex-1 bg-card text-foreground border border-primary/60 rounded px-1 py-0 text-[12px] outline-none"
                  />
                ) : (
                  <span className="truncate">{e.name}</span>
                )}
                {!isRenaming && e.size !== undefined && e.type === "file" && (
                  <span className="ml-auto text-[10px] text-muted-foreground">{formatSize(e.size)}</span>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {ctx && (
        <FileContextMenu
          x={ctx.x}
          y={ctx.y}
          entry={ctx.entry}
          onClose={() => setCtx(null)}
          onDownload={() => downloadEntry(ctx.entry)}
          onDelete={() => deleteEntry(ctx.entry)}
          onRename={() => setRenaming({ entry: ctx.entry, value: ctx.entry.name })}
          onOpenInDesktop={() => openInDesktop(ctx.entry)}
          onCopyPath={() => copyPath(ctx.entry)}
        />
      )}

      <AnimatePresence>
        {preview && (
          <FilePreviewModal
            entry={preview.entry}
            path={preview.path}
            onClose={() => setPreview(null)}
            onDownload={() => downloadEntry(preview.entry)}
            onOpenInDesktop={() => openInDesktop(preview.entry)}
          />
        )}
      </AnimatePresence>
    </Shell>
  );
}

function FileContextMenu({
  x,
  y,
  entry,
  onClose,
  onDownload,
  onDelete,
  onRename,
  onOpenInDesktop,
  onCopyPath,
}: {
  x: number;
  y: number;
  entry: FileEntry;
  onClose: () => void;
  onDownload: () => void;
  onDelete: () => void;
  onRename: () => void;
  onOpenInDesktop: () => void;
  onCopyPath: () => void;
}) {
  const items = [
    { label: "Download", icon: Download, action: onDownload },
    { label: "Open in Desktop", icon: ExternalLink, action: onOpenInDesktop },
    { label: "Copy path", icon: Copy, action: onCopyPath },
    { label: "Rename", icon: Pencil, action: onRename },
    { label: "Delete", icon: Trash2, action: onDelete, danger: true },
  ];
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.1 }}
      style={{ left: x, top: y }}
      className="fixed z-50 min-w-[160px] rounded-lg border border-border/70 bg-card shadow-lift py-1 text-[12px]"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="px-2 py-1 text-[10px] text-muted-foreground font-mono truncate border-b border-border/60 mb-1">
        {entry.name}
      </div>
      {items.map((it) => (
        <button
          key={it.label}
          type="button"
          onClick={() => {
            it.action();
            onClose();
          }}
          className={`w-full text-left px-2.5 py-1.5 inline-flex items-center gap-2 hover:bg-secondary ${
            it.danger ? "text-red-700 hover:bg-red-50" : "text-foreground/80"
          }`}
        >
          <it.icon className="h-3.5 w-3.5" />
          {it.label}
        </button>
      ))}
    </motion.div>
  );
}

function FilePreviewModal({
  entry,
  path,
  onClose,
  onDownload,
  onOpenInDesktop,
}: {
  entry: FileEntry;
  path: string;
  onClose: () => void;
  onDownload: () => void;
  onOpenInDesktop: () => void;
}) {
  const ext = getExt(entry.name);
  const isImage = ["png", "jpg", "jpeg", "webp", "gif", "svg", "bmp"].includes(ext);
  const isPdf = ext === "pdf";
  const isText = ["txt", "md", "csv", "tsv", "json", "html", "js", "ts", "tsx", "jsx", "py", "css", "yaml", "yml", "toml", "xml", "log", "sh", "rb", "go", "rs", "java", "c", "cpp"].includes(ext);

  const [content, setContent] = useState<string | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const downloadUrl = `${API_URL}/api/files/download?path=${encodeURIComponent(path)}`;

  useEffect(() => {
    if (!isText) return;
    let alive = true;
    fetch(`${API_URL}/api/files/content?path=${encodeURIComponent(path)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.text();
      })
      .then((t) => alive && setContent(t))
      .catch((e) => alive && setLoadErr(e?.message ?? "Falha ao carregar"));
    return () => {
      alive = false;
    };
  }, [isText, path]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <motion.div
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl overflow-hidden bg-card shadow-lift border border-border/70"
      >
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-border/60 bg-secondary/30">
          <FileTypeIcon name={entry.name} />
          <span className="font-mono text-[12px] truncate">{entry.name}</span>
          <span className="text-[10px] text-muted-foreground font-mono truncate hidden sm:inline">
            {path}
          </span>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="ml-auto rounded-md p-1 text-muted-foreground hover:text-foreground hover:bg-secondary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-auto bg-background">
          {isImage && (
            <div className="flex items-center justify-center p-4">
              <img
                src={downloadUrl}
                alt={entry.name}
                className="max-w-full max-h-[60vh] rounded border border-border/60"
              />
            </div>
          )}
          {isPdf && (
            <iframe
              src={downloadUrl}
              title={entry.name}
              className="w-full h-[70vh] border-0 bg-white"
            />
          )}
          {isText && (
            <pre className="m-0 p-4 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words text-foreground/90">
              {loadErr ? (
                <span className="text-red-700">{loadErr} — API endpoint not implemented yet</span>
              ) : content === null ? (
                <span className="text-muted-foreground">Carregando…</span>
              ) : (
                content
              )}
            </pre>
          )}
          {!isImage && !isPdf && !isText && (
            <div className="p-8 text-center text-[12px] text-muted-foreground">
              <ImageIcon className="h-10 w-10 mx-auto mb-2 opacity-30" />
              Pré-visualização indisponível para este tipo de arquivo
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-border/60 bg-card flex items-center gap-2 justify-end">
          <button
            type="button"
            onClick={onOpenInDesktop}
            className="text-[11px] rounded-full border border-border/60 px-3 py-1 hover:bg-secondary inline-flex items-center gap-1.5"
          >
            <ExternalLink className="h-3 w-3" /> Open in Desktop
          </button>
          <a
            href={downloadUrl}
            download={entry.name}
            className="text-[11px] rounded-full bg-primary text-primary-foreground hover:bg-primary/90 px-3 py-1 inline-flex items-center gap-1.5"
          >
            <Download className="h-3 w-3" /> Download
          </a>
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] rounded-full border border-border/60 px-3 py-1 hover:bg-secondary"
          >
            Close
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function formatSize(n: number) {
  if (n < 1024) return `${n}B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)}K`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)}M`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1)}G`;
}

/* ============================ Terminal ============================= */

function TerminalCard() {
  const [lines, setLines] = useState<string[]>([]);
  const [connected, setConnected] = useState(false);
  const scroller = useRef<HTMLPreElement>(null);

  useEffect(() => {
    let es: EventSource | null = null;
    let retry: number | null = null;
    let cancelled = false;
    let backoff = 2000;

    const connect = () => {
      if (cancelled) return;
      es = new EventSource(`${API_URL}/api/terminal`);
      es.onopen = () => {
        setConnected(true);
        backoff = 2000;
      };
      es.addEventListener("open", (ev: MessageEvent) => {
        try {
          const data = JSON.parse(ev.data);
          if (data?.path) {
            // log subtly
            // eslint-disable-next-line no-console
            console.debug("[terminal] watching", data.path);
          }
        } catch {
          /* ignore */
        }
      });
      es.addEventListener("line", (ev: MessageEvent) => {
        try {
          const { line } = JSON.parse(ev.data);
          if (typeof line === "string") {
            setLines((prev) => {
              const next = [...prev, line];
              return next.length > 1000 ? next.slice(next.length - 1000) : next;
            });
          }
        } catch {
          /* ignore */
        }
      });
      es.onerror = () => {
        setConnected(false);
        es?.close();
        if (!cancelled) {
          retry = window.setTimeout(connect, backoff);
          backoff = Math.min(backoff * 2, 15000);
        }
      };
    };

    connect();
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
      es?.close();
    };
  }, []);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [lines]);

  return (
    <Shell>
      <div className="px-4 py-2 border-b border-border/60 flex items-center">
        <span className="font-serif text-base">Terminal</span>
        <span
          className={`ml-auto text-[10px] inline-flex items-center gap-1 ${
            connected ? "text-primary" : "text-muted-foreground"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              connected ? "bg-primary animate-pulse" : "bg-muted-foreground/60"
            }`}
          />
          {connected ? "live" : "reconnecting…"}
        </span>
      </div>
      <pre
        ref={scroller}
        className="flex-1 m-0 p-3 font-mono text-[11px] leading-relaxed overflow-y-auto bg-[#1a1a1a] text-emerald-300 whitespace-pre-wrap break-words"
        style={{ maxHeight: 200 }}
      >
        {lines.length === 0 ? (
          <span className="text-white/40">$ waiting for output…</span>
        ) : (
          lines.join("\n")
        )}
      </pre>
    </Shell>
  );
}
