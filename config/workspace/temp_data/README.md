# temp_data/ — Intermediate Working Files

Scratch space for 选品 (and other) tasks. **Not for final deliverables.**

## Convention

One subfolder per task, named `YYYY-MM-DD_<slug>`:

```
temp_data/
├── 2026-06-18_jb-picks/        ← 姜波 product picks
│   ├── raw_page_01.json        ← raw API responses
│   ├── raw_page_02.json
│   └── filtered.json           ← intermediate processing
└── 2026-06-18_yn-dibiao/       ← 云南地标 search
    └── raw_search.json
```

## Rules

1. **Final outputs go elsewhere** — CSVs land in `media/outbound/`, never here
2. **Date-prefix every subfolder** — makes stale tasks obvious at `ls` glance
3. **Self-contained per task** — easy to `rm -rf` one folder when done
4. **7-day TTL** — anything older than 7 days is fair game to delete during housekeeping
5. **No naked files at root** — always nest inside a task subfolder

## Housekeeping

During heartbeats or when Tim asks for cleanup, sweep folders older than 7 days:

```bash
find temp_data/ -maxdepth 1 -type d -mtime +7 -not -name "temp_data" -exec ls -ld {} \;
# Review, then delete confirmed stale ones
```
