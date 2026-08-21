# Vercel 代理 - gaizhanqu.com 战力查询

## 部署步骤

### 1. 推送到 GitHub

```bash
cd vercel-gaizhanqu-proxy
git init
git add .
git commit -m "init: gaizhanqu proxy"
git remote add origin https://github.com/你的用户名/wz-gaizhanqu-proxy.git
git push -u origin main
```

### 2. 在 Vercel 部署

1. 打开 https://vercel.com/new
2. 选择刚才推送的仓库 → Import
3. Framework 选 Other
4. 其他保持默认 → Deploy
5. 拿到域名，例如：`https://wz-gaizhanqu-proxy-xxx.vercel.app`

### 3. 测试 API

浏览器访问：
```
https://你的域名/api/health
https://你的域名/api/hero-all?name=廉颇
```

### 4. 配置小程序

打开 `utils/fetcher.js`，找到 `VERCEL_PROXY_URL` 改成你的域名：

```javascript
const VERCEL_PROXY_URL = 'https://wz-gaizhanqu-proxy-xxx.vercel.app'
```

### 5. 添加微信白名单

登录 mp.weixin.qq.com → 开发管理 → 服务器域名 → 添加 request 合法域名：
```
https://wz-gaizhanqu-proxy-xxx.vercel.app
```

## API 文档

### GET /api/health
健康检查

### GET /api/hero-all?name=英雄名
获取单英雄4平台战力数据

**参数：**
- `name`（必填）：英雄中文名，如 `廉颇`
- `key`（可选）：CDK key，默认 `2089545659214012416`

**返回数据格式：**

```json
{
  "code": 200,
  "msg": "success",
  "elapsed": "3.21s",
  "data": {
    "aqq": {
      "heroId": 105,
      "heroName": "廉颇",
      "avatar": "https://...",
      "platform": "aqq",
      "updateTime": "2026-08-21",
      "power": {
        "province": {
          "list": [{"rank":1, "loc":"中国香港", "score":9536, ...}],
          "min": 9536,
          "max": 12345
        },
        "city": { "list": [...], "min": 0, "max": 0 },
        "county": { "list": [...], "min": 0, "max": 0 }
      },
      "top10": 0,
      "top100": 0
    },
    "awx": { ... },
    "iqq": { ... },
    "iwx": { ... }
  }
}
```

## 工作原理

```
小程序 wx.request → Vercel HTTPS API → gaizhanqu.com HTTP API
                                            │
                                            ├─ /api/hero/capacity/list       (找英雄hcid)
                                            ├─ /api/hero/capacity/bindCdkKey (绑定CDK)
                                            ├─ /api/hero/capacity/genLink    (生成临时key)
                                            └─ /api/hero/capacity/linkQuery  (查战力)
```

Vercel 函数把3步流程封装成一个 HTTPS 接口，小程序只需调1次。
