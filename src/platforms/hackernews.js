// Hacker News — Algolia search API (no auth required).
// Viral logic: time-decay score computed in item.js.
import { fetchJSON } from "../lib/http.js";
import { makeItem, matchesQuery } from "../lib/item.js";

const BASE         = "https://hn.algolia.com/api/v1/search";
const THREE_DAYS_S = () => Math.floor((Date.now() - 3 * 24 * 3600 * 1000) / 1000);

function toItems(hits) {
  return hits.map((h) => {
    const permalink = `https://news.ycombinator.com/item?id=${h.objectID}`;
    return makeItem({
      source: "hackernews",
      id: h.objectID,
      title: h.title,
      url: h.url || permalink,
      permalink,
      score: h.points,
      comments: h.num_comments,
      author: h.author,
      createdAt: h.created_at,
      tags: (h._tags || []).filter(
        (t) => !t.startsWith("author_") && !t.startsWith("story_")
      ),
    });
  });
}

export default {
  id: "hackernews",
  label: "Hacker News",
  color: "#ff6600",
  enabled: () => true,

  // General top-scored front-page posts.
  async fetchViral() {
    const url =
      `${BASE}?tags=front_page&numericFilters=points>100&hitsPerPage=30`;
    const data = await fetchJSON(url);
    return toItems(data.hits || []);
  },

  // Tag-specific: run one query per keyword, merge + deduplicate results.
  // Algolia uses AND logic for multi-word queries, so each entry in cfg.queries
  // must be a single keyword or short phrase.
  // limit = final output size. Internally we fetch PER_QUERY_LIMIT per keyword
  // to build a wide candidate pool before ranking.
  async fetchByTag(cfg, limit = 20) {
    const PER_QUERY = 30; // candidates per keyword query
    const queries   = cfg.queries ?? (cfg.query ? [cfg.query] : ["AI"]);
    const seen      = new Set();
    const allItems  = [];

    for (const q of queries) {
      const numericFilters = `points>${cfg.minPoints},created_at_i>${THREE_DAYS_S()}`;
      const url =
        `${BASE}?query=${encodeURIComponent(q)}` +
        `&tags=story` +
        `&numericFilters=${encodeURIComponent(numericFilters)}` +
        `&typoTolerance=false` +
        `&hitsPerPage=${PER_QUERY}`;
      const data = await fetchJSON(url);
      for (const item of toItems(data.hits || [])) {
        // Drop fuzzy/irrelevant hits where the keyword isn't really in the post.
        if (!seen.has(item.id) && matchesQuery(item, q)) {
          seen.add(item.id);
          allItems.push(item);
        }
      }
    }

    // Sort by score (best candidate pool for velocity ranking in collect.js).
    return allItems.sort((a, b) => b.score - a.score).slice(0, limit);
  },
};
