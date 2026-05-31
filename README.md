# Viral Radar

A self-hosted dashboard that tracks the most viral AI and software engineering content from **Hacker News** and **Reddit**, updated every 30 minutes.

Content is organized into topic groups (AI Models, Agent Frameworks, Protocols, Dev Tools, etc.) and scored using a time-decay formula that surfaces what is trending *right now*, not just what is popular overall.

---

## Features

- **Two platforms**: Hacker News (via Algolia API) + Reddit (via OAuth API)
- **7 topic groups** + an All tab that merges everything
- **Time-decay scoring**: newer + more engaged content ranks higher
- **Growth tracking**: each post shows cumulative upvote growth since first discovery
- **Auto-cleanup**: posts older than 3 days are removed automatically
- **Session auth**: single-user login, no registration

---

## Prerequisites

- [Node.js](https://nodejs.org/) v22+
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (for Redis)

---

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Open `.env` and fill in your credentials (see [Environment Variables](#environment-variables) below).

### 3. Start Redis

```bash
docker-compose up -d
```

### 4. Collect initial data

```bash
npm run collect
```

This fetches posts from the last 3 days across all keyword groups. Takes about 30–60 seconds.

### 5. Start the web server

```bash
npm run web
```

Open [http://localhost:3000](http://localhost:3000) and sign in:

| Field    | Value            |
|----------|------------------|
| Username | `TahaHosseinpour` |
| Password | `qwer1234`        |

---

## Continuous Updates

Run the scheduler in a separate terminal to keep data fresh:

```bash
npm run scheduler
```

This polls both platforms every **30 minutes**, computes growth deltas, and updates the Redis rankings automatically.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in the values:

```env
REDIS_URL=redis://localhost:6379
PORT=3000

REDDIT_CLIENT_ID=
REDDIT_CLIENT_SECRET=
```

### Reddit Setup (optional but recommended)

Without Reddit credentials, only Hacker News data is collected.

1. Go to [reddit.com/prefs/apps](https://www.reddit.com/prefs/apps)
2. Click **"create another app"** → select **"script"**
3. Fill in any name and set redirect URI to `http://localhost`
4. Copy the **client ID** (short string below the app name) → `REDDIT_CLIENT_ID`
5. Copy the **secret** → `REDDIT_CLIENT_SECRET`

---

## npm Scripts

| Command | Description |
|---------|-------------|
| `npm run collect` | Collect all platforms × all groups |
| `npm run collect:hn` | Hacker News only |
| `npm run collect:reddit` | Reddit only |
| `npm run web` | Start the web server |
| `npm run dev` | Start server with auto-reload (`--watch`) |
| `npm run scheduler` | Start 30-minute polling loop |

---

## Project Structure

```
src/
  platforms/
    hackernews.js     # Algolia search API — no auth required
    reddit.js         # OAuth client_credentials keyword search
  lib/
    item.js           # Scoring formula (finalScore + growthScore)
    redis.js          # Lazy Redis client singleton
    http.js           # fetch wrapper with timeout + JSON parsing
  tags.js             # Keyword groups and per-platform query configs
  registry.js         # Active platform list
  collect.js          # Collection logic — fetches new + updates existing
  scheduler.js        # node-cron: runs collect every 30 minutes
  store.js            # Redis read/write (ZSET + HASH + snapshots)
web/
  server.js           # Express server — session auth + JSON API
  public/
    index.html        # Main dashboard
    login.html        # Login page
    app.js            # Frontend (vanilla JS, no framework)
docker-compose.yml    # Redis service
.env.example          # Environment variable template
```

---

## Keyword Groups

| Group | Sample Keywords |
|-------|----------------|
| AI Models | GPT-5, GPT-4o, Gemini, Llama, DeepSeek, Claude, Anthropic, xAI |
| Agent Frameworks | LangChain, LangGraph, CrewAI, AutoGen, LlamaIndex, Mastra |
| Protocols | MCP, Model Context Protocol, A2A, tool calling, function calling |
| Concepts | RAG, fine-tuning, embeddings, prompt engineering, context window |
| Automation | n8n, Dify, Flowise, Langflow, workflow automation |
| Dev Tools | Cursor, Claude Code, Copilot, Windsurf, Ollama, vLLM |
| Infrastructure | Qdrant, Pinecone, Weaviate, Hugging Face, pgvector |

The **All** tab merges all groups, deduplicates, and sorts by the same score.

---

## Scoring

```
finalScore  = (score × (1 + comments/score)) / (age_hours + 2)^1.5
growthScore = score_now − score_at_first_discovery
```

- **finalScore** determines ZSET ranking (recency + engagement)
- **growthScore** is displayed on each card as cumulative growth; not used for ranking
- Posts are removed from Redis when their publication date exceeds 3 days

---

## How Collection Works

Each run of `collect.js`:

1. Calls the platform API fresh — returns top matching posts from the **last 3 days**
2. Both **new posts** (not yet in Redis) and **existing posts** (already tracked) are returned by the API and processed together
3. For each post: `growthScore = current_score − initial_score` (initial is stored from first discovery)
4. `finalScore` is recomputed from the current score and post age
5. All items are upserted into Redis — new ones are added, existing ones are updated
6. Posts older than 3 days are removed

This means rankings update automatically as posts age (time decay) and as they gain or lose momentum.
