// JSON-file storage layer (Redis replacement).
//
// All data lives in a single JSON file so the app stays light and needs no
// external service. The file location defaults to ./data but is overridden by
// VIRAL_DATA_DIR (the Electron app points this at the user's writable folder).
//
// Shape on disk:
//   {
//     "hackernews:models": {
//       items: { "<id>": <item> },          // full item incl. initialScore
//       meta:  { lastRun, count }
//     },
//     ...
//   }
import fs   from "node:fs";
import path from "node:path";
import { matchesQuery } from "./lib/item.js";

const DATA_DIR     = process.env.VIRAL_DATA_DIR || path.resolve(process.cwd(), "data");
const FILE         = path.join(DATA_DIR, "store.json");
const STALE_AGE_MS = 3 * 24 * 3_600_000; // 3 days
const key          = (platform, tag) => `${platform}:${tag}`;

let db = null;

// Load the whole file once into memory (lazy). Single-process app, so an
// in-memory cache that we persist on every write is safe and fast.
function load() {
  if (db) return db;
  try {
    db = JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    db = {}; // missing or corrupt file → start fresh
  }
  return db;
}

// Atomic write: write to a temp file then rename, so a crash mid-write can
// never leave a half-written store.json behind.
function persist() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
}

function bucket(platform, tag) {
  const d = load();
  const k = key(platform, tag);
  if (!d[k]) d[k] = { items: {}, meta: { lastRun: null, count: 0 } };
  return d[k];
}

// Returns all currently stored items as a map of id → item.
// Used by collect.js to read back initialScore before overwriting items.
export async function getItemMap(platformId, tag) {
  return { ...bucket(platformId, tag).items };
}

// Upsert items. initialScore must already be set on each item before calling.
export async function savePlatform(platformId, tag, items) {
  if (!items.length) return 0;
  const b = bucket(platformId, tag);
  for (const item of items) b.items[item.id] = item;
  persist();
  return items.length;
}

// Remove posts whose createdAt is older than 3 days.
export async function removeStaleItems(platformId, tag) {
  const b      = bucket(platformId, tag);
  const cutoff = Date.now() - STALE_AGE_MS;
  let   removed = 0;

  for (const [id, item] of Object.entries(b.items)) {
    const created = item?.createdAt ? new Date(item.createdAt).getTime() : NaN;
    if (!created || created < cutoff) {
      delete b.items[id];
      removed++;
    }
  }
  if (removed) persist();
  return removed;
}

// Drop stored items that no longer match any of the category's keywords.
// Cleans out previously-collected irrelevant posts (e.g. after the relevance
// gate was added, or when a category's keywords change).
export async function removeUnmatchedItems(platformId, tag, keywords) {
  if (!keywords || !keywords.length) return 0;
  const b = bucket(platformId, tag);
  let removed = 0;
  for (const [id, item] of Object.entries(b.items)) {
    if (!keywords.some((q) => matchesQuery(item, q))) {
      delete b.items[id];
      removed++;
    }
  }
  if (removed) persist();
  return removed;
}

// Return items sorted by finalScore descending.
export async function getItems(platformId, tag, limit = 20) {
  return Object.values(bucket(platformId, tag).items)
    .sort((a, b) => b.finalScore - a.finalScore)
    .slice(0, limit);
}

export async function getMeta(platformId, tag) {
  const m = bucket(platformId, tag).meta;
  return { lastRun: m?.lastRun || null, count: m?.count ? Number(m.count) : 0 };
}

export async function setMeta(platformId, tag, fields) {
  const b = bucket(platformId, tag);
  b.meta = { ...b.meta, ...fields, count: Number(fields.count ?? b.meta.count) };
  persist();
}
