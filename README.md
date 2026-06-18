# StreamClaw 🎬

An [OpenClaw](https://openclaw.ai) AI agent specialized in **视频号 (WeChat Channels)** analytics, content strategy, and live e-commerce operations for the **姜波美食脱口秀** channel — 老北京旗人民俗美食文化 × 名厨传承 × 脱口秀娱乐带货.

---

## What It Does

- 📊 **Compass Creator API** — pull livestream GMV, product sales, audience profiles via `wx_api.js`
- 🛒 **选品广场 scraping** — browse and search WeChat Store's creator product pool via `xp_scraper.js` (supports both server-side keyword search and tag/category browse modes)
- 📝 **Report generation** — structured Chinese-language livestream reports (6 sections)
- 📈 **Content strategy** — recommendations grounded in real metrics
- 🔔 **Proactive monitoring** — heartbeat checks, cron-based reminders
- 💬 **Multi-channel** — available via WebChat (TUI) and Discord
- 🧠 **Persistent memory** — long-term curated memory + daily journal, indexed by OpenClaw's built-in FTS5/vector engine

---

## Project Structure

```
streamclaw/
├── README.md                        ← you are here
├── .gitignore
└── config/                          ← OpenClaw profile root (symlinked from ~/.openclaw on Linux/WSL)
    ├── openclaw.json                ← gateway config (model, channels, plugins) — gitignored
    ├── memory/                      ← gateway's FTS5/vector index (SQLite) — auto-managed
    ├── npm/                         ← installed plugins (@openclaw/discord, ...) — gitignored
    ├── credentials/, cron/, tasks/, ...   ← gateway runtime state — gitignored
    └── workspace/                   ← agent workspace (where the agent "lives")
        ├── AGENTS.md                ← workspace behavior rules
        ├── SOUL.md                  ← persona / vibe
        ├── IDENTITY.md              ← who StreamClaw is
        ├── USER.md                  ← about Tim
        ├── TOOLS.md                 ← local tool notes (auth files, gotchas)
        ├── MEMORY.md                ← curated long-term memory (auto-loaded)
        ├── HEARTBEAT.md             ← heartbeat task list (currently empty)
        ├── memory/                  ← raw daily journal: YYYY-MM-DD.md files
        ├── config/                  ← script secrets (gitignored)
        │   ├── secrets.json         ← WeChat Compass app_id/app_secret
        │   ├── token_cache.json     ← access token cache (auto-managed)
        │   └── xp_cookies.json      ← 选品广场 browser cookies
        ├── scripts/
        │   ├── wx_api.js            ← Compass Creator API CLI client
        │   └── xp_scraper.js        ← 选品广场 scraper (--search / --tag / --keyword)
        ├── skills/
        │   ├── wx-channels-api/     ← Compass API reference (endpoints, params, errors)
        │   ├── xp-scraper/          ← 选品广场 scraper guide + mode-decision rule
        │   ├── livestream-report/   ← report template + metrics glossary
        │   └── web-scraping/        ← generic scraping skill (curl + Puppeteer)
        ├── media/
        │   └── outbound/            ← final deliverables (CSV reports, etc.)
        └── temp_data/               ← intermediate working files (per-task subfolders, 7-day TTL)
```

---

## Setup

### Prerequisites
- [OpenClaw](https://openclaw.ai) installed (`openclaw --version`)
- Node.js (for `scripts/wx_api.js` and `scripts/xp_scraper.js`)
- WeChat Channels Compass Creator API credentials (app_id + app_secret)
- Browser cookies from `store.weixin.qq.com/talent/pool/home` (for 选品 scraping)

### Running the Gateway
```bash
openclaw gateway run
```
Gateway runs on `localhost:18789`. WebChat UI at `http://localhost:18789/`.

### Compass API (livestream + product data)
```bash
cd config/workspace
node scripts/wx_api.js overview <YYYYMMDD>
node scripts/wx_api.js product-list <YYYYMMDD>
node scripts/wx_api.js product-data <YYYYMMDD> <product_id>
node scripts/wx_api.js audience <YYYYMMDD> <type>   # type 1-6
```
Credentials are loaded from `config/workspace/config/secrets.json` (gitignored).
Token cache at `token_cache.json` auto-refreshes when stale (> ~7000s).

### 选品广场 Scraper
```bash
cd config/workspace

# Server-side keyword search (use for specific topics, regions, brands)
node scripts/xp_scraper.js --search 云南 --pages 5 --output media/outbound/yn_picks.csv

# Browse by known platform tag
node scripts/xp_scraper.js --tag 品牌好物 --sort 1 --output media/outbound/branded.csv

# Refresh cookies (after they expire)
node scripts/xp_scraper.js --save-cookies "<paste cookie header from DevTools>"
```
**Mode rule**: specific request → `--search`; sidebar facet → `--tag`/`--category`. See `skills/xp-scraper/SKILL.md` for the full decision table.

### Discord
The `@openclaw/discord` plugin (`config/npm/`) handles Discord. Bot is paired with Tim's server `1509119155419484231` under allowlist policy.

---

## Configuration

Key settings live in `config/openclaw.json` (gitignored):

| Item | Value |
|---|---|
| **Primary model** | `deepseek/deepseek-v4-pro` (DeepSeek V4 Pro — 1M ctx) |
| **Fallback chain** | `deepseek/deepseek-chat` → `anthropic/claude-sonnet-4-6` |
| **Embedding provider** | OpenClaw built-in (SQLite FTS5 + vector) |
| **Channels** | WebChat (local), Discord (allowlist) |
| **Heartbeat** | configurable; tasks defined in `workspace/HEARTBEAT.md` |
| **Context pruning** | `cache-ttl` mode |

> ⚠️ **DeepSeek V3 deprecation** (2026-07-24): the `deepseek-chat` fallback will stop working. Update the chain before then — likely insert `deepseek-v4-flash` as the new intermediate.

Per-session model overrides via the `session_status` tool with `model:` param (e.g. switch to `anthropic/claude-opus-4-7` for execution-heavy work).

---

## Memory Architecture

StreamClaw uses **three** memory locations, each with a distinct role:

| Location | Type | Role |
|---|---|---|
| `config/workspace/MEMORY.md` | Text, single file | Curated long-term memory, auto-loaded each main session |
| `config/workspace/memory/YYYY-MM-DD.md` | Text, dated files | Raw daily journal, read on-demand |
| `config/memory/main.sqlite` | SQLite (FTS5 + vector) | OpenClaw's search index — auto-built from the two above, powers `memory_search` |

The SQLite DB is **auto-managed** — never edit it manually. The text files are the source of truth.

---

## File Conventions (workspace)

| Purpose | Location |
|---|---|
| Final deliverables (CSV, reports) | `workspace/media/outbound/` |
| Intermediate scratch (raw JSON, parsing artifacts) | `workspace/temp_data/<YYYY-MM-DD>_<slug>/` (7-day TTL) |
| Secrets (gitignored) | `workspace/config/*.json` |
| Skill references | `workspace/skills/<name>/references/` |

CSV files for 选品 tasks use **UTF-8 with BOM** and CRLF line endings so Excel opens them correctly.

---

## Known Issues / Gotchas

- **`exec` fails in subagent sessions** — symlink at `/root/.openclaw` causes path resolution issues. Always run `wx_api.js` / `xp_scraper.js` from the **main session**.
- **Compass audience endpoint has no same-day data** — always use a prior date.
- **选品 cookie expiry** — symptom is `❌ API错误 code=...` or empty results. Refresh via `--save-cookies`.
- **DeepSeek V4 Pro defers on execution-heavy tasks** — for jobs that need scripts to actually run, switch to Claude Opus (`anthropic/claude-opus-4-7`) for that session.

---

## Notes

- This repo lives at `/root/streamclaw/`; `config/` is the OpenClaw profile root, symlinked from `~/.openclaw` (Linux/WSL).
- `config/openclaw.json` and `config/workspace/config/*.json` are gitignored — never commit them.
- Config edits to `openclaw.json` should be requested from the **TUI/WebChat** only, never from Discord — and always confirmed before applying.
