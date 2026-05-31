// Collector — time-decay scoring + cumulative growth tracking.
//
//   node src/collect.js                  collect all platforms × all groups
//   node src/collect.js hackernews       one platform, all groups
//   node src/collect.js hackernews ai    one platform, one group
//
// Each run fetches fresh posts from the API (new posts are naturally included)
// and upserts them into Redis. initialScore is stored on the item itself so it
// persists across runs without a separate snapshot store.
import "dotenv/config";
import { platforms, getPlatform } from "./registry.js";
import { REAL_TAGS } from "./tags.js";
import { computeFinalScore } from "./lib/item.js";
import { getItemMap, savePlatform, removeStaleItems, setMeta } from "./store.js";
import { closeRedis } from "./lib/redis.js";

const CFG_KEY = { hackernews: "hn", reddit: "red" };

async function collectTag(platform, tag) {
  const cfgKey = CFG_KEY[platform.id];
  const cfg    = tag[cfgKey];
  if (!cfg) return { skipped: true };

  const now   = Date.now();
  const items = await platform.fetchByTag(cfg, 50);
  if (!items.length) return { saved: 0 };

  // Load existing items to preserve initialScore across runs.
  // initialScore is set once on first discovery and never overwritten.
  const existing = await getItemMap(platform.id, tag.id);

  for (const item of items) {
    const prev = existing[item.id];

    // If we've seen this post before, keep its original initialScore.
    // Otherwise this is the first time — initialScore = current score, growthScore = 0.
    item.initialScore = prev?.initialScore ?? item.score;
    item.growthScore  = item.score - item.initialScore;

    item.finalScore = item.createdAt
      ? computeFinalScore(item.score, item.comments, item.createdAt)
      : item.score;
  }

  const saved   = await savePlatform(platform.id, tag.id, items);
  const removed = await removeStaleItems(platform.id, tag.id);

  await setMeta(platform.id, tag.id, {
    lastRun: new Date(now).toISOString(),
    count:   String(saved),
  });

  return { saved, removed };
}

async function collectOne(platform, tagFilter = null) {
  if (!platform.enabled()) {
    console.log(`  - skipped (not configured)`);
    return;
  }

  const tagsToRun = tagFilter
    ? [REAL_TAGS.find((t) => t.id === tagFilter)].filter(Boolean)
    : REAL_TAGS;

  for (const tag of tagsToRun) {
    const start = Date.now();
    try {
      const result = await collectTag(platform, tag);
      if (result.skipped) {
        console.log(`  [${tag.label}] skipped — no config`);
      } else {
        const note = result.removed ? ` (−${result.removed} expired)` : "";
        console.log(`  [${tag.label}] ${result.saved} items${note} (${Date.now() - start}ms)`);
      }
    } catch (err) {
      console.error(`  [${tag.label}] ERROR: ${err.message}`);
    }
  }
}

export async function runCollection(platformFilter = null, tagFilter = null) {
  const targets = platformFilter
    ? [getPlatform(platformFilter)].filter(Boolean)
    : platforms;

  if (!targets.length) throw new Error(`Unknown platform: ${platformFilter}`);

  console.log(`\n📡 Collecting — ${new Date().toISOString()}\n`);
  await Promise.all(
    targets.map(async (p) => {
      console.log(`▶ ${p.label}`);
      await collectOne(p, tagFilter);
    })
  );
  console.log("\nDone.\n");
}

async function main() {
  const [platformArg, tagArg] = process.argv.slice(2);
  try {
    await runCollection(platformArg || null, tagArg || null);
  } finally {
    await closeRedis();
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
