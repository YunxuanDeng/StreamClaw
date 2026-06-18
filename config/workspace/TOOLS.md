# TOOLS.md - Local Notes

Skills define _how_ tools work. This file is for the StreamClaw-specific setup —
the bits that are unique to Tim's environment.

## Scripts

### `scripts/wx_api.js` — Compass Creator API client
- **Auth files:** `config/secrets.json` (app_id/app_secret), `config/token_cache.json` (auto-managed)
- **Token lifespan:** 7200s; auto-refreshes when cache > 7000s old
- **Run from main session only** — `exec` is broken in subagent sessions due to a `/root/.openclaw` symlink
- **No same-day data** for audience endpoint — always use prior dates
- Permission set 176 + 开放能力 toggle must be ON in 视频号助手

### `scripts/xp_scraper.js` — 选品广场 scraper
- **Auth file:** `config/xp_cookies.json` (refresh via `--save-cookies "<cookie string>"`)
- **Two search modes:**
  - `--search <keyword>` → API-level search (`ecSearchSelectionSpuItems`) — matches website search box behavior
  - `--keyword <word>` → client-side filter on the listing endpoint (name + shop only)
- **Always use `--search`** for keyword queries; client-side filter is for fine-grained post-processing
- Rate limit: 500ms between pages (built-in)
- Output: JSON → stdout, progress/errors → stderr (pipe-safe)

## File Conventions

| Purpose | Location |
|---|---|
| Final deliverables (CSV, reports) | `media/outbound/` |
| Intermediate working files (raw JSON, scratch) | `temp_data/<YYYY-MM-DD>_<slug>/` |
| Secrets / API keys | `config/*.json` (gitignored) |
| Skill references | `skills/<name>/references/` |

**CSV format for 选品 tasks:** UTF-8 with BOM, columns include ID, name, price,
monthly sales, commission rate, commission ¥, shop, shop score.

## Model Setup

- **Default primary:** `deepseek/deepseek-v4-pro`
- **Session overrides:** use `session_status` tool with `model:` param (e.g. `anthropic/claude-opus-4-7`)
- **Config edits:** only from TUI/webchat, never Discord — ask Tim first

## Known Gotchas

- **`exec` fails in subagents** — symlink issue at `/root/.openclaw`. Always run scripts from main session.
- **Token cache staleness** — `config/token_cache.json` auto-refreshes, but if a 7-day idle gap happens, the first call after may re-fetch.
- **Cookie expiry on xp_scraper** — symptom is `❌ API错误 code=...` or empty results. Refresh via DevTools Network tab → copy Cookie header → `--save-cookies`.
- **DeepSeek V3 aliases deprecate 2026-07-24** — `deepseek-chat` and `deepseek-reasoner` will stop working. Fallback chain currently still references `deepseek-chat`; needs to swap to V4 Flash before then.

## Channels

- **Webchat (TUI)** — primary direct interface; config changes allowed here
- **Discord** — Tim's server `1509119155419484231`, his user `803801186280538143`, allowlist policy

## Related

- [Agent workspace](/concepts/agent-workspace)
