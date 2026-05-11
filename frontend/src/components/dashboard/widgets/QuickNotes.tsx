import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { StickyNote, Check } from "lucide-react";
import { useLocalStorageState } from "./storage";
import { WidgetShell } from "./WidgetShell";

// Lightweight markdown renderer (bold, italic, lists)
function renderInline(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/_([^_]+)_/g, "<em>$1</em>");
}

function renderMarkdown(src: string) {
  const lines = src.split("\n");
  const out: string[] = [];
  let inList = false;
  for (const line of lines) {
    const m = /^\s*[-*]\s+(.*)$/.exec(line);
    if (m) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${renderInline(m[1])}</li>`);
    } else {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
      if (line.trim() === "") out.push("<br/>");
      else out.push(`<p>${renderInline(line)}</p>`);
    }
  }
  if (inList) out.push("</ul>");
  return out.join("");
}

export function QuickNotes({ expanded, onExpandToggle }: { expanded?: boolean; onExpandToggle?: () => void }) {
  const [text, setText] = useLocalStorageState<string>("cb-quick-notes-v1", "");
  const [draft, setDraft] = useState(text);
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState(false);
  const debounceRef = useRef<number | null>(null);
  const savedTimer = useRef<number | null>(null);

  useEffect(() => {
    setDraft(text);
  }, [text]);

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      if (draft !== text) {
        setText(draft);
        setSaved(true);
        if (savedTimer.current) window.clearTimeout(savedTimer.current);
        savedTimer.current = window.setTimeout(() => setSaved(false), 1200);
      }
    }, 500);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  return (
    <WidgetShell
      title="Notas"
      icon={<StickyNote />}
      expanded={expanded}
      onExpandToggle={onExpandToggle}
      headerExtra={
        <>
          <button
            onClick={() => setPreview((v) => !v)}
            className="text-[10px] px-1.5 py-0.5 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary"
            title={preview ? "Editar" : "Visualizar markdown"}
          >
            {preview ? "Editar" : "Preview"}
          </button>
          <AnimatePresence>
            {saved && (
              <motion.span
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="inline-flex items-center gap-1 text-[10px] text-primary mr-1"
              >
                <Check className="h-3 w-3" /> salvo
              </motion.span>
            )}
          </AnimatePresence>
        </>
      }
    >
      <div className="h-full p-2 bg-[oklch(var(--card))]">
        <div className="h-full rounded-lg border-l-4 border-primary/60 bg-[oklch(0.98_0.02_85_/_0.5)] dark:bg-[oklch(0.22_0.01_60_/_0.5)] shadow-inner overflow-hidden">
          {preview ? (
            <div
              className="prose prose-sm max-w-none p-3 text-[12px] leading-relaxed text-foreground/90 overflow-y-auto h-full [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:pl-4 [&_p]:my-0.5"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(draft || "_Nada anotado ainda._") }}
            />
          ) : (
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Anote algo… (suporta **negrito**, *itálico*, - lista)"
              className="w-full h-full resize-none bg-transparent text-[12px] leading-relaxed text-foreground p-3 outline-none font-sans placeholder:text-muted-foreground/60"
              spellCheck={false}
            />
          )}
        </div>
      </div>
    </WidgetShell>
  );
}
