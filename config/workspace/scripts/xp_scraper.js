#!/usr/bin/env node
/**
 * 选品广场 Scraper
 * 抓取微信小店选品广场商品，支持标签/关键词/分类过滤，输出 JSON 或 CSV
 *
 * 用法:
 *   node scripts/xp_scraper.js [options]
 *
 * 选项:
 *   --tag <名称>         品牌标签过滤，例如: 品牌好物, 618活动
 *   --benefit <名称>     服务标签过滤，例如: 限免服务费
 *   --search <词>        API级关键词搜索（服务端过滤，与网站搜索框一致）
 *   --keyword <词>       商品名关键词过滤（逗号分隔多个，OR 逻辑）
 *   --exclude <词>       排除词（逗号分隔多个）
 *   --category <id>      按分类ID过滤
 *   --limit <n>          每页数量（默认30，最大50）
 *   --pages <n>          最多抓取页数（默认15）
 *   --top <n>            取结果前N条（按月销量排序，默认不限）
 *   --sort <type>        排序: 0=默认 1=月销量↓ 2=佣金率↓ 3=价格↓（默认1）
 *   --output <file>      输出文件路径（.json 或 .csv，默认打印 JSON 到 stdout）
 *   --cookies <file>     cookie 文件路径（默认 config/xp_cookies.json）
 *   --save-cookies <str> 保存 cookie 字符串到文件
 */

const https = require('https');
const fs    = require('fs');
const path  = require('path');

const BASE_URL = 'https://store.weixin.qq.com/shop-faas/mmeckolpoolnode/ecListSelectionSpuItems?token=&lang=zh_CN';

// ── CLI args ──────────────────────────────────────────────────────────────────
const args    = process.argv.slice(2);
const getArg  = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const hasArg  = (flag) => args.includes(flag);

const SEARCH_QUERY   = getArg('--search');        // server-side search keyword
const TAG_FILTER     = getArg('--tag');
const BENEFIT_FILTER = getArg('--benefit');
const KEYWORD_RAW    = getArg('--keyword');
const EXCLUDE_RAW    = getArg('--exclude');
const CATEGORY_ID    = getArg('--category');
const LIMIT          = Math.min(parseInt(getArg('--limit')  || '30'), 50);
const MAX_PAGES      = parseInt(getArg('--pages') || '15');
const TOP_N          = getArg('--top') ? parseInt(getArg('--top')) : null;
const SORT_TYPE      = parseInt(getArg('--sort')  || '1');   // default: monthly sales desc
const SORT_ORDER     = 0;                                     // always descending
const OUTPUT_FILE    = getArg('--output');
const COOKIES_FILE   = getArg('--cookies') || path.join(__dirname, '../config/xp_cookies.json');

const KEYWORDS = KEYWORD_RAW ? KEYWORD_RAW.split(',').map(s => s.trim()).filter(Boolean) : [];
const EXCLUDES = EXCLUDE_RAW ? EXCLUDE_RAW.split(',').map(s => s.trim()).filter(Boolean) : [];

// ── Cookie management ─────────────────────────────────────────────────────────
if (hasArg('--save-cookies')) {
  const raw = args[args.indexOf('--save-cookies') + 1];
  const parsed = {};
  raw.split(';').forEach(part => {
    const eq = part.indexOf('=');
    if (eq > 0) parsed[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
  });
  fs.mkdirSync(path.dirname(COOKIES_FILE), { recursive: true });
  fs.writeFileSync(COOKIES_FILE, JSON.stringify(parsed, null, 2));
  console.log(`✅ Cookies 已保存 → ${COOKIES_FILE}`);
  console.log('字段:', Object.keys(parsed).join(', '));
  process.exit(0);
}

function loadCookies() {
  if (!fs.existsSync(COOKIES_FILE)) {
    console.error(`❌ Cookie 文件不存在: ${COOKIES_FILE}`);
    console.error('请先运行: node scripts/xp_scraper.js --save-cookies "<cookie_string>"');
    process.exit(1);
  }
  const data = JSON.parse(fs.readFileSync(COOKIES_FILE, 'utf8'));
  return typeof data === 'string'
    ? data
    : Object.entries(data).map(([k, v]) => `${k}=${v}`).join('; ');
}

// ── HTTP ──────────────────────────────────────────────────────────────────────
function post(headers, body, pathOverride) {
  return new Promise((resolve, reject) => {
    const s = JSON.stringify(body);
    const req = https.request({
      hostname: 'store.weixin.qq.com',
      path: pathOverride || '/shop-faas/mmeckolpoolnode/ecListSelectionSpuItems?token=&lang=zh_CN',
      method: 'POST',
      headers: { ...headers, 'Content-Length': Buffer.byteLength(s) },
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString())); }
        catch (e) { reject(new Error('JSON parse error: ' + Buffer.concat(chunks).toString().slice(0, 200))); }
      });
    });
    req.on('error', reject);
    req.write(s);
    req.end();
  });
}

// ── Filtering ─────────────────────────────────────────────────────────────────
function matchesFilters(item) {
  const name = item.spu?.name || '';
  const shop = item.shop?.name || '';
  const text = name + ' ' + shop;

  if (TAG_FILTER && !(item.brand?.flags || []).some(f => f.name === TAG_FILTER))
    return false;
  if (BENEFIT_FILTER && !(item.spu?.benefits || []).some(b => b.name === BENEFIT_FILTER))
    return false;
  if (KEYWORDS.length && !KEYWORDS.some(kw => text.includes(kw)))
    return false;
  if (EXCLUDES.length && EXCLUDES.some(kw => text.includes(kw)))
    return false;

  return true;
}

// ── Category inference ────────────────────────────────────────────────────────
// Lessons: order matters; check specific before broad; never do a post-process
// regex pass on already-written CSV.
function inferCategory(name) {
  if (/益生菌|乳酸菌|双歧杆菌|嗜酸乳杆菌/.test(name))       return '益生菌/保健品';
  if (/膳食纤维/.test(name))                                  return '膳食纤维';
  if (/燕麦|麦片|全麦|麦麸/.test(name))                       return '燕麦/谷物';
  if (/五黑|黑芝麻糊|代餐粉/.test(name))                      return '五黑/代餐粉';
  if (/山药|薏米|薏仁|芡实|荞麦|苦荞|糙米|杂粮|粗粮|五谷|红豆薏米/.test(name)) return '杂粮/滋补';
  if (/五指毛桃|茯苓|薏湿茶|养生茶/.test(name))               return '养生茶/汤料';
  if (/酸奶|发酵乳|乳酸菌饮/.test(name))                      return '乳制品';
  if (/豆浆|豆粉|大豆|黑豆/.test(name))                       return '豆制品';
  if (/坚果/.test(name))                                      return '坚果';
  if (/肠道|肠胃|胃肠|通便|润肠/.test(name))                  return '肠胃健康';
  if (/柚子汁|梨膏|饮料|苏打水|果汁|山楂汁/.test(name))       return '饮料冲调';
  if (/玉米|糯米|汤圆|手抓饼|灌饼|意面|小笼包|馅饼|奶酪饼|肠仔包|饼皮|饼饼酱/.test(name)) return '面点烘焙';
  if (/鸡翅|鸡腿|牛肉|肥牛|鱼排|牛仔骨/.test(name))          return '肉类/速食';
  if (/湿巾|纸巾|洗洁精|香皂|洗衣|抹布/.test(name))           return '个护清洁';
  if (/T恤|衬衫|上衣|裙|裤(?!带面)/.test(name))              return '服装';
  if (/包(?!子|括|装|含)|袋(?!装|泡)/.test(name))            return '箱包';
  return '其他';
}

// ── CSV helpers ───────────────────────────────────────────────────────────────
// Rules:
//   1. Always write UTF-8 BOM as first bytes — never add it separately afterwards
//   2. Build each row atomically from source data — never re-parse an existing CSV
//   3. Only quote fields that may contain commas/quotes/newlines
//   4. Numeric fields (price, sales, scores) are written bare — no quotes
//   5. Use \r\n line endings for Windows Excel

function q(v) {
  // Quote a string field: wrap in "", escape internal " as ""
  return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
}

const CSV_HEADER = [
  '序号', '商品名称', '商家名称', '品类',
  '售价(元)', '月销量', '累计销量',
  '佣金率', '佣金(元)',
  '商品评分', '店铺综合分',
  '保障服务', '标签', '商品ID', '商品链接',
].join(',');

function itemToCsvRow(item, idx) {
  const spu    = item.spu;
  const prom   = item.promote?.commission || {};
  const shop   = item.shop || {};
  const rating = shop.detailedSellerRating || {};
  const tags   = [
    ...(item.brand?.flags  || []).map(f => f.name),
    ...(spu.benefits       || []).map(b => b.name),
  ].join(' ') || '—';

  return [
    idx + 1,                                                          // 序号     — number
    q(spu.name),                                                      // 商品名称 — quoted
    q(shop.name || ''),                                               // 商家名称 — quoted
    q(inferCategory(spu.name)),                                       // 品类     — quoted
    (spu.price?.sellingPrice / 100).toFixed(2),                      // 售价     — number
    spu.sales?.monthlySales    ?? 0,                                  // 月销量   — number
    spu.sales?.cumulativeSales ?? 0,                                  // 累计销量 — number
    (prom.commissionRate / 10000).toFixed(1) + '%',                  // 佣金率
    (prom.commission / 100).toFixed(2),                              // 佣金     — number
    rating.detailedSpuRating?.score
      ? (rating.detailedSpuRating.score / 100).toFixed(2) : '',      // 商品评分
    rating.detailedRating?.score
      ? (rating.detailedRating.score / 100).toFixed(2) : '',         // 店铺综合分
    q((spu.guaranteeShows || []).map(g => g.desc).join(' ')),        // 保障服务 — quoted
    q(tags),                                                          // 标签     — quoted
    spu.id,                                                           // 商品ID   — number
    q(`https://shop.weixin.qq.com/retail/goods?productId=${spu.id}`),// 链接     — quoted
  ].join(',');
}

function writeCsv(items, filePath) {
  const rows = [CSV_HEADER, ...items.map((item, i) => itemToCsvRow(item, i))];
  // BOM + CRLF line endings — written in one shot, never touched again
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, '\uFEFF' + rows.join('\r\n'), 'utf8');
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function scrape() {
  const cookieStr   = loadCookies();
  const talentMagic = cookieStr.match(/talent_magic=([^;]+)/)?.[1] || '';

  const headers = {
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en,zh-CN;q=0.9,zh;q=0.8',
    'Content-Type': 'application/json',
    'Cookie': cookieStr,
    'Referer': 'https://store.weixin.qq.com/talent/pool/home',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'potter-scene': 'talent',
    'talent_magic': talentMagic,
    'DNT': '1',
    'Origin': 'https://store.weixin.qq.com',
  };

  console.error('🔍 选品广场抓取');
  if (SEARCH_QUERY)   console.error(`  搜索词: ${SEARCH_QUERY} (API级)`);
  if (TAG_FILTER)     console.error(`  品牌标签: ${TAG_FILTER}`);
  if (BENEFIT_FILTER) console.error(`  服务标签: ${BENEFIT_FILTER}`);
  if (KEYWORDS.length) console.error(`  关键词: ${KEYWORDS.join(', ')}`);
  if (EXCLUDES.length) console.error(`  排除词: ${EXCLUDES.join(', ')}`);
  if (CATEGORY_ID)    console.error(`  分类ID: ${CATEGORY_ID}`);
  console.error(`  每页${LIMIT}条 | 最多${MAX_PAGES}页 | 排序type=${SORT_TYPE}`);
  console.error('');

  const matched = [];
  const seenIds = new Set();
  
  // Use search endpoint when --search is provided
  const useSearch = !!SEARCH_QUERY;
  const apiPath = useSearch
    ? '/shop-faas/mmeckolpoolnode/ecSearchSelectionSpuItems?token=&lang=zh_CN'
    : null;  // null => use default

  let pageContext = null;
  let page = useSearch ? 1 : 0;  // search API uses 1-based pageNum
  let prevPageSpus = null;
  const sessionId = Date.now().toString();

  while (page <= MAX_PAGES) {
    const body = useSearch
      ? { keyword: SEARCH_QUERY, pageSize: LIMIT, pageNum: page }
      : {
          filter: {
            spuFilter: { monthlySalesRange: null, goodEvaluationRatioRange: null, shopScoreRange: null },
            spuSort: { sortOrder: SORT_ORDER, sortType: SORT_TYPE },
            category: CATEGORY_ID ? { id: CATEGORY_ID } : null,
          },
          pageContext: { pageContext, limit: LIMIT },
          requestContext: {
            sessionId,
            requestId: (Date.now() + page).toString(),
            parentSearchId: null,
            displayedSpus: prevPageSpus,
          },
        };

    let data;
    try {
      data = await post(headers, body, apiPath);
    } catch (e) {
      console.error(`❌ 请求失败 (第${page}页): ${e.message}`);
      break;
    }

    if (data.code !== 0) {
      console.error(`❌ API错误 code=${data.code}:`, JSON.stringify(data).slice(0, 200));
      break;
    }

    const items = data.spuItems || [];
    if (!items.length) break;

    // BUGFIX: accumulate ALL items ever seen — only for list mode (not search)
    if (!useSearch) {
      prevPageSpus = [...(prevPageSpus || []), ...items.map(i => ({ spuId: i.spu.id }))];
      if (prevPageSpus.length > 2000) prevPageSpus = prevPageSpus.slice(-2000);
    }

    const currentPage = useSearch ? page : page + 1;  // display page number
    
    let hitCount = 0;
    for (const item of items) {
      if (seenIds.has(item.spu.id)) continue;
      seenIds.add(item.spu.id);
      if (matchesFilters(item)) {
        matched.push(item);
        hitCount++;
      }
    }

    const resp    = data.pageContextResp;
    const hasNext = resp?.hasNext;
    pageContext   = resp?.pageContext || null;
    page++;

    console.error(`  第${currentPage}页: ${items.length}条 | 命中${hitCount}条 | 累计: ${matched.length}条 | ${hasNext ? '有下一页' : '末页'}`);

    if (!hasNext || !pageContext) break;
    await new Promise(r => setTimeout(r, 400));
  }

  // Sort by monthly sales desc (skip for search mode — results come in relevance order)
  if (!useSearch) {
    matched.sort((a, b) => (b.spu.sales?.monthlySales || 0) - (a.spu.sales?.monthlySales || 0));
  }
  const results = TOP_N ? matched.slice(0, TOP_N) : matched;

  console.error(`\n✅ 完成 — 共 ${results.length} 条${TOP_N ? ` (取前${TOP_N})` : ''}\n`);

  if (!OUTPUT_FILE) {
    // stdout: JSON
    console.log(JSON.stringify(results.map(i => ({
      id: i.spu.id,
      name: i.spu.name,
      price: (i.spu.price?.sellingPrice || 0) / 100,
      monthlySales: i.spu.sales?.monthlySales || 0,
      cumulativeSales: i.spu.sales?.cumulativeSales || 0,
      stock: i.spu.stock?.totalStock || 0,
      commissionRate: ((i.promote?.commission?.commissionRate || 0) / 10000).toFixed(1) + '%',
      commissionYuan: (i.promote?.commission?.commission || 0) / 100,
      shop: i.shop?.name || '',
      shopScore: (i.shop?.detailedSellerRating?.detailedRating?.score || 0) / 100,
      tags: [...(i.brand?.flags || []).map(f => f.name), ...(i.spu?.benefits || []).map(b => b.name)],
      guarantees: (i.spu.guaranteeShows || []).map(g => g.desc),
      category: inferCategory(i.spu.name),
    })), null, 2));
    return;
  }

  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });

  if (OUTPUT_FILE.endsWith('.csv')) {
    writeCsv(results, OUTPUT_FILE);
    console.error(`💾 CSV → ${OUTPUT_FILE}`);
  } else {
    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(results, null, 2));
    console.error(`💾 JSON → ${OUTPUT_FILE}`);
  }
}

scrape().catch(e => { console.error('Fatal:', e); process.exit(1); });
