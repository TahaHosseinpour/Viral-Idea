// Reddit — OAuth client_credentials, keyword search mode.
// Setup: create a "script" app at reddit.com/prefs/apps → set
// REDDIT_CLIENT_ID / REDDIT_CLIENT_SECRET in .env.
import { fetchJSON, fetchText, USER_AGENT } from "../lib/http.js";
import { makeItem, matchesQuery } from "../lib/item.js";

let tokenCache = { token: null, expiresAt: 0 };

async function getToken() {
  if (tokenCache.token && Date.now() < tokenCache.expiresAt) return tokenCache.token;
  const id     = process.env.REDDIT_CLIENT_ID;
  const secret = process.env.REDDIT_CLIENT_SECRET;
  const { res, text } = await fetchText(
    "https://www.reddit.com/api/v1/access_token",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": USER_AGENT,
      },
      body: "grant_type=client_credentials",
    }
  );
  if (!res.ok) throw new Error(`Reddit token failed: ${res.status} ${text.slice(0, 80)}`);
  const json = JSON.parse(text);
  tokenCache = { token: json.access_token, expiresAt: Date.now() + (json.expires_in - 60) * 1000 };
  return tokenCache.token;
}

function toItems(children) {
  return children
    .filter((c) => !c.data.stickied)
    .map((c) => {
      const p = c.data;
      return makeItem({
        source:    "reddit",
        id:        p.id,
        title:     p.title,
        url:       p.url,
        permalink: `https://reddit.com${p.permalink}`,
        score:     p.ups,
        comments:  p.num_comments,
        author:    p.author,
        createdAt: new Date(p.created_utc * 1000).toISOString(),
        tags:      [p.subreddit].concat(p.link_flair_text ? [p.link_flair_text] : []),
        extra:     { subreddit: p.subreddit, upvoteRatio: p.upvote_ratio },
      });
    });
}

// Keyword search across Reddit (top posts of the week per keyword).
// cfg.queries is the authoritative input; subreddits are no longer used for new groups.
async function fetchByKeywords(queries, token, limit) {
  const seen     = new Set();
  const allItems = [];

  for (const q of queries) {
    try {
      const url  = `https://oauth.reddit.com/search.json?q=${encodeURIComponent(q)}&sort=top&t=week&limit=25&type=link`;
      const data = await fetchJSON(url, {
        headers: { Authorization: `Bearer ${token}`, "User-Agent": USER_AGENT },
      });
      for (const item of toItems(data.data?.children || [])) {
        if (!seen.has(item.id) && matchesQuery(item, q)) {
          seen.add(item.id);
          allItems.push(item);
        }
      }
    } catch { /* skip failed keyword query */ }
  }

  // Pre-sort by score; final ranking is done by viralScore in collect.js
  return allItems.sort((a, b) => b.score - a.score).slice(0, limit);
}

// Legacy subreddit hot/top (used as fallback if no queries defined)
async function fetchSubreddits(subreddits, token, limit) {
  const subs = subreddits.join("+");
  const url  = `https://oauth.reddit.com/r/${subs}/top?t=week&limit=${limit}`;
  const data = await fetchJSON(url, {
    headers: { Authorization: `Bearer ${token}`, "User-Agent": USER_AGENT },
  });
  return data.data?.children || [];
}

export default {
  id:    "reddit",
  label: "Reddit",
  color: "#ff4500",
  enabled: () => Boolean(process.env.REDDIT_CLIENT_ID && process.env.REDDIT_CLIENT_SECRET),

  async fetchViral() {
    const token = await getToken();
    const subs  = (process.env.REDDIT_SUBREDDITS || "programming")
      .split(",").map((s) => s.trim()).filter(Boolean);
    const children = await fetchSubreddits(subs, token, 25);
    return toItems(children).filter((it) => it.score >= 500);
  },

  async fetchByTag(cfg, limit = 20) {
    const token = await getToken();
    if (cfg.queries?.length) {
      return fetchByKeywords(cfg.queries, token, limit);
    }
    // Fallback: subreddit top
    const children = await fetchSubreddits(cfg.subreddits || [], token, limit);
    return toItems(children).filter((it) => it.score >= 50);
  },
};
