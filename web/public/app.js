// Front-end app.

// ── Sidebar toggle (mobile) ───────────────────────────────────────────────
function openSidebar() {
  document.getElementById("sidebar").classList.add("is-open");
  document.getElementById("overlay").classList.remove("hidden");
}
function closeSidebar() {
  document.getElementById("sidebar").classList.remove("is-open");
  document.getElementById("overlay").classList.add("hidden");
}

// ── Platform logo icons ───────────────────────────────────────────────────
const PLATFORM_ICONS = {
  hackernews: { img: "/logo/hacker-news.png", shape: "rounded-md"   },
  reddit:     { img: "/logo/Reddit-Logo.svg", shape: "rounded-full" },
};

function platformIconHTML(id, label) {
  const cfg = PLATFORM_ICONS[id] || { letter: label[0], bg: "#888", shape: "rounded-md" };
  if (cfg.img)
    return `<span class="h-7 w-7 shrink-0 ${cfg.shape} overflow-hidden flex items-center justify-center">
              <img src="${cfg.img}" class="h-full w-full object-contain" alt="${label}"/>
            </span>`;
  return `<span class="h-7 w-7 shrink-0 ${cfg.shape} flex items-center justify-center
                       text-white text-[11px] font-bold select-none"
                style="background:${cfg.bg}">${cfg.letter}</span>`;
}

// ── Card SVG icons — each has its own brand colour ───────────────────────
const IC = {
  up: `<svg class="inline-block h-3.5 w-3.5 align-middle" viewBox="0 0 24 24"
         fill="none" stroke="#f97316" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 19V5M5 12l7-7 7 7"/></svg>`,

  comment: `<svg class="inline-block h-3.5 w-3.5 align-middle" viewBox="0 0 24 24"
              fill="#eff6ff" stroke="#3b82f6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,

  user: `<svg class="inline-block h-3.5 w-3.5 align-middle" viewBox="0 0 24 24"
           fill="none" stroke="#10b981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
           <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
           <circle cx="12" cy="7" r="4"/></svg>`,

  clock: `<svg class="inline-block h-3.5 w-3.5 align-middle" viewBox="0 0 24 24"
            fill="none" stroke="#8b5cf6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <path d="M12 6v6l4 2"/></svg>`,

  link: `<svg class="inline-block h-3.5 w-3.5 align-middle" viewBox="0 0 24 24"
           fill="none" stroke="#ff5c35" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
           <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
           <polyline points="15 3 21 3 21 9"/>
           <line x1="10" y1="14" x2="21" y2="3"/></svg>`,

  tag: `<svg class="inline-block h-3 w-3 align-middle" viewBox="0 0 24 24"
          fill="#eef2ff" stroke="#6366f1" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
          <line x1="7" y1="7" x2="7.01" y2="7"/></svg>`,

  fire: `<svg class="inline-block h-4 w-4 align-middle" viewBox="0 0 24 24"
           fill="#fef3c7" stroke="#f97316" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
           <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6
                    .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3
                    a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`,
};

// ── State ─────────────────────────────────────────────────────────────────
let platforms      = [];
let tags           = [];
let activePlatform = null;
let activeTag      = null;

// ── DOM refs ──────────────────────────────────────────────────────────────
const navEl            = document.getElementById("nav");
const tabsEl           = document.getElementById("tabs");
const titleEl          = document.getElementById("title");
const mobileTitleEl    = document.getElementById("mobile-title");
const subtitleEl       = document.getElementById("subtitle");
const subtitleMobileEl = document.getElementById("subtitle-mobile");
const listEl           = document.getElementById("list");
const emptyEl          = document.getElementById("empty");

// ── Bootstrap ─────────────────────────────────────────────────────────────
async function init() {
  try {
    const me = await apiFetch("/api/me");
    document.getElementById("username-display").textContent = me.username;
    document.getElementById("user-avatar").textContent = me.username.slice(0, 2).toUpperCase();

    // In the desktop app there's no login, so hide the sign-out link.
    if (me.desktop) {
      const signout = document.getElementById("signout-link");
      if (signout) signout.classList.add("hidden");
    }

    [platforms, tags] = await Promise.all([
      apiFetch("/api/platforms"),
      apiFetch("/api/tags"),
    ]);

    renderNav();
    renderTabs();
    renderCatList();

    if (platforms.length && tags.length) {
      activePlatform = platforms[0].id;
      activeTag      = tags[0].id;
      highlightNav();
      highlightTabs();
      await loadData();
    }
  } catch (e) {
    if (e.message !== "unauth") console.error(e);
  }
}

async function apiFetch(url) {
  const res = await fetch(url);
  if (res.status === 401 || res.redirected) { window.location.href = "/login"; throw new Error("unauth"); }
  return res.json();
}

// ── Collect button ────────────────────────────────────────────────────────
let collectInProgress = false;
async function runCollect() {
  if (collectInProgress) return;
  collectInProgress = true;

  const btn    = document.getElementById("collect-btn");
  const icon   = document.getElementById("collect-icon");
  const label  = document.getElementById("collect-label");
  const status = document.getElementById("collect-status");

  btn.disabled = true;
  icon.classList.add("animate-spin");
  label.textContent = "Collecting…";
  status.textContent = "Fetching the latest viral posts…";

  try {
    const res  = await fetch("/api/collect", { method: "POST" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "collection failed");
    status.textContent = `Saved ${data.saved} items · ${new Date().toLocaleTimeString()}`;
    await loadData(); // refresh the panel with fresh data
  } catch (e) {
    status.textContent = `Failed: ${e.message}`;
  } finally {
    collectInProgress = false;
    btn.disabled = false;
    icon.classList.remove("animate-spin");
    label.textContent = "Find What's Viral Now";
  }
}

// ── Sidebar nav ───────────────────────────────────────────────────────────
function renderNav() {
  navEl.innerHTML = "";
  for (const p of platforms) {
    const btn = document.createElement("button");
    btn.dataset.id = p.id;
    btn.className = "flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors";
    btn.innerHTML = `
      ${platformIconHTML(p.id, p.label)}
      <span class="flex-1 font-semibold">${esc(p.label)}</span>
      ${!p.enabled ? `<span class="text-[10px] uppercase tracking-wide text-muted">off</span>` : ""}
    `;
    btn.onclick = () => selectPlatform(p.id);
    navEl.appendChild(btn);
  }
}

function highlightNav() {
  for (const btn of navEl.querySelectorAll("button")) {
    const on = btn.dataset.id === activePlatform;
    btn.className = "flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors " +
      (on ? "bg-orange-50 text-ink" : "text-muted hover:bg-stone-100 hover:text-ink");
  }
}

// ── Tag tabs ──────────────────────────────────────────────────────────────
function renderTabs() {
  tabsEl.innerHTML = "";
  for (const t of tags) {
    const btn = document.createElement("button");
    btn.dataset.tag = t.id;
    btn.textContent = t.label;
    btn.className = "px-4 py-2 text-sm font-semibold border-b-2 transition-colors -mb-px whitespace-nowrap";
    btn.onclick = () => selectTag(t.id);
    tabsEl.appendChild(btn);
  }
}

function highlightTabs() {
  for (const btn of tabsEl.querySelectorAll("button")) {
    const on = btn.dataset.tag === activeTag;
    btn.className = "px-4 py-2 text-sm font-semibold border-b-2 transition-colors -mb-px whitespace-nowrap " +
      (on ? "text-accent" : "border-transparent text-muted hover:text-ink");
    // Inline style guarantees the active underline/colour even if the Tailwind
    // CDN custom colour isn't applied.
    btn.style.borderBottomColor = on ? "#ff5c35" : "transparent";
    btn.style.color = on ? "#ff5c35" : "";
  }
}

// ── Custom categories ─────────────────────────────────────────────────────
async function reloadTags() {
  tags = await apiFetch("/api/tags");
  renderTabs();
  highlightTabs();
  renderCatList();
}

function toggleCatForm() {
  const form = document.getElementById("cat-form");
  const open = form.classList.toggle("hidden");
  if (!open) {
    document.getElementById("cat-name").value = "";
    document.getElementById("cat-keywords").value = "";
    document.getElementById("cat-error").classList.add("hidden");
    document.getElementById("cat-name").focus();
  }
}

async function saveCategory() {
  const nameEl = document.getElementById("cat-name");
  const kwEl   = document.getElementById("cat-keywords");
  const errEl  = document.getElementById("cat-error");
  const saveEl = document.getElementById("cat-save");

  const label    = nameEl.value.trim();
  const keywords = kwEl.value.split(",").map((s) => s.trim()).filter(Boolean);

  errEl.classList.add("hidden");
  if (!label)            { errEl.textContent = "Enter a category name.";  errEl.classList.remove("hidden"); return; }
  if (!keywords.length)  { errEl.textContent = "Enter at least one keyword."; errEl.classList.remove("hidden"); return; }

  saveEl.disabled = true;
  saveEl.textContent = "Saving…";
  try {
    const res  = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label, keywords }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "could not create category");

    await reloadTags();
    activeTag = data.category.id;   // jump to the new category
    highlightTabs();
    toggleCatForm();
    await loadData();
  } catch (e) {
    errEl.textContent = e.message;
    errEl.classList.remove("hidden");
  } finally {
    saveEl.disabled = false;
    saveEl.textContent = "Save";
  }
}

function renderCatList() {
  const listElCat = document.getElementById("cat-list");
  if (!listElCat) return;
  const custom = tags.filter((t) => t.custom);
  listElCat.innerHTML = "";
  if (!custom.length) {
    listElCat.innerHTML = `<p class="px-1 text-[11px] text-muted/70">No custom categories yet.</p>`;
    return;
  }
  for (const t of custom) {
    const row = document.createElement("div");
    row.className = "group flex items-center justify-between rounded-md px-2 py-1 text-sm hover:bg-stone-100";
    row.innerHTML = `
      <button class="flex-1 truncate text-left font-semibold">${esc(t.label)}</button>
      <button title="Delete category" class="ml-2 shrink-0 text-muted hover:text-red-600">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
             stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4 pointer-events-none">
          <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>
          <line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>
        </svg>
      </button>`;
    row.children[0].onclick = () => selectTag(t.id);
    row.children[1].onclick = () => deleteCategory(t.id, t.label);
    listElCat.appendChild(row);
  }
}

async function deleteCategory(id, label) {
  if (!confirm(`Delete category "${label}"?`)) return;
  await fetch(`/api/categories/${encodeURIComponent(id)}`, { method: "DELETE" });
  await reloadTags();
  if (activeTag === id) {
    activeTag = tags[0]?.id;
    highlightTabs();
    await loadData();
  }
}

// ── Selection handlers ────────────────────────────────────────────────────
async function selectPlatform(id) {
  activePlatform = id;
  highlightNav();
  closeSidebar();
  const label = platforms.find((p) => p.id === id)?.label || id;
  titleEl.textContent = label;
  mobileTitleEl.textContent = label;
  await loadData();
}

async function selectTag(id) {
  activeTag = id;
  highlightTabs();
  await loadData();
}

async function loadData() {
  listEl.innerHTML = "";
  emptyEl.classList.add("hidden");

  // Keep the heading in sync with the active platform (was stuck on "Loading…").
  const plabel = platforms.find((p) => p.id === activePlatform)?.label || "";
  titleEl.textContent = plabel;
  mobileTitleEl.textContent = plabel;

  subtitleEl.textContent = "Loading…";
  subtitleMobileEl.textContent = "Loading…";

  try {
    const data = await apiFetch(`/api/platforms/${activePlatform}?tag=${activeTag}`);
    render(data);
  } catch (e) {
    if (e.message !== "unauth") {
      subtitleEl.textContent = "Failed to load.";
      subtitleMobileEl.textContent = "Failed to load.";
    }
  }
}

// ── Render ────────────────────────────────────────────────────────────────
function render({ meta, items }) {
  const last     = meta.lastRun ? timeAgo(meta.lastRun) : "never";
  const tagLabel = tags.find((t) => t.id === activeTag)?.label || activeTag;
  const isAll    = tags.find((t) => t.id === activeTag)?.isVirtual;
  const subtitle = isAll
    ? `${items.length} items · global z-score · updated ${last}`
    : `${items.length} items · z-score within "${tagLabel}" · updated ${last}`;

  subtitleEl.textContent = subtitle;
  subtitleMobileEl.textContent = subtitle;

  if (!items.length) {
    emptyEl.classList.remove("hidden");
    emptyEl.innerHTML = `No data yet — press <span class="font-semibold text-accent">“Find What's Viral Now”</span> to fetch the latest viral posts.`;
    return;
  }

  items.forEach((item, i) => listEl.appendChild(card(item, i + 1)));
}

// ── Card ──────────────────────────────────────────────────────────────────
function card(item, rank) {
  const el = document.createElement("article");
  el.className =
    "rounded-xl border border-line bg-white px-5 py-4 transition-all " +
    "hover:shadow-md hover:border-orange-200 hover:-translate-y-px";

  const srcDomain  = domain(item.url);
  const showSource = item.url !== item.permalink && srcDomain;

  // growthScore = cumulative upvote growth since first collection of this post.
  // Always shown; starts at 0, only goes up.
  const growth      = item.growthScore ?? 0;
  const growthColor = growth > 0 ? "text-emerald-500" : "text-muted/40";
  const growthBadge = `<span class="flex items-center gap-1 text-xs font-bold ${growthColor}">
    ${IC.fire} +${growth.toLocaleString()}
  </span>`;

  const itemTags = (item.tags || []).slice(0, 4)
    .map((t) => `<span class="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs text-muted font-medium">
                   ${IC.tag} ${esc(t)}
                 </span>`).join("");

  el.innerHTML = `
    <div class="mb-2 flex items-center justify-between gap-2">
      <span class="text-xs font-bold text-muted/40 select-none">#${rank}</span>
      ${growthBadge}
    </div>

    <a href="${esc(item.permalink)}" target="_blank" rel="noopener"
       class="block font-semibold leading-snug text-ink hover:text-accent transition-colors mb-3 text-[15px]">
      ${esc(item.title)}
    </a>

    <div class="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
      <span class="inline-flex items-center gap-1 font-bold text-ink">${IC.up} ${item.score.toLocaleString()}</span>
      <span class="inline-flex items-center gap-1">${IC.comment} ${item.comments.toLocaleString()} comments</span>
      ${item.author ? `<span class="inline-flex items-center gap-1">${IC.user} ${esc(item.author)}</span>` : ""}
      ${item.createdAt ? `<span class="inline-flex items-center gap-1">${IC.clock} ${timeAgo(item.createdAt)}</span>` : ""}
      ${showSource
        ? `<a href="${esc(item.url)}" target="_blank" rel="noopener"
              class="inline-flex items-center gap-1 font-semibold text-accent hover:underline ml-auto">
             ${IC.link} ${esc(srcDomain)}
           </a>`
        : ""}
    </div>
    ${itemTags ? `<div class="mt-3 flex flex-wrap gap-1.5">${itemTags}</div>` : ""}
  `;
  return el;
}

// ── Helpers ───────────────────────────────────────────────────────────────
function timeAgo(iso) {
  const s = Math.max(1, (Date.now() - new Date(iso)) / 1000);
  for (const [sec, label] of [[86400, "d"], [3600, "h"], [60, "m"]])
    if (s >= sec) return `${Math.floor(s / sec)}${label} ago`;
  return "just now";
}

function domain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

const ESCMAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
function esc(str = "") { return String(str).replace(/[&<>"]/g, (c) => ESCMAP[c]); }

init();
