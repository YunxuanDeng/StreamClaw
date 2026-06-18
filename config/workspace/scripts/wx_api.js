/**
 * wx_api.js — 视频号罗盘达人版 API client
 * Usage: node wx_api.js <command> [options]
 *
 * Commands:
 *   token                          — fetch & print access token status (masked)
 *   overview <YYYYMMDD>            — get e-commerce overview for a date
 *   product-list <YYYYMMDD>        — get product list for a date
 *   product-data <YYYYMMDD>        — get product performance data for a date
 *   audience <YYYYMMDD> <type>     — get audience profile (type 1-6)
 */

const fs = require('fs');
const path = require('path');

// ─── Credentials ────────────────────────────────────────────────────────────
const secretsPath = path.resolve(__dirname, '../config/secrets.json');
if (!fs.existsSync(secretsPath)) {
  console.error('❌ config/secrets.json not found');
  process.exit(1);
}
const { app_id, app_secret } = JSON.parse(fs.readFileSync(secretsPath, 'utf8')).wechat_channels;

// ─── Token cache ─────────────────────────────────────────────────────────────
const tokenCachePath = path.resolve(__dirname, '../config/token_cache.json');

function loadCachedToken() {
  try {
    if (fs.existsSync(tokenCachePath)) {
      const cache = JSON.parse(fs.readFileSync(tokenCachePath, 'utf8'));
      const age = Date.now() / 1000 - cache.fetched_at;
      if (age < 7000) return cache.access_token;
    }
  } catch {}
  return null;
}

function saveToken(token) {
  fs.writeFileSync(tokenCachePath, JSON.stringify({
    access_token: token,
    fetched_at: Math.floor(Date.now() / 1000)
  }, null, 2));
}

async function getAccessToken() {
  const cached = loadCachedToken();
  if (cached) return cached;

  const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${app_id}&secret=${app_secret}`;
  const res = await fetch(url);
  const json = await res.json();

  if (json.errcode) {
    throw new Error(`Token error ${json.errcode}: ${json.errmsg}`);
  }

  saveToken(json.access_token);
  return json.access_token;
}

// ─── API caller ───────────────────────────────────────────────────────────────
async function compassPost(endpoint, body) {
  const token = await getAccessToken();
  const url = `https://api.weixin.qq.com${endpoint}?access_token=${token}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  const json = await res.json();
  if (json.errcode && json.errcode !== 0) {
    throw new Error(`API error ${json.errcode}: ${json.errmsg}`);
  }
  return json;
}

// ─── Formatters ───────────────────────────────────────────────────────────────
function fen2yuan(fen) {
  return (fen / 100).toFixed(2);
}

function printOverview(data, ds) {
  console.log(`\n📊 电商概览 — ${ds}`);
  console.log('─'.repeat(40));
  console.log(`  总成交 GMV:      ¥${fen2yuan(data.pay_gmv)}`);
  console.log(`  直播成交:        ¥${fen2yuan(data.live_pay_gmv)}`);
  console.log(`  短视频成交:      ¥${fen2yuan(data.feed_pay_gmv)}`);
  console.log(`  橱窗成交:        ¥${fen2yuan(data.window_pay_gmv)}`);
  console.log(`  商品分享成交:    ¥${fen2yuan(data.product_pay_gmv)}`);
  console.log(`  其他渠道成交:    ¥${fen2yuan(data.other_pay_gmv)}`);
}

function printProductList(list, ds) {
  console.log(`\n🛒 带货商品列表 — ${ds}`);
  console.log('─'.repeat(60));
  if (!list || list.length === 0) {
    console.log('  (无数据)');
    return;
  }
  list.forEach((p, i) => {
    const d = p.data || {};
    console.log(`\n  [${i + 1}] ${p.title || '未知商品'} (ID: ${p.product_id})`);
    console.log(`      价格: ¥${(p.price / 100).toFixed(2)}`);
    console.log(`      成交 GMV:     ¥${fen2yuan(d.pay_gmv || 0)}`);
    console.log(`      成交订单:     ${d.pay_cnt || 0}  成交人数: ${d.pay_uv || 0}`);
    console.log(`      客单价:       ¥${fen2yuan(d.pay_gmv_per_uv || 0)}`);
    console.log(`      退款率:       ${((d.pay_refund_ratio || 0) * 100).toFixed(1)}%`);
    console.log(`      商品点击人数: ${d.product_click_uv || 0}`);
  });
}

function printAudience(fieldList, ds, type) {
  const typeNames = {
    1: '商品曝光用户', 2: '商品点击用户', 3: '购买用户',
    4: '首购用户', 5: '复购用户', 6: '直播观看用户'
  };
  console.log(`\n👥 带货人群数据 — ${ds} (${typeNames[type] || `type ${type}`})`);
  console.log('─'.repeat(50));
  if (!fieldList || fieldList.length === 0) {
    console.log('  (无数据)');
    return;
  }
  fieldList.forEach(field => {
    console.log(`\n  📌 ${field.field_name}`);
    (field.data_list || []).forEach(d => {
      console.log(`      ${d.dim_key}: ${d.dim_value}`);
    });
  });
}

// ─── CLI ──────────────────────────────────────────────────────────────────────
async function main() {
  const [,, cmd, arg1, arg2] = process.argv;

  try {
    switch (cmd) {
      case 'token': {
        const token = await getAccessToken();
        console.log(`✅ Access token OK (${token.slice(0, 8)}...${token.slice(-4)})`);
        break;
      }

      case 'overview': {
        if (!arg1) { console.error('Usage: node wx_api.js overview <YYYYMMDD>'); process.exit(1); }
        const res = await compassPost('/channels/ec/compass/finder/overall/get', { ds: arg1 });
        printOverview(res.data, arg1);
        break;
      }

      case 'product-list': {
        if (!arg1) { console.error('Usage: node wx_api.js product-list <YYYYMMDD>'); process.exit(1); }
        // Step 1: get catalog
        const listRes = await compassPost('/channels/ec/compass/finder/product/list/get', { ds: arg1 });
        const products = listRes.product_list || [];
        console.log(`\n🛒 带货商品列表 — ${arg1} (${products.length} 件商品，正在拉取销售数据...)`);
        // Step 2: fetch performance data per product (product_id required despite docs)
        const enriched = [];
        for (const p of products) {
          try {
            const dataRes = await compassPost('/channels/ec/compass/finder/product/data/get', {
              ds: arg1,
              product_id: p.product_id
            });
            enriched.push(dataRes.product_info || p);
          } catch {
            enriched.push(p);
          }
        }
        printProductList(enriched, arg1);
        break;
      }

      case 'product-data': {
        if (!arg1 || !arg2) { console.error('Usage: node wx_api.js product-data <YYYYMMDD> <product_id>'); process.exit(1); }
        const res = await compassPost('/channels/ec/compass/finder/product/data/get', {
          ds: arg1,
          product_id: arg2
        });
        printProductList([res.product_info], arg1);
        break;
      }

      case 'audience': {
        if (!arg1 || !arg2) { console.error('Usage: node wx_api.js audience <YYYYMMDD> <type 1-6>'); process.exit(1); }
        const res = await compassPost('/channels/ec/compass/finder/sale/profile/data/get', {
          ds: arg1,
          type: parseInt(arg2, 10)
        });
        printAudience(res.data?.field_list, arg1, parseInt(arg2, 10));
        break;
      }

      default:
        console.log(`
视频号 Compass API Client
─────────────────────────
  node wx_api.js token
  node wx_api.js overview <YYYYMMDD>
  node wx_api.js product-list <YYYYMMDD>
  node wx_api.js product-data <YYYYMMDD>
  node wx_api.js audience <YYYYMMDD> <type 1-6>

Audience types: 1=曝光 2=点击 3=购买 4=首购 5=复购 6=直播观看
        `);
    }
  } catch (err) {
    console.error(`❌ ${err.message}`);
    process.exit(1);
  }
}

main();
