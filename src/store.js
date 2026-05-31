// Redis storage layer.
//
// Key schema:
//   viral:{platform}:{tag}:rank   ZSET  id → finalScore  (sorted retrieval)
//   viral:{platform}:{tag}:data   HASH  id → JSON(item)  (full item including initialScore)
//   viral:{platform}:{tag}:meta   HASH  lastRun, count
import { getRedis } from "./lib/redis.js";

const TTL          = 60 * 60 * 24 * 4; // 4-day Redis TTL (safety net)
const STALE_AGE_MS = 3 * 24 * 3_600_000;
const ns           = (platform, tag, suffix) => `viral:${platform}:${tag}:${suffix}`;

// Returns all currently stored items as a map of id → item.
// Used by collect.js to read back initialScore before overwriting items.
export async function getItemMap(platformId, tag) {
  const r   = await getRedis();
  const all = await r.hGetAll(ns(platformId, tag, "data"));
  const map = {};
  for (const [id, raw] of Object.entries(all)) {
    try { map[id] = JSON.parse(raw); } catch { /* skip corrupt */ }
  }
  return map;
}

// Upsert items. initialScore must already be set on each item before calling.
export async function savePlatform(platformId, tag, items) {
  if (!items.length) return 0;
  const r       = await getRedis();
  const rankKey = ns(platformId, tag, "rank");
  const dataKey = ns(platformId, tag, "data");

  const tx = r.multi();
  for (const item of items) {
    tx.zAdd(rankKey, { score: item.finalScore, value: item.id });
    tx.hSet(dataKey, item.id, JSON.stringify(item));
  }
  tx.expire(rankKey, TTL);
  tx.expire(dataKey, TTL);
  await tx.exec();
  return items.length;
}

// Remove posts whose createdAt is older than 3 days.
export async function removeStaleItems(platformId, tag) {
  const r       = await getRedis();
  const dataKey = ns(platformId, tag, "data");
  const rankKey = ns(platformId, tag, "rank");
  const cutoff  = Date.now() - STALE_AGE_MS;

  const all      = await r.hGetAll(dataKey);
  const toRemove = [];

  for (const [id, raw] of Object.entries(all)) {
    try {
      const { createdAt } = JSON.parse(raw);
      if (!createdAt || new Date(createdAt).getTime() < cutoff) toRemove.push(id);
    } catch { toRemove.push(id); }
  }

  if (toRemove.length) {
    const tx = r.multi();
    for (const id of toRemove) {
      tx.zRem(rankKey, id);
      tx.hDel(dataKey, id);
    }
    await tx.exec();
  }
  return toRemove.length;
}

// Return items sorted by finalScore descending.
export async function getItems(platformId, tag, limit = 20) {
  const r   = await getRedis();
  const ids = await r.zRange(ns(platformId, tag, "rank"), 0, limit - 1, { REV: true });
  if (!ids.length) return [];
  const raw = await r.hmGet(ns(platformId, tag, "data"), ids);
  return raw.filter(Boolean).map((s) => JSON.parse(s));
}

export async function getMeta(platformId, tag) {
  const r = await getRedis();
  const m = await r.hGetAll(ns(platformId, tag, "meta"));
  return { lastRun: m?.lastRun || null, count: m?.count ? Number(m.count) : 0 };
}

export async function setMeta(platformId, tag, fields) {
  const r = await getRedis();
  await r.hSet(ns(platformId, tag, "meta"), fields);
  await r.expire(ns(platformId, tag, "meta"), TTL);
}
