// Persistent stealth Playwright browser for the agent.
// One headed Chromium runs in DISPLAY=:1 (visible in Guacamole iframe), with
// stealth fingerprint evasion + residential proxy. Tools work via DOM selectors
// (Playwright locator syntax), not pixel coords — more robust and ~10x cheaper
// than screenshot-based agents.

import { chromium } from "playwright-extra";
import stealth from "puppeteer-extra-plugin-stealth";
import { promises as fs } from "node:fs";
import path from "node:path";

chromium.use(stealth());

const {
  PROXY_HOST,
  PROXY_PORT,
  PROXY_USER,
  PROXY_PASS,
  AGENT_DISPLAY = ":1",
  AGENT_HOME = "/root/agent_home",
  BROWSER_LOCALE = "pt-BR",
  BROWSER_TIMEZONE = "America/Sao_Paulo",
  BROWSER_VIEWPORT = "1280x800",
  BROWSER_USE_PROXY = "always",
} = process.env;

const proxyMode = String(BROWSER_USE_PROXY).toLowerCase(); // "never" | "always"
const proxyCredsPresent = !!(PROXY_HOST && PROXY_PORT);
const proxy = proxyMode === "always" && proxyCredsPresent
  ? {
      server: `http://${PROXY_HOST}:${PROXY_PORT}`,
      username: PROXY_USER || undefined,
      password: PROXY_PASS || undefined,
    }
  : undefined;

const [vpW, vpH] = BROWSER_VIEWPORT.split("x").map(Number);

let _ctx = null;
let _page = null;
let _starting = null;

// Wipe any chromium SingletonLock left from a crashed prior process — otherwise
// new launch fails with "user data dir already in use".
async function clearProfileLocks(userDataDir) {
  for (const lock of ["SingletonLock", "SingletonCookie", "SingletonSocket"]) {
    await fs.unlink(path.join(userDataDir, lock)).catch(() => {});
  }
}

async function ensureBrowser() {
  if (_page && !_page.isClosed()) return _page;
  if (_starting) return _starting;
  _starting = (async () => {
    const userDataDir = path.join(AGENT_HOME, ".chromium-profile");
    await fs.mkdir(userDataDir, { recursive: true });
    await clearProfileLocks(userDataDir);
    _ctx = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      viewport: { width: vpW, height: vpH },
      locale: BROWSER_LOCALE,
      timezoneId: BROWSER_TIMEZONE,
      proxy,
      args: [
        "--no-sandbox",
        "--disable-blink-features=AutomationControlled",
        "--disable-features=IsolateOrigins,site-per-process,Translate,TranslateUI,InterestFeedContentSuggestions",
        "--disable-dev-shm-usage",                  // /dev/shm pequeno em VPS — usar /tmp
        "--disable-backgrounding-occluded-windows", // sem throttle quando janela ocluda
        "--disable-renderer-backgrounding",
        "--disable-background-timer-throttling",
        "--disable-ipc-flooding-protection",
        "--disable-component-update",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-popup-blocking",
        "--password-store=basic",
        "--use-mock-keychain",
        `--window-size=${vpW},${vpH}`,
        `--window-position=0,0`,
      ],
      env: { ...process.env, DISPLAY: AGENT_DISPLAY },
      ignoreDefaultArgs: ["--enable-automation"],
    });
    _page = _ctx.pages()[0] || await _ctx.newPage();
    _page.setDefaultTimeout(15000);
    _page.on("close", () => { _page = null; });
    // Bring page to front so user sees it immediately
    try { await _page.bringToFront(); } catch {}
    return _page;
  })();
  try { return await _starting; } finally { _starting = null; }
}

export async function closeBrowser() {
  if (_ctx) {
    try { await _ctx.close(); } catch {}
    _ctx = null; _page = null;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (lo, hi) => sleep(lo + Math.random() * (hi - lo));

// Slightly humanized typing — Playwright's keyboard.type accepts a fixed
// delay; we add per-keystroke randomness on top.
async function humanType(page, text) {
  for (const ch of text) {
    await page.keyboard.type(ch);
    await jitter(40, 130);
  }
}

export const BROWSER_TOOLS = [
  {
    name: "browser_open",
    description: "Navigate the agent's persistent browser to a URL. Cookies, localStorage and session state survive across calls. Returns final url, title, and HTTP status.",
    input_schema: {
      type: "object",
      properties: {
        url: { type: "string", description: "URL to load" },
        wait_until: { type: "string", enum: ["load", "domcontentloaded", "networkidle", "commit"], default: "domcontentloaded" },
      },
      required: ["url"],
    },
  },
  {
    name: "browser_click",
    description: "Click an element. `target` accepts Playwright locator syntax — prefer the most stable: `text=\"Login\"` (visible text), `role=button[name=\"Submit\"]` (ARIA), `[data-testid=foo]`, or CSS like `button.primary`. Auto-waits up to 10s; hover→click is automatic.\n\nIF the click triggers a file download, this tool AUTOMATICALLY saves the file to ~/agent_home and waits up to 3 minutes for it to finish, then returns {download: {saved_to, filename, size_bytes}}. If the download is bigger and times out, you'll get {download: {in_progress: true, saving_to}} — then poll with `bash: ls -la <path>` until the size stabilizes.",
    input_schema: {
      type: "object",
      properties: { target: { type: "string" } },
      required: ["target"],
    },
  },
  {
    name: "browser_type",
    description: "Focus an input and type text with human-like keystroke delay (40-130ms jitter). Clears existing value first. Use `browser_press` after if you need Enter.",
    input_schema: {
      type: "object",
      properties: {
        target: { type: "string", description: "Locator of the input" },
        text: { type: "string" },
      },
      required: ["target", "text"],
    },
  },
  {
    name: "browser_press",
    description: "Press a single keyboard key globally (Enter, Tab, Escape, ArrowDown, etc.).",
    input_schema: {
      type: "object",
      properties: { key: { type: "string" } },
      required: ["key"],
    },
  },
  {
    name: "browser_read",
    description: "Read text content. Without `target`, returns visible body text + url + title (truncated to 8KB). With `target`, returns text of that element. Use this INSTEAD of screenshots — way cheaper and lets you reference specific text or selectors next.",
    input_schema: {
      type: "object",
      properties: { target: { type: "string", description: "Optional locator" } },
    },
  },
  {
    name: "browser_wait",
    description: "Wait for an element to be visible. Use after navigating or clicking when the next step depends on something appearing.",
    input_schema: {
      type: "object",
      properties: {
        target: { type: "string" },
        timeout_ms: { type: "integer", default: 10000 },
      },
      required: ["target"],
    },
  },
  {
    name: "browser_eval",
    description: "Run JavaScript in the page context. Escape hatch for things selectors can't do (extracting structured data, scrolling, calling page APIs).\n\nThe script is wrapped in `async () => { <YOUR CODE> }` — so const/let/await ALL work. Use `return X` to send a value back. console.log does NOT come back; only the return value.\n\nExamples:\n  return document.title\n  const links = [...document.querySelectorAll('a')].map(a => a.href); return links\n  return await fetch('/api/foo').then(r => r.json())",
    input_schema: {
      type: "object",
      properties: { script: { type: "string", description: "JS body — use `return` to capture a value" } },
      required: ["script"],
    },
  },
  {
    name: "browser_screenshot",
    description: "Capture a PNG screenshot of the CURRENT WEBPAGE in the agent's browser. Use ONLY when text reads aren't enough (visual captcha, charts, layout). Costs ~1500 tokens — prefer browser_read. NEVER call this when the user asks about THE DESKTOP / open windows / what's on screen — use desktop_screenshot instead. NEVER auto-open a browser just to take this screenshot.",
    input_schema: {
      type: "object",
      properties: { full_page: { type: "boolean", default: false } },
    },
  },
  {
    name: "desktop_screenshot",
    description: "Capture the ENTIRE user desktop (Xvfb root window): wallpaper, every open window, taskbar — what the user sees in the Lovable iframe. THIS is the right tool when the user says: 'olha a tela', 'o que tá aberto', 'que janela é essa', 'show me what's on screen', 'mostra o desktop'. Cheap (one image). DOES NOT open or interact with the browser.",
    input_schema: { type: "object", properties: {} },
  },
];

const truncate = (s, n = 8000) =>
  typeof s === "string" && s.length > n ? s.slice(0, n) + `…[+${s.length - n}b]` : s;

// Compact post-action snapshot: url + title + visible interactive elements + body excerpt.
// Costs ~600-1200 tokens but eliminates a class of bugs where the agent acts blindly
// after a click/type. Replaces having to call browser_read after every action.
async function pageSnapshot(page) {
  try {
    // Settle: max 1.5s waiting for DOM, then continue regardless
    await Promise.race([
      page.waitForLoadState("domcontentloaded", { timeout: 1500 }).catch(() => {}),
      sleep(500),
    ]);

    const evalWithTimeout = (fn, fallback) =>
      Promise.race([
        page.evaluate(fn),
        new Promise((_, rej) => setTimeout(() => rej(new Error("snapshot_timeout")), 2500)),
      ]).catch(() => fallback);

    const [title, interactive, text] = await Promise.all([
      page.title().catch(() => ""),
      evalWithTimeout(() => {
        const out = [];
        const sel = 'a[href], button, input:not([type=hidden]), textarea, select, [role=button], [role=link], [role=tab], [role=menuitem], [role=checkbox], [role=combobox]';
        const els = document.querySelectorAll(sel);
        for (const el of els) {
          if (out.length >= 40) break;
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;            // hidden
          if (el.disabled) continue;
          const cs = window.getComputedStyle(el);
          if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) continue;

          const tag = el.tagName.toLowerCase();
          const role = el.getAttribute("role") || (tag === "a" ? "link" : tag === "button" ? "button" : tag);
          let label = (el.getAttribute("aria-label") || el.getAttribute("title") || "").trim();
          if (!label) {
            if (tag === "input" || tag === "textarea") {
              label = (el.placeholder || el.value || el.name || el.type || "").trim();
            } else {
              label = (el.innerText || el.textContent || "").trim();
            }
          }
          label = label.replace(/\s+/g, " ").slice(0, 80);
          if (!label) continue;

          const item = { role, text: label };
          if (tag === "a" && el.href) item.href = String(el.href).slice(0, 120);
          if ((tag === "input" || tag === "textarea") && el.name) item.name = el.name;
          if (tag === "input" && el.type) item.type = el.type;
          out.push(item);
        }
        return out;
      }, []),
      evalWithTimeout(() => document.body?.innerText || "", ""),
    ]);

    return {
      url: page.url(),
      title,
      interactive,
      text: text.length > 1500 ? text.slice(0, 1500) + `…[+${text.length - 1500}b]` : text,
    };
  } catch {
    return { url: page.url(), title: "", interactive: [], text: "" };
  }
}

async function dispatch(name, input) {
  // desktop_screenshot is special — it captures the X root window directly,
  // without touching Playwright (so it never auto-launches a browser).
  if (name === "desktop_screenshot") {
    const { execFileSync } = await import("node:child_process");
    const tmpPath = `/tmp/desktop-cap-${Date.now()}.png`;
    try {
      execFileSync("import", ["-window", "root", tmpPath], {
        env: { ...process.env, DISPLAY: AGENT_DISPLAY },
        timeout: 10000,
      });
      const buf = await fs.readFile(tmpPath);
      // Quick window list so the agent has structured context too
      let windows = [];
      try {
        const list = execFileSync("xdotool", ["search", "--name", "."], {
          env: { ...process.env, DISPLAY: AGENT_DISPLAY }, timeout: 3000,
        }).toString().trim().split("\n").filter(Boolean);
        for (const wid of list.slice(0, 12)) {
          try {
            const name = execFileSync("xdotool", ["getwindowname", wid], {
              env: { ...process.env, DISPLAY: AGENT_DISPLAY }, timeout: 2000,
            }).toString().trim();
            if (name) windows.push(name);
          } catch {}
        }
      } catch {}
      return {
        captured: "desktop_root_window",
        display: AGENT_DISPLAY,
        windows_visible: windows,
        _image_b64: buf.toString("base64"),
        _image_mime: "image/png",
      };
    } finally {
      await fs.unlink(tmpPath).catch(() => {});
    }
  }

  const page = await ensureBrowser();
  await jitter(200, 600); // pre-action human pause

  switch (name) {
    case "browser_open": {
      const r = await page.goto(input.url, { waitUntil: input.wait_until || "domcontentloaded", timeout: 30000 });
      return { status: r?.status() ?? null, ...await pageSnapshot(page) };
    }
    case "browser_click": {
      // Race: detect a download starting within ~1.5s of the click. If one starts,
      // capture it to agent_home and (try to) await completion.
      const dlPromise = page.waitForEvent("download", { timeout: 1500 }).catch(() => null);
      try {
        await page.locator(input.target).first().click({ timeout: 10000 });
      } catch (e) {
        // Surface useful context: list of currently visible interactive elements
        // so Claude can correct the locator on the next try without screenshotting.
        const snap = await pageSnapshot(page);
        const err = new Error(`click failed for ${JSON.stringify(input.target)}: ${e.message?.split("\n")[0]}`);
        err.snapshot = snap;
        throw err;
      }
      const download = await dlPromise;

      if (!download) return { clicked: input.target, ...await pageSnapshot(page) };

      const filename = download.suggestedFilename();
      const dest = path.join(AGENT_HOME, filename);

      try {
        await Promise.race([
          download.saveAs(dest),
          new Promise((_, rej) => setTimeout(() => rej(new Error("download_block_timeout")), 180000)),
        ]);
        let size = 0;
        try { size = (await fs.stat(dest)).size; } catch {}
        return {
          clicked: input.target,
          download: { saved_to: dest, filename, size_bytes: size },
          ...await pageSnapshot(page),
        };
      } catch {
        return {
          clicked: input.target,
          download: {
            in_progress: true,
            saving_to: dest,
            filename,
            note: "download exceeded 3-min block; saveAs still running. Poll size with `ls -la <path>` until stable.",
          },
          ...await pageSnapshot(page),
        };
      }
    }
    case "browser_type": {
      const loc = page.locator(input.target).first();
      await loc.click({ timeout: 10000 });
      try { await loc.fill(""); } catch { /* not a fillable */ }
      await humanType(page, input.text);
      return { typed_chars: input.text.length, target: input.target, ...await pageSnapshot(page) };
    }
    case "browser_press": {
      await page.keyboard.press(input.key);
      return { pressed: input.key, ...await pageSnapshot(page) };
    }
    case "browser_read": {
      if (input.target) {
        const text = await page.locator(input.target).first().textContent({ timeout: 5000 }) || "";
        return { target: input.target, text: truncate(text) };
      }
      const [title, text] = await Promise.all([
        page.title(),
        page.evaluate(() => document.body?.innerText || ""),
      ]);
      return { url: page.url(), title, text: truncate(text) };
    }
    case "browser_wait": {
      await page.locator(input.target).first().waitFor({
        state: "visible",
        timeout: input.timeout_ms ?? 10000,
      });
      return { waited: input.target, ...await pageSnapshot(page) };
    }
    case "browser_eval": {
      // Always wrap as async IIFE so `const`/`let`/`await`/multiple statements work.
      // Agent must use `return X` to send a value back (documented in tool desc).
      const wrapped = `(async () => { ${input.script}\n})()`;
      const result = await page.evaluate(wrapped);
      return { result: truncate(JSON.stringify(result ?? null)) };
    }
    case "browser_screenshot": {
      // Refuse if there's no real page loaded yet — prevents the "agent screenshots
      // its own freshly-created blank tab and reports it as the desktop" trap.
      if (page.url() === "about:blank" || page.url() === "") {
        throw new Error("no page loaded yet — if you want to see the user's desktop, call desktop_screenshot instead");
      }
      const buf = await page.screenshot({ fullPage: !!input.full_page });
      return {
        url: page.url(),
        title: await page.title(),
        _image_b64: buf.toString("base64"),
        _image_mime: "image/png",
      };
    }
  }
  throw new Error(`unknown browser tool: ${name}`);
}

export async function runBrowserTool(name, input) {
  try {
    const r = await dispatch(name, input);
    const image_b64 = r._image_b64; const mime = r._image_mime;
    delete r._image_b64; delete r._image_mime;
    return {
      output: JSON.stringify(r),
      exit_code: 0,
      image_b64,
      mime,
    };
  } catch (e) {
    const payload = { error: e.message || String(e) };
    // If the dispatcher attached a snapshot (e.g. click failed), include it so
    // Claude can self-correct without an extra browser_read turn.
    if (e.snapshot) payload.page_after = e.snapshot;
    return {
      output: JSON.stringify(payload),
      exit_code: 1,
    };
  }
}

export const BROWSER_INFO = {
  proxy_mode: proxyMode,
  proxy_active: !!proxy,
  proxy_server: proxy ? proxy.server : null,
  proxy_creds_present: proxyCredsPresent,
  locale: BROWSER_LOCALE,
  timezone: BROWSER_TIMEZONE,
  viewport: `${vpW}x${vpH}`,
  display: AGENT_DISPLAY,
};
