---
name: xp-scraper
description: "Scrape 微信小店选品广场 (WeChat Store product pool) for product listings, sales, commission rates, and tags. Use when Tim wants to browse or filter available products to promote."
---

# 选品广场 Scraper

Scrapes WeChat Store's creator product pool (`store.weixin.qq.com`). Auth via browser cookies stored in `config/xp_cookies.json`.

## Script

```
node scripts/xp_scraper.js [options]
```

Run from workspace root: `/root/.openclaw/workspace`

## Two Modes — Critical Decision

The scraper has **two fundamentally different modes**. Picking the wrong one is the #1 cause of empty/wrong results.

### 🔍 Mode A: `--search` (server-side keyword search)
Uses endpoint `ecSearchSelectionSpuItems` — **identical to the website's search box**.
Searches the platform's full keyword index (name, brand, category, attributes, descriptions).

```bash
node scripts/xp_scraper.js --search 云南 --pages 3 --output ...
```

### 📑 Mode B: `--tag` / `--category` / no filter (browse + filter)
Uses endpoint `ecListSelectionSpuItems` — **the browse/listing view**.
Returns the same recommendation feed the website shows by default. Optional structured filters (`--tag`, `--category`) narrow it to known facets the platform exposes.

```bash
node scripts/xp_scraper.js --tag 品牌好物 --sort 1 --output ...
```

### 💡 Decision Rule

| User says … | Use mode |
|---|---|
| "品牌好物", "限免服务费", "618活动" — a known **platform tag** | `--tag` |
| "食品类", "美妆类" — a known **category** | `--category` |
| "云南地标", "云南特产", "营养充饱", or any concept that **isn't a tag/category** | `--search` |
| Tim names a specific keyword / region / theme / brand | `--search` |
| Browsing top sellers in general | no filter, just `--sort 1` |

**Heuristic**: if the request maps cleanly to a sidebar filter on the website, use `--tag`/`--category`. Otherwise, use `--search`. **When in doubt, prefer `--search`** — it has the broadest reach and matches what a human user would type into the search box.

**Why `--keyword` is NOT a substitute**: `--keyword` runs client-side, only matches the product name and shop name fields of items already returned by the browse endpoint. It will miss products where the keyword is in the description, brand, or category but not in the name. **Use `--keyword` only for fine-grained post-filtering on top of `--search` or `--tag` results.**

## Options

| Flag | Description | Default |
|------|-------------|---------|
| `--search <keyword>` | **Server-side keyword search** (recommended for specific queries) | none |
| `--tag <name>` | Filter by brand tag, e.g. `品牌好物`, `618活动` | none |
| `--benefit <name>` | Filter by service tag, e.g. `限免服务费` | none |
| `--keyword <word>` | **Client-side** filter on name+shop (use sparingly) | none |
| `--exclude <word>` | Exclude word(s) from results (comma-separated) | none |
| `--category <id>` | Filter by category ID | none |
| `--limit <n>` | Items per page (max 50) | 30 |
| `--pages <n>` | Max pages to fetch | 15 |
| `--top <n>` | Take top N results (sorted by monthly sales) | unlimited |
| `--sort <type>` | `0`=default `1`=月销量 `2`=佣金率 `3`=价格 | 1 |
| `--output <file>` | Save to file (`.json` or `.csv`; stdout if omitted) | stdout |
| `--cookies <file>` | Custom cookie file path | `config/xp_cookies.json` |

## Output Fields (per item)

- `id`, `name`, `shortName` — product identifiers
- `price` — selling price in CNY (yuan)
- `monthlySales`, `cumulativeSales` — sales volume
- `stock` — total stock remaining
- `commissionRate`, `commissionYuan` — base commission
- `boostCommissionRate` — boosted rate if available (null otherwise)
- `shop`, `shopScore`, `shopScorePercentile` — seller info
- `tags` — brand flags, e.g. `["品牌好物"]`
- `guarantees` — e.g. `["运费险", "先用后付"]`
- `image` — product image URL

## Common Usage

```bash
# Specific query — use server-side search
node scripts/xp_scraper.js --search 云南 --pages 5 --output media/outbound/yn_picks.csv

# Known platform tag — use browse + tag filter
node scripts/xp_scraper.js --tag 品牌好物 --sort 1 --pages 3 --output media/outbound/branded.csv

# Top sellers overall — no filter, sort by monthly sales
node scripts/xp_scraper.js --sort 1 --pages 3 --output media/outbound/top_sellers.csv

# Combined: search + post-filter exclusions
node scripts/xp_scraper.js --search 营养 --exclude 孩子,孕妇 --top 50 --output media/outbound/nutrition.csv
```

## Cookie Setup & Refresh

Cookies expire periodically. When scraper returns `❌ API错误 code=...` or empty results:

1. Open `store.weixin.qq.com/talent/pool/home` in browser (logged in as Tim)
2. Open DevTools → Network → any XHR request → copy `Cookie` header value
3. Save it:
```bash
node scripts/xp_scraper.js --save-cookies "<paste cookie string here>"
```
Saves parsed cookies to `config/xp_cookies.json`.

## Notes

- Progress/errors print to **stderr**; JSON output goes to **stdout** — safe to pipe or redirect
- 500ms rate limit between pages (built-in)
- Pagination uses cursor-based `pageContext` — do not skip pages
- `shopScorePercentile` is in basis points (÷100 = percentage above peers)
