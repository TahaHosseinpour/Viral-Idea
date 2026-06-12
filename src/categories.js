// Category layer = built-in keyword groups (tags.js) + user-defined categories.
//
// User categories are stored in categories.json next to the data store so they
// survive restarts. Each one is just a label + a list of keywords, applied to
// every platform (Hacker News + Reddit) the same way.
import fs   from "node:fs";
import path from "node:path";
import { TAGS as BUILTIN } from "./tags.js";

const DATA_DIR = process.env.VIRAL_DATA_DIR || path.resolve(process.cwd(), "data");
const FILE     = path.join(DATA_DIR, "categories.json");

function loadCustom() {
  try { return JSON.parse(fs.readFileSync(FILE, "utf8")); }
  catch { return []; }
}

function saveCustom(list) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(list, null, 2));
}

function slug(label) {
  return label.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "cat";
}

// Turn a stored {id,label,keywords} into the same shape tags.js uses so the
// collector and server treat custom and built-in categories identically.
function toTag(c) {
  return {
    id:     c.id,
    label:  c.label,
    custom: true,
    hn:  { queries: c.keywords, minPoints: 1 },
    red: { queries: c.keywords },
  };
}

// All tags including the virtual "All", built-ins, then user categories.
export function getAllTags() {
  return [...BUILTIN, ...loadCustom().map(toTag)];
}

// Only the real (non-virtual) tags — what the collector iterates over.
export function getRealTags() {
  return getAllTags().filter((t) => !t.isVirtual);
}

export function listCustom() {
  return loadCustom();
}

export function addCategory(label, keywords) {
  label = String(label || "").trim();
  keywords = (keywords || []).map((k) => String(k).trim()).filter(Boolean);
  if (!label)            throw new Error("Category name is required");
  if (!keywords.length)  throw new Error("At least one keyword is required");

  const list = loadCustom();
  const id   = `${slug(label)}-${Date.now().toString(36).slice(-4)}`;
  const cat  = { id, label, keywords };
  list.push(cat);
  saveCustom(list);
  return cat;
}

export function removeCategory(id) {
  const list  = loadCustom();
  const next  = list.filter((c) => c.id !== id);
  if (next.length === list.length) return false;
  saveCustom(next);
  return true;
}
