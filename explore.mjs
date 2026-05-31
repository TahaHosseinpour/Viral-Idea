// explore.mjs — بررسی ساختار، محدودیت‌ها و فرمت خروجی APIهای منابع محتوا
// اجرا:  node explore.mjs            (همه منابع)
//        node explore.mjs hn dev     (فقط منابع انتخابی)
//
// هدف: قبل از ساختن کرون‌جاب و ذخیره در Redis، با دست خودمون ببینیم هر API
// چه فیلدهایی می‌دهد، چطور بر اساس امتیاز/تاریخ فیلتر می‌شود و چه محدودیتی دارد.

const UA = "viral-radar/0.1 (research; contact: starcoach2024@gmail.com)";

// کمک‌تابع: fetch با timeout و تشخیص JSON/HTML
async function getJSON(url, { headers = {}, timeout = 15000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json", ...headers },
      signal: ctrl.signal,
    });
    const text = await res.text();
    const ct = res.headers.get("content-type") || "";
    let json = null;
    if (ct.includes("json") || text.trim().startsWith("{") || text.trim().startsWith("[")) {
      try { json = JSON.parse(text); } catch { /* HTML/خطا */ }
    }
    return {
      status: res.status,
      ok: res.ok,
      ratelimit: {
        remaining: res.headers.get("x-ratelimit-remaining"),
        used: res.headers.get("x-ratelimit-used"),
        reset: res.headers.get("x-ratelimit-reset") || res.headers.get("retry-after"),
      },
      json,
      raw: text,
    };
  } finally {
    clearTimeout(t);
  }
}

// نرمال‌سازی: هر منبع را به یک شکل مشترک برمی‌گردانیم تا ببینیم در دیتابیس
// چه چیزی ذخیره خواهیم کرد. این همان «اسکیمای واحد» آینده است.
function normalized({ source, id, title, url, score, comments, author, createdAt, tags = [] }) {
  return { source, id: String(id), title, url, score, comments, author, createdAt, tags };
}

// ── منابع ──────────────────────────────────────────────────────────────────

const sources = {
  // Hacker News از طریق Algolia — می‌توان بر اساس امتیاز و تاریخ فیلتر کرد
  async hn() {
    const min = 100;
    const r = await getJSON(
      `https://hn.algolia.com/api/v1/search?tags=front_page&numericFilters=points>${min}&hitsPerPage=5`
    );
    const items = (r.json?.hits || []).map((h) =>
      normalized({
        source: "hackernews",
        id: h.objectID,
        title: h.title,
        url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        score: h.points,
        comments: h.num_comments,
        author: h.author,
        createdAt: h.created_at,
        tags: h._tags?.filter((t) => !t.startsWith("author_") && !t.startsWith("story_")) || [],
      })
    );
    return { meta: { status: r.status, nbHits: r.json?.nbHits, note: `فیلتر: امتیاز > ${min}` }, items };
  },

  // Dev.to — top=روزهای اخیر بر اساس واکنش‌ها مرتب می‌شود
  async dev() {
    const r = await getJSON("https://dev.to/api/articles?top=1&per_page=5");
    const items = (r.json || []).map((a) =>
      normalized({
        source: "devto",
        id: a.id,
        title: a.title,
        url: a.url,
        score: a.positive_reactions_count,
        comments: a.comments_count,
        author: a.user?.username,
        createdAt: a.published_timestamp,
        tags: a.tag_list || [],
      })
    );
    return { meta: { status: r.status, note: "top=1 یعنی محبوب‌ترین‌های یک روز اخیر" }, items };
  },

  // Lobsters — نسخه فنی‌تر هکرنیوز، بدون احراز هویت
  async lobsters() {
    const r = await getJSON("https://lobste.rs/hottest.json");
    const items = (r.json || []).slice(0, 5).map((s) =>
      normalized({
        source: "lobsters",
        id: s.short_id,
        title: s.title,
        url: s.url || s.short_id_url,
        score: s.score,
        comments: s.comment_count,
        author: s.submitter_user?.username || s.submitter_user,
        createdAt: s.created_at,
        tags: s.tags || [],
      })
    );
    return { meta: { status: r.status, note: "hottest = صفحه داغ فعلی" }, items };
  },

  // Reddit — انتظار داریم بدون OAuth بلاک شود؛ این تست همان را ثابت می‌کند
  async reddit() {
    const r = await getJSON(
      "https://www.reddit.com/r/programming/top.json?t=day&limit=5",
      { headers: { Accept: "application/json" } }
    );
    if (!r.json) {
      return {
        meta: {
          status: r.status,
          note: "❌ بدون JSON برگشت (احتمالاً صفحه Blocked). برای ردیت پایدار → OAuth لازم است.",
          ratelimit: r.ratelimit,
          preview: r.raw.slice(0, 80),
        },
        items: [],
      };
    }
    const items = (r.json.data?.children || []).map((c) => {
      const p = c.data;
      return normalized({
        source: "reddit",
        id: p.id,
        title: p.title,
        url: `https://reddit.com${p.permalink}`,
        score: p.ups,
        comments: p.num_comments,
        author: p.author,
        createdAt: new Date(p.created_utc * 1000).toISOString(),
        tags: [p.subreddit].concat(p.link_flair_text ? [p.link_flair_text] : []),
      });
    });
    return { meta: { status: r.status, ratelimit: r.ratelimit }, items };
  },
};

// ── اجرا ────────────────────────────────────────────────────────────────────

const pick = process.argv.slice(2);
const toRun = pick.length ? pick : Object.keys(sources);

console.log(`\n🔎 بررسی منابع: ${toRun.join(", ")}\n${"=".repeat(60)}`);

for (const name of toRun) {
  if (!sources[name]) {
    console.log(`\n⚠️  منبع ناشناخته: ${name}`);
    continue;
  }
  const start = Date.now();
  try {
    const { meta, items } = await sources[name]();
    const ms = Date.now() - start;
    console.log(`\n■ ${name.toUpperCase()}  (${ms}ms)`);
    console.log("  meta:", JSON.stringify(meta));
    console.log(`  گرفته شد: ${items.length} آیتم`);
    if (items[0]) {
      const s = items[0];
      console.log(`  نمونه: «${s.title?.slice(0, 60)}»`);
      console.log(`         امتیاز=${s.score}  کامنت=${s.comments}  تگ=[${s.tags.slice(0, 3).join(", ")}]`);
    }
  } catch (e) {
    console.log(`\n■ ${name.toUpperCase()}  ❌ خطا: ${e.message}`);
  }
}

console.log(`\n${"=".repeat(60)}\n✅ پایان بررسی\n`);
