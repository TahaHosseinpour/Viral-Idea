# Viral Finder

A lightweight desktop app that tracks the most viral AI and software engineering content from **Hacker News** and **Reddit**. Content is organized into topic groups (AI Models, Agent Frameworks, Protocols, Dev Tools, etc.) and scored with a time-decay formula that surfaces what is trending *right now*.

No database, no Docker — data is stored in a single local **JSON file**, and the whole thing ships as a one-click **Windows/Mac installer** built on Electron.

---

## For the end user (non-technical)

1. Double-click the installer (`Viral Finder Setup.exe` on Windows, `Viral Finder.dmg` on Mac).
2. Launch **Viral Finder** from the Start menu / Applications.
3. The window opens automatically — no terminal, no setup, no login.
4. Press **“Collect now”** in the sidebar to fetch the latest viral posts.

That's it. Data is saved locally and stays between launches.

---

## Features

- **Two platforms**: Hacker News (Algolia API) + Reddit (OAuth API)
- **7 topic groups** + an *All* tab that merges everything
- **Time-decay scoring**: newer + more engaged content ranks higher
- **Growth tracking**: each post shows cumulative upvote growth since first discovery
- **Auto-cleanup**: posts older than 3 days are removed automatically
- **One-click Collect button** — no command line
- **JSON storage**: no Redis, no Docker — a single `store.json` file

---

## Building the installers (for the developer)

### Prerequisites

- [Node.js](https://nodejs.org/) v22+

### Install dependencies

```bash
npm install
```

### Run in development

```bash
npm start        # launches the Electron app (starts server + opens window)
```

### Build installers

```bash
npm run dist:win    # Windows installer (.exe) → release/
npm run dist:mac    # macOS installer (.dmg)  → release/
```

> **Note:** A Windows `.exe` must be built on Windows and a macOS `.dmg` must be built on a Mac (Apple's tooling can't be run on Windows). Build each target on its own OS, or use a CI service.

Output lands in the `release/` folder — hand that installer to the end user.

---

## Reddit setup (optional)

Without Reddit credentials, only Hacker News data is collected. To enable Reddit, set these environment variables (or fill a `.env` when running from source):

```env
REDDIT_CLIENT_ID=
REDDIT_CLIENT_SECRET=
REDDIT_SUBREDDITS=programming,technology,webdev
```

1. Go to [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps)
2. Click **"create another app"** → select **"script"**
3. Set redirect URI to `http://localhost`
4. Copy the **client ID** (under the app name) → `REDDIT_CLIENT_ID`
5. Copy the **secret** → `REDDIT_CLIENT_SECRET`

---

## Running from source without Electron (optional)

```bash
npm run collect   # fetch posts into data/store.json
npm run web       # start the web server at http://localhost:3000
```

In this mode login is enabled (`TahaHosseinpour` / `qwer1234`). The desktop app skips login automatically.

| Command | Description |
|---------|-------------|
| `npm start` | Launch the desktop (Electron) app |
| `npm run dist:win` / `dist:mac` | Build the installer |
| `npm run collect` | Collect all platforms × all groups |
| `npm run collect:hn` / `collect:reddit` | Collect a single platform |
| `npm run web` | Start the web server only |
| `npm run scheduler` | Start a 30-minute auto-collect loop |

---

## Where is the data stored?

- **Desktop app**: `store.json` lives in the OS user-data folder
  (Windows: `%APPDATA%\Viral Finder\data`, Mac: `~/Library/Application Support/Viral Finder/data`).
- **From source**: `./data/store.json` (override with `VIRAL_DATA_DIR`).

---

## Project structure

```
electron/
  main.js             # Electron entry — boots the server + opens the window
src/
  platforms/
    hackernews.js     # Algolia search API — no auth required
    reddit.js         # OAuth client_credentials keyword search
  lib/
    item.js           # Scoring formula (finalScore + growthScore)
    http.js           # fetch wrapper with timeout + JSON parsing
  tags.js             # Keyword groups and per-platform query configs
  registry.js         # Active platform list
  collect.js          # Collection logic — fetches new + updates existing
  scheduler.js        # node-cron: runs collect every 30 minutes
  store.js            # JSON-file read/write (the Redis replacement)
web/
  server.js           # Express server — API + Collect endpoint
  public/
    index.html        # Main dashboard (Collect button in the sidebar)
    login.html        # Login page (web mode only)
    app.js            # Frontend (vanilla JS, no framework)
.env.example          # Environment variable template
```

---

## Scoring

```
finalScore  = (score × (1 + comments/score)) / (age_hours + 2)^1.5
growthScore = score_now − score_at_first_discovery
```

- **finalScore** determines ranking (recency + engagement)
- **growthScore** is shown on each card; not used for ranking
- Posts are removed from the store once their publication date exceeds 3 days
