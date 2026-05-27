# StreamClaw 🎬

An [OpenClaw](https://openclaw.ai) AI agent specialized in **视频号 (WeChat Channels)** analytics — livestream performance tracking, sales reporting, and content strategy for the 学营养，选好物 channel.

---

## What It Does

- 📊 **Livestream analytics** — pulls GMV, orders, product performance via Compass Creator API
- 📝 **Report generation** — structured Chinese-language reports with 6 sections
- 📈 **Content strategy** — recommendations based on engagement and sales data
- 🔔 **Proactive monitoring** — heartbeat checks, cron-based reminders
- 💬 **Multi-channel** — available via WebChat UI and Discord

---

## Project Structure

```
streamclaw/
├── README.md               ← you are here
└── config/                 ← OpenClaw agent data (junctioned as C:\.openclaw)
    ├── openclaw.json        ← gateway config (model, channels, auth)
    ├── workspace/           ← agent workspace (files, memory, skills, scripts)
    │   ├── AGENTS.md        ← workspace conventions
    │   ├── IDENTITY.md      ← agent identity (StreamClaw)
    │   ├── MEMORY.md        ← long-term memory
    │   ├── USER.md          ← Tim's profile
    │   ├── config/          ← secrets (WeChat API credentials)
    │   ├── scripts/         ← wx_api.js (Compass API CLI client)
    │   ├── skills/          ← agent skills
    │   │   ├── wx-channels-api/     ← Compass API reference
    │   │   ├── livestream-report/   ← report template + metrics glossary
    │   │   └── web-scraping/        ← web scraping skill
    │   └── memory/          ← daily session notes
    └── npm/                 ← installed plugins (@openclaw/discord, etc.)
```

---

## Setup

### Prerequisites
- [OpenClaw](https://openclaw.ai) installed (`openclaw --version`)
- Node.js (for `scripts/wx_api.js`)
- WeChat Channels Compass Creator API credentials

### Running the Gateway
```bash
openclaw gateway run
```
Gateway runs on `localhost:18789`. WebChat UI available at `http://localhost:18789/`.

### WeChat API
```bash
cd config/workspace
node scripts/wx_api.js overview YYYYMMDD
node scripts/wx_api.js product-list YYYYMMDD
node scripts/wx_api.js audience YYYYMMDD <type>
```
Credentials stored in `config/workspace/config/secrets.json` (not committed).

### Discord
Discord bot is configured and paired. The `@openclaw/discord` plugin is installed under `config/npm/`.

---

## Configuration

Key settings in `config/openclaw.json`:
- **Model**: `anthropic/claude-sonnet-4-6` with `cacheRetention: "long"`
- **Channels**: WebChat (local), Discord (guild `1509119155419484231`)
- **Heartbeat**: every 55 minutes
- **Context pruning**: `cache-ttl` mode, 1h TTL

---

## Notes

- `config/` is junctioned from `C:\.openclaw` — edits in either path affect the same files
- Never commit `config/workspace/config/secrets.json` or `config/openclaw.json` (contains tokens)
- Run `wx_api.js` from the **main session** — exec fails in subagent sessions due to WSL2 path constraints
