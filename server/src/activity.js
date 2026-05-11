// Activity log + stats. Each tool call and chat completion appends a JSON line.
// Cheap (single fs.appendFile, no parse). Stats endpoint reads + aggregates on demand.

import { promises as fs } from "node:fs";
import path from "node:path";

const LOG_DIR = process.env.AGENT_HOME ? path.join(process.env.AGENT_HOME, "metrics") : "/root/agent_home/metrics";
const ACTIVITY_LOG = path.join(LOG_DIR, "activity.log");
const TIMEOUTS_LOG = path.join(LOG_DIR, "timeouts.log");
const CACHE_LOG = path.join(LOG_DIR, "cache.log");

await fs.mkdir(LOG_DIR, { recursive: true }).catch(() => {});

let writeBuf = [];
let flushTimer = null;
function flushSoon() {
  if (flushTimer) return;
  flushTimer = setTimeout(async () => {
    flushTimer = null;
    if (writeBuf.length === 0) return;
    const chunk = writeBuf.join("");
    writeBuf = [];
    try { await fs.appendFile(ACTIVITY_LOG, chunk); } catch (e) { console.error("[activity] flush", e.message); }
  }, 200);
}

/**
 * Log one activity entry. Cheap and non-blocking.
 * @param {object} entry — { type, description, mode?, cost_usd?, duration_ms?, ...meta }
 */
export function logActivity(entry) {
  const line = JSON.stringify({ timestamp: Date.now(), ...entry }) + "\n";
  writeBuf.push(line);
  flushSoon();
}

/** Tail last N entries. Used by GET /api/activity. */
export async function readActivity(limit = 100) {
  let txt = "";
  try { txt = await fs.readFile(ACTIVITY_LOG, "utf8"); } catch { return []; }
  const lines = txt.split("\n").filter(Boolean);
  const tail = lines.slice(-Math.max(1, Math.min(limit, 1000)));
  return tail.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

/**
 * Aggregate today's stats. Reads activity log and bucketizes.
 */
export async function statsForToday() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const startTs = startOfDay.getTime();

  let txt = "";
  try { txt = await fs.readFile(ACTIVITY_LOG, "utf8"); } catch { return EMPTY_STATS; }
  const lines = txt.split("\n").filter(Boolean);

  let actions = 0, cost = 0, cacheSavings = 0, firstTs = null, lastTs = null;
  const byMode = {};

  for (const l of lines) {
    let e; try { e = JSON.parse(l); } catch { continue; }
    if (!e.timestamp || e.timestamp < startTs) continue;
    actions++;
    cost += Number(e.cost_usd || 0);
    cacheSavings += Number(e.cache_savings_usd || 0);
    firstTs = firstTs ?? e.timestamp;
    lastTs = e.timestamp;
    const m = e.mode || "default";
    byMode[m] = byMode[m] || { count: 0, cost: 0 };
    byMode[m].count += 1;
    byMode[m].cost += Number(e.cost_usd || 0);
  }
  return {
    actions,
    cost_usd: round6(cost),
    cache_savings_usd: round6(cacheSavings),
    active_hours: firstTs && lastTs ? round2((lastTs - firstTs) / 3600000) : 0,
    by_mode: Object.fromEntries(Object.entries(byMode).map(([k, v]) => [k, { count: v.count, cost_usd: round6(v.cost) }])),
    window: { from: new Date(startTs).toISOString() },
  };
}

const EMPTY_STATS = { actions: 0, cost_usd: 0, cache_savings_usd: 0, active_hours: 0, by_mode: {}, window: {} };
const round6 = (n) => Math.round(n * 1e6) / 1e6;
const round2 = (n) => Math.round(n * 100) / 100;

/** Specialized log destinations for unusual events (don't appear in main activity feed). */
export async function logTimeout(entry) {
  await fs.appendFile(TIMEOUTS_LOG, JSON.stringify({ timestamp: Date.now(), ...entry }) + "\n").catch(() => {});
}
export async function logCacheStats(entry) {
  await fs.appendFile(CACHE_LOG, JSON.stringify({ timestamp: Date.now(), ...entry }) + "\n").catch(() => {});
}

/**
 * Translate Anthropic API usage object → estimated USD cost.
 * Approximate per-MTok rates (input / output / cache_read / cache_create).
 */
const PRICING = {
  "claude-haiku-4-5":      { in: 1.0,  out: 5.0,  cache_read: 0.10, cache_create: 1.25 },
  "claude-sonnet-4-6":     { in: 3.0,  out: 15.0, cache_read: 0.30, cache_create: 3.75 },
  "claude-opus-4-7":       { in: 15.0, out: 75.0, cache_read: 1.50, cache_create: 18.75 },
};
function pricingFor(model) {
  const key = Object.keys(PRICING).find((k) => (model || "").startsWith(k));
  return PRICING[key] || PRICING["claude-haiku-4-5"];
}
export function estimateCost(model, usage = {}) {
  const p = pricingFor(model);
  const ru = usage.cache_read_input_tokens || 0;
  const wu = usage.cache_creation_input_tokens || 0;
  const fu = (usage.input_tokens || 0); // input_tokens already excludes cached
  const ou = usage.output_tokens || 0;
  const cost = (fu * p.in + wu * p.cache_create + ru * p.cache_read + ou * p.out) / 1_000_000;
  // Cache savings = what cache_read tokens WOULD have cost at full input rate, minus what they cost
  const cacheSavings = ru * (p.in - p.cache_read) / 1_000_000;
  return { cost_usd: round6(cost), cache_savings_usd: round6(cacheSavings) };
}
