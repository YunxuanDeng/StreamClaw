---
name: wx-channels-api
description: Fetch and scrape 视频号 (WeChat Channels) performance data via API. Use when Tim wants to pull livestream or video stats programmatically — e.g. viewership, engagement, sales metrics — instead of uploading manual exports.
---

# 视频号罗盘达人版 API (Compass Creator API)

⚠️ **SECURITY RULE: NEVER print, log, echo, or share `app_id` or `app_secret` values. Load them only at runtime from `config/secrets.json`. Never include them in output, reports, or code comments.**

---

## Overview

This skill covers the **视频号助手罗盘达人版** (Channels Compass Creator) API suite. It provides programmatic access to e-commerce performance data for the channel — including GMV, product sales, audience profiles, and more.

- **Base URL:** `https://api.weixin.qq.com`
- **Protocol:** HTTPS only; all calls must be server-side (never from frontend/browser)
- **Auth:** Bearer `access_token` passed as a query string parameter
- **Applicable account type:** 视频号助手 accounts only
- **Permission set ID:** 176 (required for all Compass endpoints)
- **Docs:** https://developers.weixin.qq.com/doc/channels/api/channels/compass/

---

## Step 1 — Get Access Token

All API calls require a valid `access_token`. Tokens expire after **7200 seconds (2 hours)** and must be cached.

### Endpoint
```
GET https://api.weixin.qq.com/cgi-bin/token
  ?grant_type=client_credential
  &appid=<APP_ID>
  &secret=<APP_SECRET>
```

### Load credentials from config (never hardcode)
```js
const secrets = JSON.parse(fs.readFileSync('config/secrets.json', 'utf8'));
const { app_id, app_secret } = secrets.wechat_channels;
```

### Response
```json
{
  "access_token": "ACCESS_TOKEN_STRING",
  "expires_in": 7200
}
```

### Caching strategy
- Cache token in memory or a temp file (e.g., `config/token_cache.json`)
- Record `fetched_at` timestamp; refresh when `now - fetched_at > 7000s`
- **Do not request a new token on every API call** — WeChat rate-limits token refreshes

### Error response
```json
{ "errcode": 40013, "errmsg": "invalid appid" }
```

---

## Step 2 — Enable API Permission

Before calling Compass endpoints, ensure the **开放能力** switch is enabled:
> 视频号助手 → 开放能力 → 开放场景 → toggle ON

Error `48001` means this switch is off.

---

## Compass API Endpoints

All Compass endpoints:
- **Method:** POST
- **Content-Type:** `application/json`
- **Auth:** `?access_token=<TOKEN>` appended to URL
- **Request body:** JSON with at minimum `ds` (date string `YYYYMMDD`)
- **No cloud-call support** — server-side only

---

### 1. 获取电商概览数据 — E-commerce Overview

**Endpoint:**
```
POST https://api.weixin.qq.com/channels/ec/compass/finder/overall/get?access_token=TOKEN
```

**Request body:**
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| ds | string | ✅ | 日期，格式 YYYYMMDD（如 `20240520`） |

**Response — `data` object:**
| 字段 | 类型 | 说明 |
|------|------|------|
| pay_gmv | number | 总成交金额（单位：分） |
| live_pay_gmv | number | 直播成交金额（单位：分） |
| feed_pay_gmv | number | 短视频成交金额（单位：分） |
| window_pay_gmv | number | 橱窗成交金额（单位：分） |
| product_pay_gmv | number | 商品分享支付金额（单位：分） |
| other_pay_gmv | number | 其他渠道成交金额（单位：分） |

> 💡 金额单位均为**分**（÷100 得元）

**Example call (Node.js):**
```js
const res = await fetch(
  `https://api.weixin.qq.com/channels/ec/compass/finder/overall/get?access_token=${token}`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ds: '20240520' })
  }
);
const data = await res.json();
// data.pay_gmv / 100 → GMV in yuan
```

---

### 2. 获取带货商品数据 — Product Performance Data

**Endpoint:**
```
POST https://api.weixin.qq.com/channels/ec/compass/finder/product/data/get?access_token=TOKEN
```

**Request body:**
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| ds | string | ✅ | 日期，格式 YYYYMMDD |

**Response — `product_info` object:**

*Product metadata:*
| 字段 | 类型 | 说明 |
|------|------|------|
| product_id | number | 商品 ID |
| head_img_url | string | 商品头图 URL |
| title | string | 商品标题 |
| price | number | 商品价格 |
| first_category_id | number | 一级类目 ID |
| second_category_id | number | 二级类目 ID |
| third_category_id | number | 三级类目 ID |

*Performance data (`product_info.data`):*
| 字段 | 类型 | 说明 |
|------|------|------|
| pay_gmv | number | 成交金额 |
| create_gmv | number | 下单金额（分） |
| create_cnt | number | 下单订单数 |
| create_uv | number | 下单人数 |
| create_product_cnt | number | 下单件数 |
| pay_cnt | number | 成交订单数 |
| pay_uv | number | 成交人数 |
| pay_product_cnt | number | 成交件数 |
| pure_pay_gmv | number | 成交金额（剔除退款）（分） |
| pay_gmv_per_uv | number | 成交客单价（分） |
| actual_commission | number | 实际结算金额（分） |
| predict_commission | number | 预估佣金金额（分） |
| product_click_uv | number | 商品点击人数 |
| product_click_cnt | number | 商品点击次数 |
| pay_refund_gmv | number | 成交退款金额 |
| pay_refund_uv | number | 成交退款人数 |
| pay_refund_ratio | number | 成交退款率 |
| pay_refund_after_send_ratio | number | 发货后成交退款率 |
| pay_refund_cnt | number | 成交退款订单数 |
| pay_refund_product_cnt | number | 成交退款件数 |
| pay_refund_before_send_ratio | number | 发货前成交退款率 |
| refund_gmv | number | 退款金额（分） |
| refund_product_cnt | number | 退款件数 |
| refund_cnt | number | 退款订单数 |
| refund_uv | number | 退款人数 |

---

### 3. 获取带货商品列表 — Product List

**Endpoint:**
```
POST https://api.weixin.qq.com/channels/ec/compass/finder/product/list/get?access_token=TOKEN
```

**Request body:**
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| ds | string | ✅ | 日期，格式 YYYYMMDD |

**Response — `product_list` (array):**

Each item in the array has the same structure as `product_info` in endpoint #2 above (metadata + `data` performance object). Use this endpoint to iterate over all products sold on a given day.

> 💡 Difference from #2: this returns an **array** of all products, while #2 returns data for a single product.

---

### 4. 获取带货人群数据 — Audience Profile Data

**Endpoint:**
```
POST https://api.weixin.qq.com/channels/ec/compass/finder/sale/profile/data/get?access_token=TOKEN
```

> ⚠️ **仅历史数据** — no same-day data available

**Request body:**
| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| ds | string | ✅ | 日期，格式 YYYYMMDD |
| type | number | ✅ | 用户类型（见下表） |

**User type (`type`) enum:**
| 值 | 描述 |
|----|------|
| 1 | 商品曝光用户 |
| 2 | 商品点击用户 |
| 3 | 购买用户 |
| 4 | 首购用户 |
| 5 | 复购用户 |
| 6 | 直播观看用户 |

**Response — `data.field_list` (array):**
```
field_list[]:
  field_name  (string)  — 维度类别名 (e.g. 性别, 年龄, 地域)
  data_list[]:
    dim_key    (string)  — 维度指标名
    dim_value  (number)  — 维度指标值
```

---

## Error Codes

| 错误码 | 描述 | 解决方案 |
|--------|------|----------|
| 0 | 成功 | — |
| 48001 | 接口权限未开启 | 视频号助手 → 开放能力 → 开放场景 开关打开 |
| 10021069 | 请求参数日期格式有误 | 确保 `ds` 格式为 `YYYYMMDD` |
| 40013 | invalid appid | 检查 app_id 是否正确 |
| 40001 | invalid credential / access_token expired | 刷新 access_token |
| 45009 | reach max api daily quota | Token 请求超限，等待次日 |

For other error codes: https://developers.weixin.qq.com/doc/oplatform/developers/errCode/

---

## Utility: Reusable Node.js Snippet

```js
const fs = require('fs');

// Load credentials — never hardcode or log these
const { app_id, app_secret } = JSON.parse(
  fs.readFileSync('config/secrets.json', 'utf8')
).wechat_channels;

let cachedToken = null;
let tokenFetchedAt = 0;

async function getAccessToken() {
  if (cachedToken && (Date.now() / 1000 - tokenFetchedAt) < 7000) {
    return cachedToken;
  }
  const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${app_id}&secret=${app_secret}`;
  const res = await fetch(url);
  const json = await res.json();
  if (json.errcode) throw new Error(`Token error: ${json.errcode} ${json.errmsg}`);
  cachedToken = json.access_token;
  tokenFetchedAt = Date.now() / 1000;
  return cachedToken;
}

async function compassRequest(path, body) {
  const token = await getAccessToken();
  const res = await fetch(
    `https://api.weixin.qq.com${path}?access_token=${token}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }
  );
  const json = await res.json();
  if (json.errcode && json.errcode !== 0) {
    throw new Error(`API error ${json.errcode}: ${json.errmsg}`);
  }
  return json;
}

// Usage examples:
// const overview  = await compassRequest('/channels/ec/compass/finder/overall/get', { ds: '20240520' });
// const prodList  = await compassRequest('/channels/ec/compass/finder/product/list/get', { ds: '20240520' });
// const prodData  = await compassRequest('/channels/ec/compass/finder/product/data/get', { ds: '20240520' });
// const audience  = await compassRequest('/channels/ec/compass/finder/sale/profile/data/get', { ds: '20240520', type: 3 });
```

---

## Integration with `livestream-report` Skill

After fetching data via this skill, pipe it into the `livestream-report` skill:
- `overall/get` → 带货数据 section (GMV breakdown by channel)
- `product/list/get` → top products, conversion, refund rates
- `sale/profile/data/get` (type 3 & 6) → 观众行为 + 人群 sections

---

## Setup Checklist

- [x] App ID & App Secret in `config/secrets.json`
- [ ] 开放能力 switch enabled in 视频号助手
- [ ] Permission set 176 authorized
- [ ] Access token fetch tested
- [ ] At least one Compass endpoint returning data
