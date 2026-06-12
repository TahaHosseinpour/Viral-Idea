// Collector — time-decay scoring + cumulative growth tracking.
//
//   node src/collect.js                  collect all platforms × all groups
//   node src/collect.js hackernews       one platform, all groups
//   node src/collect.js hackernews ai    one platform, one group
//
// Each run fetches fresh posts from the API (new posts are naturally included)
// and upserts them into the JSON store. initialScore is stored on the item
// itself so it persists across runs without a separate snapshot store.
import "dotenv/config";
import { fileURLToPath } from "node:url";
import { platforms, getPlatform } from "./registry.js";
import { getRealTags } from "./categories.js";
import { computeFinalScore } from "./lib/item.js";
import { getItemMap, savePlatform, removeStaleItems, removeUnmatchedItems, setMeta } from "./store.js";

const CFG_KEY = { hackernews: "hn", reddit: "red" };

async function collectTag(platform, tag) {
  const cfgKey = CFG_KEY[platform.id];
  const cfg    = tag[cfgKey];
  if (!cfg) return { skipped: true };

  const now      = Date.now();
  const keywords = cfg.queries || [];
  const items    = await platform.fetchByTag(cfg, 50);

  let saved = 0;
  if (items.length) {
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

    saved = await savePlatform(platform.id, tag.id, items);
  }

  // Always prune — both age-expired and keyword-irrelevant items — even when the
  // fresh fetch returned nothing, so old irrelevant posts get cleaned out.
  const removedStale     = await removeStaleItems(platform.id, tag.id);
  const removedUnmatched = await removeUnmatchedItems(platform.id, tag.id, keywords);

  await setMeta(platform.id, tag.id, {
    lastRun: new Date(now).toISOString(),
    count:   String(saved),
  });

  return { saved, removed: removedStale + removedUnmatched };
}

async function collectOne(platform, tagFilter = null) {
  if (!platform.enabled()) {
    console.log(`  - skipped (not configured)`);
    return { saved: 0, removed: 0, skipped: true };
  }

  const realTags  = getRealTags();
  const tagsToRun = tagFilter
    ? [realTags.find((t) => t.id === tagFilter)].filter(Boolean)
    : realTags;

  let saved = 0;
  let removed = 0;
  for (const tag of tagsToRun) {
    const start = Date.now();
    try {
      const result = await collectTag(platform, tag);
      if (result.skipped) {
        console.log(`  [${tag.label}] skipped — no config`);
      } else {
        saved   += result.saved   || 0;
        removed += result.removed || 0;
        const note = result.removed ? ` (−${result.removed} expired)` : "";
        console.log(`  [${tag.label}] ${result.saved} items${note} (${Date.now() - start}ms)`);
      }
    } catch (err) {
      console.error(`  [${tag.label}] ERROR: ${err.message}`);
    }
  }
  return { saved, removed };
}

// Returns a summary the UI can display: { platforms: [{id,label,saved,removed}], saved }
export async function runCollection(platformFilter = null, tagFilter = null) {
  const targets = platformFilter
    ? [getPlatform(platformFilter)].filter(Boolean)
    : platforms;

  if (!targets.length) throw new Error(`Unknown platform: ${platformFilter}`);

  console.log(`\n📡 Collecting — ${new Date().toISOString()}\n`);
  const results = await Promise.all(
    targets.map(async (p) => {
      console.log(`▶ ${p.label}`);
      const r = await collectOne(p, tagFilter);
      return { id: p.id, label: p.label, ...r };
    })
  );
  console.log("\nDone.\n");

  return {
    platforms: results,
    saved: results.reduce((n, r) => n + (r.saved || 0), 0),
    finishedAt: new Date().toISOString(),
  };
}

async function main() {
  const [platformArg, tagArg] = process.argv.slice(2);
  await runCollection(platformArg || null, tagArg || null);
}

// Only auto-run when executed directly (`node src/collect.js`), not when
// imported by the web server for the Collect button.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error("Fatal:", err);
    process.exit(1);
  });
}
