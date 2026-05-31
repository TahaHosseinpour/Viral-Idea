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

// Sorting score: combines recency, upvotes, and comment activity.
//   engagement = score × (1 + comments/score)  — boosts discussion-heavy posts
//   decay      = (age_hours + 2)^1.5            — older posts score lower
export function computeFinalScore(score, comments, createdAt) {
  const hoursOld     = Math.max(0, (Date.now() - new Date(createdAt).getTime()) / 3_600_000);
  const commentRatio = comments / (score + 1);
  const engagement   = score * (1 + commentRatio);
  return engagement / Math.pow(hoursOld + 2, 1.5);
}
