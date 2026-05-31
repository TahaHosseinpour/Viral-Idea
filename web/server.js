// Web server — session auth + JSON API reading from Redis.
import "dotenv/config";
import express  from "express";
import session  from "express-session";
import crypto   from "node:crypto";
import path     from "node:path";
import { fileURLToPath } from "node:url";
import { platformMeta, getPlatform } from "../src/registry.js";
import { TAGS, REAL_TAGS } from "../src/tags.js";
import { getItems, getMeta } from "../src/store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir   = path.resolve(__dirname, "..");
const app       = express();
const PORT      = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || "viral-radar-dev-secret-change-in-prod";

// ── Auth ───────────────────────────────────────────────────────────────────
const hashPw = (pw) => crypto.createHash("sha256").update(pw).digest("hex");
const USERS  = { TahaHosseinpour: hashPw("qwer1234") };

function verifyCredentials(username, password) {
  const stored = USERS[username];
  if (!stored) return false;
  try { return crypto.timingSafeEqual(Buffer.from(hashPw(password)), Buffer.from(stored)); }
  catch { return false; }
}

// ── Middleware ─────────────────────────────────────────────────────────────
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 24 * 60 * 60 * 1000 },
}));

// Logo assets served without auth
app.use("/logo", express.static(path.resolve(rootDir, "logo")));

// ── Public routes ──────────────────────────────────────────────────────────
app.get("/login", (req, res) => {
  if (req.session.user) return res.redirect("/");
  res.sendFile(path.join(__dirname, "public", "login.html"));
});
app.post("/auth/login", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password || !verifyCredentials(username, password))
    return res.redirect("/login?error=1");
  req.session.user = { username };
  res.redirect("/");
});
app.get("/auth/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/login"));
});

// ── Auth guard ─────────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  if (!req.session?.user) {
    if (req.path.startsWith("/api/")) return res.status(401).json({ error: "unauthenticated" });
    return res.redirect("/login");
  }
  next();
}
app.use(requireAuth);
app.use(express.static(path.join(__dirname, "public")));

// ── API ────────────────────────────────────────────────────────────────────
app.get("/api/me", (req, res) => res.json({ username: req.session.user.username }));

app.get("/api/tags", (_req, res) =>
  res.json(TAGS.map((t) => ({ id: t.id, label: t.label, isVirtual: t.isVirtual || false })))
);

app.get("/api/platforms", (_req, res) => res.json(platformMeta()));

// GET /api/platforms/:id?tag=models
app.get("/api/platforms/:id", async (req, res) => {
  const platform = getPlatform(req.params.id);
  if (!platform) return res.status(404).json({ error: "unknown platform" });

  const tagId    = req.query.tag || TAGS[0].id;
  const tagDef   = TAGS.find((t) => t.id === tagId);
  if (!tagDef) return res.status(400).json({ error: "unknown tag" });

  try {
    // ── "All" virtual group — merge all real groups, sort by finalScore ─────
    if (tagDef.isVirtual) {
      const seen     = new Set();
      const allItems = [];

      for (const t of REAL_TAGS) {
        const items = await getItems(platform.id, t.id, 20);
        for (const item of items) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            allItems.push(item);
          }
        }
      }

      // finalScore is already comparable across groups (same time-decay formula)
      allItems.sort((a, b) => b.finalScore - a.finalScore);

      return res.json({
        id: platform.id, label: platform.label, tag: tagId,
        meta: { lastRun: null, count: allItems.length },
        items: allItems.slice(0, 20),
      });
    }

    // ── Regular group ──────────────────────────────────────────────────────
    const [items, meta] = await Promise.all([
      getItems(platform.id, tagId, 10),
      getMeta(platform.id, tagId),
    ]);
    res.json({ id: platform.id, label: platform.label, tag: tagId, meta, items });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`▶ Viral Radar  http://localhost:${PORT}`));
