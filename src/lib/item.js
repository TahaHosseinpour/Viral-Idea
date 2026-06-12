// Unified item schema + scoring.

export function makeItem({
  source, id, title, url, permalink,
  score = 0, comments = 0, author = null, createdAt = null, tags = [], extra = {},
}) {
  const s = Number(score) || 0;
  const c = Number(comments) || 0;
  return {
    source,
    id: String(id),
    title: title?.trim() || "(untitled)",
    url: url || permalink,
    permalink: permalink || url,
    score: s, comments: c,
    author, createdAt, tags,
    finalScore:  0,    // time-decay score — used for ZSET ranking
    growthScore: null, // delta vs previous snapshot — display only
    extra,
  };
}

// Relevance gate. HN/Reddit keyword search is fuzzy (typo tolerance, body/url
// matches), so a query like "Veo" can return totally unrelated stories. We keep
// an item only when every word of the keyword actually appears — as a whole word
// — in its title or URL. Word boundaries stop "RAG" matching "stoRAGe".
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function matchesQuery(item, q) {
  const hay   = `${item.title || ""} ${item.url || ""}`.toLowerCase();
  const words = String(q).toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
  if (!words.length) return false;
  return words.every((w) => new RegExp(`\\b${escapeRe(w)}\\b`).test(hay));
}

// Sorting score: combines recency, upvotes, and comment activity.
//   engagement = score × (1 + comments/score)  — boosts discussion-heavy posts
//   decay      = (age_hours + 2)^1.5            — older posts score lower
export function computeFinalScore(score, comments, createdAt) {
  const hoursOld     = Math.max(0, (Date.now() - new Date(createdAt).getTime()) / 3_600_000);
  const commentRatio = comments / (score + 1);
  const engagement   = score * (1 + commentRatio);
  return engagement / Math.pow(hoursOld + 2, 1.5);
}
