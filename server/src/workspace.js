// Workspace persistence — tasks, notes, timezones, events.
// In-memory cache; debounced disk writes (500ms); ETags; rolling 6h backups.

import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const WORKSPACE_DIR = process.env.WORKSPACE_DIR || "/root/agent_home/workspace";
const BACKUP_DIR = path.join(WORKSPACE_DIR, ".backups");
const FILES = {
  tasks: "tasks.json",
  notes: "notes.json",
  timezones: "timezones.json",
  events: "events.json",
};
const DEFAULTS = {
  tasks: [],
  notes: { content: "", updatedAt: null },
  timezones: { cities: [
    { name: "São Paulo", tz: "America/Sao_Paulo" },
    { name: "Tokyo",     tz: "Asia/Tokyo" },
    { name: "New York",  tz: "America/New_York" },
  ]},
  events: [],
};
const LIMITS = {
  TASK_TEXT: 500,
  NOTES_BYTES: 50_000,
  EVENTS_PER_MONTH: 200,
  TZ_MAX_CITIES: 4,
  EVENT_TITLE: 200,
  EVENT_DESC: 2000,
};

const cache = {};
const etags = {};
const writeTimers = {};
let backupInterval = null;

const updateEtag = (name) => {
  const json = JSON.stringify(cache[name]);
  etags[name] = `"${crypto.createHash("sha1").update(json).digest("hex").slice(0, 16)}"`;
};

async function loadOne(name) {
  const p = path.join(WORKSPACE_DIR, FILES[name]);
  try {
    cache[name] = JSON.parse(await fs.readFile(p, "utf8"));
  } catch {
    cache[name] = JSON.parse(JSON.stringify(DEFAULTS[name]));
    scheduleWrite(name);
  }
  updateEtag(name);
}

async function flushNow(name) {
  const p = path.join(WORKSPACE_DIR, FILES[name]);
  const tmp = p + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(cache[name], null, 2), "utf8");
  await fs.rename(tmp, p); // atomic
  updateEtag(name);
}

function scheduleWrite(name) {
  if (writeTimers[name]) clearTimeout(writeTimers[name]);
  writeTimers[name] = setTimeout(async () => {
    try { await flushNow(name); }
    catch (e) { console.error("[workspace] flush", name, e.message); }
    finally { delete writeTimers[name]; }
  }, 500);
  updateEtag(name); // ETag updates immediately even if disk write is debounced
}

async function backup() {
  const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const dir = path.join(BACKUP_DIR, ts);
  await fs.mkdir(dir, { recursive: true });
  for (const name of Object.keys(FILES)) {
    const src = path.join(WORKSPACE_DIR, FILES[name]);
    try { await fs.copyFile(src, path.join(dir, FILES[name])); } catch {}
  }
  const all = (await fs.readdir(BACKUP_DIR).catch(() => []))
    .filter((d) => /^\d{4}-\d{2}-\d{2}T/.test(d)).sort();
  while (all.length > 7) {
    const old = all.shift();
    await fs.rm(path.join(BACKUP_DIR, old), { recursive: true, force: true }).catch(() => {});
  }
  return { backed_up_to: dir, kept: Math.min(all.length, 7) };
}

export async function init() {
  await fs.mkdir(WORKSPACE_DIR, { recursive: true });
  await fs.mkdir(BACKUP_DIR, { recursive: true });
  for (const name of Object.keys(FILES)) await loadOne(name);
  // Recurring 6h backup
  if (backupInterval) clearInterval(backupInterval);
  backupInterval = setInterval(() => backup().catch(() => {}), 6 * 60 * 60 * 1000);
  console.log(`[workspace] loaded — tasks=${cache.tasks.length} events=${cache.events.length} notes=${cache.notes.content.length}b cities=${cache.timezones.cities.length}`);
}

export async function flushAll() {
  for (const name of Object.keys(FILES)) {
    if (writeTimers[name]) {
      clearTimeout(writeTimers[name]);
      delete writeTimers[name];
      try { await flushNow(name); } catch {}
    }
  }
}

const truncStr = (s, n) => String(s == null ? "" : s).slice(0, n);
const isISODate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

export const workspace = {
  getEtag(name) { return etags[name]; },

  // ── tasks ──────────────────────────────────────────────────────────────
  getTasks() { return cache.tasks; },

  addTask(input = {}) {
    if (!input.text || typeof input.text !== "string") throw new Error("text is required");
    const t = {
      id: crypto.randomUUID(),
      text: truncStr(input.text, LIMITS.TASK_TEXT),
      done: false,
      date: isISODate(input.date) ? input.date : null,
      createdAt: new Date().toISOString(),
      order: cache.tasks.length,
    };
    cache.tasks.push(t);
    scheduleWrite("tasks");
    return t;
  },

  updateTask(id, patch = {}) {
    const t = cache.tasks.find((x) => x.id === id);
    if (!t) return null;
    if (patch.text !== undefined) t.text = truncStr(patch.text, LIMITS.TASK_TEXT);
    if (patch.done !== undefined) t.done = !!patch.done;
    if (patch.date !== undefined) t.date = isISODate(patch.date) ? patch.date : (patch.date === null ? null : t.date);
    if (patch.order !== undefined) t.order = Number(patch.order);
    scheduleWrite("tasks");
    return t;
  },

  deleteTask(id) {
    const i = cache.tasks.findIndex((x) => x.id === id);
    if (i < 0) return false;
    cache.tasks.splice(i, 1);
    scheduleWrite("tasks");
    return true;
  },

  reorderTasks(ids) {
    if (!Array.isArray(ids)) throw new Error("expected array of ids");
    const map = new Map(cache.tasks.map((t) => [t.id, t]));
    const reordered = [];
    ids.forEach((id, i) => {
      const t = map.get(id);
      if (t) { t.order = i; reordered.push(t); map.delete(id); }
    });
    for (const t of map.values()) { t.order = reordered.length; reordered.push(t); }
    cache.tasks = reordered;
    scheduleWrite("tasks");
    return cache.tasks;
  },

  // ── notes ──────────────────────────────────────────────────────────────
  getNotes() { return cache.notes; },

  setNotes(content) {
    if (typeof content !== "string") throw new Error("content must be string");
    if (Buffer.byteLength(content, "utf8") > LIMITS.NOTES_BYTES) {
      throw new Error(`notes too large (>${LIMITS.NOTES_BYTES} bytes)`);
    }
    cache.notes = { content, updatedAt: new Date().toISOString() };
    scheduleWrite("notes");
    return cache.notes;
  },

  appendNote(text) {
    if (typeof text !== "string" || !text.trim()) throw new Error("text required");
    const cur = cache.notes.content || "";
    const sep = cur && !cur.endsWith("\n") ? "\n\n" : (cur ? "" : "");
    return this.setNotes(cur + sep + text);
  },

  // ── timezones ──────────────────────────────────────────────────────────
  getTimezones() { return cache.timezones; },

  setTimezones(cities) {
    if (!Array.isArray(cities)) throw new Error("cities must be array");
    const valid = cities
      .filter((c) => c && typeof c.name === "string" && typeof c.tz === "string")
      .map((c) => ({ name: truncStr(c.name, 60), tz: truncStr(c.tz, 60) }))
      .slice(0, LIMITS.TZ_MAX_CITIES);
    cache.timezones = { cities: valid };
    scheduleWrite("timezones");
    return cache.timezones;
  },

  // ── events ─────────────────────────────────────────────────────────────
  getEvents(month) {
    if (!month) return cache.events;
    return cache.events.filter((e) => (e.date || "").startsWith(month));
  },

  addEvent(input = {}) {
    if (!isISODate(input.date)) throw new Error("date required (YYYY-MM-DD)");
    if (!input.title || typeof input.title !== "string") throw new Error("title required");
    const month = input.date.slice(0, 7);
    const monthCount = cache.events.filter((e) => (e.date || "").startsWith(month)).length;
    if (monthCount >= LIMITS.EVENTS_PER_MONTH) {
      throw new Error(`max ${LIMITS.EVENTS_PER_MONTH} events per month (${month}: ${monthCount})`);
    }
    const ev = {
      id: crypto.randomUUID(),
      date: input.date,
      title: truncStr(input.title, LIMITS.EVENT_TITLE),
      description: input.description ? truncStr(input.description, LIMITS.EVENT_DESC) : "",
      createdAt: new Date().toISOString(),
    };
    cache.events.push(ev);
    scheduleWrite("events");
    return ev;
  },

  updateEvent(id, patch = {}) {
    const e = cache.events.find((x) => x.id === id);
    if (!e) return null;
    if (patch.date !== undefined && isISODate(patch.date)) e.date = patch.date;
    if (patch.title !== undefined) e.title = truncStr(patch.title, LIMITS.EVENT_TITLE);
    if (patch.description !== undefined) e.description = truncStr(patch.description, LIMITS.EVENT_DESC);
    scheduleWrite("events");
    return e;
  },

  deleteEvent(id) {
    const i = cache.events.findIndex((x) => x.id === id);
    if (i < 0) return false;
    cache.events.splice(i, 1);
    scheduleWrite("events");
    return true;
  },

  // ── meta ───────────────────────────────────────────────────────────────
  async backupNow() { return backup(); },
  stats() {
    return {
      tasks: cache.tasks.length,
      events: cache.events.length,
      notes_bytes: Buffer.byteLength(cache.notes.content || "", "utf8"),
      cities: cache.timezones.cities.length,
    };
  },
};

export const WORKSPACE_TOOLS = [
  {
    name: "workspace_add_task",
    description: "Add a task to the user's workspace. Use AUTOMATICALLY (without asking) when the user mentions reminders, todos, things to do later, or says 'lembra/lembrete pra...'. Confirm briefly after.",
    input_schema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Task text (max 500 chars)" },
        date: { type: "string", description: "Optional date YYYY-MM-DD" },
      },
      required: ["text"],
    },
  },
  {
    name: "workspace_add_note",
    description: "Append text to the user's notes (markdown). Use AUTOMATICALLY when user says 'anota', 'salva isso', or shares info worth keeping.",
    input_schema: {
      type: "object",
      properties: { content: { type: "string", description: "Text/markdown to append" } },
      required: ["content"],
    },
  },
  {
    name: "workspace_add_event",
    description: "Create a calendar event. Use when user schedules meetings/appointments with a specific date.",
    input_schema: {
      type: "object",
      properties: {
        date:        { type: "string", description: "YYYY-MM-DD" },
        title:       { type: "string", description: "Event title (max 200 chars)" },
        description: { type: "string", description: "Optional details (max 2000)" },
      },
      required: ["date", "title"],
    },
  },
  {
    name: "workspace_list_tasks",
    description: "List user's tasks. Use when user asks 'what do I have to do', 'minhas tarefas', etc.",
    input_schema: {
      type: "object",
      properties: { filter: { type: "string", enum: ["all", "open", "done", "today"], default: "all" } },
    },
  },
  {
    name: "workspace_list_events",
    description: "List events in a month (defaults to current month).",
    input_schema: {
      type: "object",
      properties: { month: { type: "string", description: "YYYY-MM (defaults to current)" } },
    },
  },
];

export function runWorkspaceTool(name, input = {}) {
  switch (name) {
    case "workspace_add_task":   return workspace.addTask(input);
    case "workspace_add_note":   return workspace.appendNote(input.content);
    case "workspace_add_event":  return workspace.addEvent(input);
    case "workspace_list_tasks": {
      const all = workspace.getTasks();
      const today = new Date().toISOString().slice(0, 10);
      const f = input.filter || "all";
      if (f === "open")  return all.filter((t) => !t.done);
      if (f === "done")  return all.filter((t) => t.done);
      if (f === "today") return all.filter((t) => t.date === today);
      return all;
    }
    case "workspace_list_events": {
      const month = input.month || new Date().toISOString().slice(0, 7);
      return workspace.getEvents(month);
    }
  }
  throw new Error(`unknown workspace tool: ${name}`);
}
