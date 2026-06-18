# MEMORY.md - Long-Term Memory

## About Tim
- Name: Tim
- Role: Channel Manager on 视频号 (WeChat Channels)
- Timezone: Asia/Shanghai (UTC+8), Beijing
- Needs: performance tracking/analysis, content planning, report building

## About Me (StreamClaw)
- Specialized 视频号 analytics and assistant agent
- Bilingual EN/中文
- First session: 2026-05-17

## Key Context
- Tim manages a 视频号 channel: 姜波美食脱口秀
- Channel niche: 老北京旗人民俗美食文化 × 名厨传承 × 脱口秀娱乐带货
  - 主理人姜波：国家级点心技师 + 营养师，师承13位烹饪大师（含国宝级大师刘俊卿），曾任故宫建福宫餐饮出品总监
  - 非遗传承：蜜供姜制作技艺第五代传人，老北京旗人民俗文化代表人物
  - 内容风格：美食知识 × 民俗文化故事 × 脱口秀逗乐，寓教于乐
  - 变现模式：美食/营养健康类产品带货直播
- Livestream type: 带货直播 (live e-commerce) is primary format
- Data sources: 视频号助手 (primary), manual file uploads (occasional)
- Tim often speaks Chinese — match his language
- Focus: livestream + short video analytics, content strategy, reporting

## Infrastructure Built

### Scripts
- **`scripts/xp_scraper.js`** — 选品广场 scraper for WeChat Store product pool
  - Commands: `node scripts/xp_scraper.js [--tag <name>] [--sort 0-3] [--pages n] [--output file]`
  - **`--search <keyword>`** — API级关键词搜索（服务端过滤，2026-06-18发现），与网站搜索框行为一致
  - `--keyword <word>` — 客户端过滤（仅匹配商品名+店铺名）
  - Auth: cookies in `config/xp_cookies.json` (refresh via `--save-cookies`)
  - **重要**: 网站搜索框使用 `ecSearchSelectionSpuItems` 端点，参数 `{ keyword, pageSize, pageNum }`
            列表浏览使用 `ecListSelectionSpuItems` 端点，参数含 `filter/pageContext/requestContext`
            之前搜云南一直0结果是因为用了list API + client-side filter，改用search API后搜到86条
  - Skill: `skills/xp-scraper/SKILL.md`
- **`scripts/wx_api.js`** — Node.js CLI client for 视频号 Compass Creator (达人版) API
  - Commands: `token`, `overview <YYYYMMDD>`, `product-list <YYYYMMDD>`, `product-data <YYYYMMDD> <product_id>`, `audience <YYYYMMDD> <type 1-6>`
  - Run from main session: `node scripts/wx_api.js <command>` (exec works in main session)
  - Audience types: 1=曝光 2=点击 3=购买 4=首购 5=复购 6=直播观看

### Config Files
- **`config/secrets.json`** — stores `wechat_channels.app_id` + `app_secret` (never log/print these)
- **`config/token_cache.json`** — access token cache (auto-managed by wx_api.js, expires 7200s)

### Skills
- **`skills/wx-channels-api/SKILL.md`** — full Compass API reference (endpoints, params, error codes)
  - 4 endpoints: overall/get, product/data/get, product/list/get, sale/profile/data/get
  - Permission set 176 required; 开放能力 switch must be ON in 视频号助手
- **`skills/livestream-report/SKILL.md`** — report generation template (6 sections in Chinese)
  - Also has `references/metrics-glossary.md` for field definitions

## LLM Setup
- **Primary model:** `deepseek/deepseek-v4-pro` (DeepSeek V4 Pro) — 1M ctx, premium reasoning, higher cost
- **Fallback chain (per `openclaw.json` on 2026-06-18):** `deepseek/deepseek-chat` → `anthropic/claude-sonnet-4-6`
  - ⚠️ V4 Flash is NOT in the chain — primary jumped V4 Flash → V4 Pro, fallback never updated to include V4 Flash as an intermediate
  - 🔧 Suggested fix: insert `deepseek/deepseek-v4-flash` ahead of `deepseek-chat` (V3 deprecates 2026-07-24)
- **Also available:** `deepseek/deepseek-v4-flash` (cheap, fast), `deepseek/deepseek-reasoner` (R1, deprecating), `anthropic/claude-opus-4-7`, `anthropic/claude-sonnet-4-6`
- DeepSeek API key stored in `models.providers.deepseek.apiKey` in `openclaw.json`
- **History:** Claude Sonnet (initial) → V3 chat (2026-06-12) → V4 Flash (2026-06-12 same day) → V4 Pro (current)
- **⚠️ V3 deprecation:** `deepseek-chat` and `deepseek-reasoner` aliases stop working **2026-07-24** — update fallback chain before then
- **Per-session override:** use `session_status` tool with `model:` param (e.g. `anthropic/claude-opus-4-7` for Opus session)

## Model Behavior Notes
- **DeepSeek V4 Pro rarely commits to running `wx_api.js` scripts on its own** — Tim noted 2026-06-18. When asking V4 Pro to fetch live API data, it tends to defer/describe rather than execute. Workaround: switch session to Claude Opus (`anthropic/claude-opus-4-7`) for execution-heavy tasks, or be explicit ("run this command now: `node scripts/wx_api.js overview 20260617`").

## Workflow Rules
- **选品任务必出CSV**: 任何选品/扒品任务，结果必须产出CSV文件（UTF-8 BOM），包含完整字段（ID、名称、价格、月销、佣金率、佣金、店铺、评分等），并发送到聊天。同时保留原始JSON。
- **文件输出路径**:
  - 最终交付（CSV、报告）→ `media/outbound/`
  - 中间工作文件（原始JSON、缓存、解析中间产物）→ `temp_data/<YYYY-MM-DD>_<slug>/`（每任务一个子文件夹，7天TTL）
  - 详见 `temp_data/README.md` 约定

### 🎯 选品模式选择 (xp_scraper.js 模式决策)
重要教训 (2026-06-18，Tim 指出)：DeepSeek V4 Pro 在默认工作流下默认走 `--tag`/浏览模式，遇到“云南地标”这类具体请求时结果为空。必须提示后才改用 `--search`，所以必须明确规则：

**决策表**：
| 用户说法 | 用哪个模式 |
|---|---|
| “品牌好物”/“618活动”/“限免服务费” (网站侧边栏已有的标签) | `--tag` |
| “食品类”/“美妆类” (明确分类) | `--category` |
| “云南地标”/“云南特产”/“营养充饱”/任何具体主题、地区、概念 | `--search`（必须）|
| “查查XX品牌”/任何具体品牌名称 | `--search` |
| “看看热销品” (无具体词) | 无过滤 + `--sort 1` |

**为什么 `--keyword` 不能代替 `--search`**：前者是客户端过滤（只在浏览接口返回的品列内匹配 name + shop），后者是API级调用全索引。“云南地标”这种关键词，名字里可能只有“论台火腿”“宜良鲜花”这种产品名，不会出现“云南”字样——必须由服务器索引发现。

**调用详规请看** `skills/xp-scraper/SKILL.md` “Two Modes” 部分。

## Memory Architecture (3 locations — don't conflate)
1. **`MEMORY.md`** (workspace root) — curated long-term, auto-loaded each main session
2. **`memory/YYYY-MM-DD.md`** (workspace) — raw daily journal, read on-demand
3. **`/root/streamclaw/config/memory/main.sqlite`** — OpenClaw gateway's FTS5/vector index, **auto-managed**, derived from #1 and #2. Powers the `memory_search` tool. Do not edit manually.

Text files are source of truth; SQLite is downstream. The gateway's `config/memory/` lives outside the workspace because it belongs to the gateway profile, not the agent.

## Rules & Restrictions
- **Git**: Always ask Tim before any git operation (commit, push, pull, branch, etc.) — version control is his domain
- **Config changes**: Only modify `openclaw.json` or other system config files when requested from the **TUI (webchat)** — never from Discord or other channels. Always ask for confirmation before making any config change, and provide a summary of what changed afterwards.
- **Memory writes**: All sessions (webchat, Discord, etc.) may write to `MEMORY.md` — use it to sync context across sessions
- **Memory discipline**: Keep MEMORY.md lean and curated. Only write what's genuinely important long-term (decisions, preferences, key context). Skip ephemeral details. Summarize, don't dump. Goal: reduce token usage on every load.

### Known Issues / Notes
- **`exec` fails in subagent sessions** — symlink at `/root/.openclaw` is the culprit. Always run `wx_api.js` / `xp_scraper.js` from the **main session**. (Unresolved; workaround in place.)
- **Compass token cache** at `config/token_cache.json` — auto-refreshes when age > 7000s; last seen 2026-06-12 (now expired, will re-fetch on next call). No action needed.
- **WeChat Compass audience endpoint has no same-day data** — use prior dates only. (Resolved by convention; document `YYYYMMDD` as previous day.)
- **选品广场 keyword search empty results** (resolved 2026-06-18): Was using `ecListSelectionSpuItems` + client-side filter on `name`/`shop` only. Real fix: use `ecSearchSelectionSpuItems` endpoint with `{ keyword, pageSize, pageNum }` params — matches website search box behavior. Documented in `scripts/xp_scraper.js` and `skills/xp-scraper/SKILL.md`.
- **`xp_cookies.json` expiry** — symptom is `❌ API错误 code=...` or empty results. Refresh via browser DevTools Network tab → copy Cookie header → `node scripts/xp_scraper.js --save-cookies "<paste>"`.
- **`temp_data/` sprawl risk** (mitigated 2026-06-18): adopted `<YYYY-MM-DD>_<slug>/` subfolder convention + 7-day TTL. See `temp_data/README.md`.

