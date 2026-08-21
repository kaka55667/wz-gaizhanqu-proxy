// Vercel Serverless Function: 获取单英雄4平台战力数据
// 调用流程: gaizhanqu.com -> bindCdkKey -> genLink -> linkQuery
// 数据是每天最新的（比 wzryqz.cn API 新很多）

const API_BASE = 'http://gaizhanqu.com/link'
const DEFAULT_CDK_KEY = '2089545659214012416'

// 平台映射：gaizhanqu 的 type 编号 -> 标准 platform 标识
const PLATFORMS = [
  { type: 0, key: 'aqq', name: '安卓QQ' },
  { type: 1, key: 'awx', name: '安卓微信' },
  { type: 2, key: 'iqq', name: '苹果QQ' },
  { type: 3, key: 'iwx', name: '苹果微信' }
]

// 复用 keepAlive 的 fetch，提高并发性能
const fetchOptions = {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Referer': 'http://gaizhanqu.com/link/wzyxAll'
  }
}

export default async function handler(req, res) {
  // 允许跨域（小程序不强制需要，但方便调试）
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') {
    return res.status(200).end()
  }

  const { name, key = DEFAULT_CDK_KEY } = req.query

  if (!name) {
    return res.status(400).json({
      code: 400,
      msg: '缺少英雄名参数 name，例如：/api/hero-all?name=廉颇'
    })
  }

  const startTime = Date.now()

  try {
    // 并发获取4平台数据（每平台内部3步串行：list → bind → gen → query）
    const results = await Promise.all(
      PLATFORMS.map(async (pf) => {
        try {
          return await fetchHeroPlatformData(name, pf, key)
        } catch (err) {
          console.error(`[${pf.key}] ${name} 获取失败:`, err.message)
          return null
        }
      })
    )

    // 整理为标准格式（与 fetcher.js transformDetailData 输出一致）
    const powerData = {}
    results.forEach((r, idx) => {
      if (r) {
        powerData[PLATFORMS[idx].key] = r
      }
    })

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(2)

    res.status(200).json({
      code: 200,
      msg: 'success',
      elapsed: `${elapsed}s`,
      data: powerData
    })
  } catch (err) {
    console.error('Hero-all error:', err)
    res.status(500).json({
      code: 500,
      msg: err.message
    })
  }
}

/**
 * 获取单英雄单平台的战力数据
 * 流程：list（找hcid） → bindCdkKey → genLink → linkQuery
 */
async function fetchHeroPlatformData(heroName, platform, cdkKey) {
  // Step 1: 获取英雄列表，找到 hcid
  const listUrl = `${API_BASE}/api/hero/capacity/list?category=1&type=${platform.type}&heroName=${encodeURIComponent(heroName)}&page=1&limit=10`
  const listResp = await fetch(listUrl, fetchOptions)
  const listData = await listResp.json()

  if (!listData.data || !listData.data.list || listData.data.list.length === 0) {
    throw new Error(`未找到英雄: ${heroName} (platform ${platform.key})`)
  }

  const hero = listData.data.list[0]
  const hcid = hero.id

  // Step 2: bindCdkKey 绑定 CDK 和英雄
  const bindUrl = `${API_BASE}/api/hero/capacity/bindCdkKey?hcid=${hcid}&cdkKey=${cdkKey}`
  await fetch(bindUrl, fetchOptions)

  // Step 3: genLink 生成临时 key
  const genUrl = `${API_BASE}/api/hero/capacity/genLink?hcid=${hcid}&cdkId=${cdkKey}&expireTime=24`
  const genResp = await fetch(genUrl, fetchOptions)
  const genData = await genResp.json()

  if (!genData.data || !genData.data.key) {
    throw new Error(`生成临时key失败: ${heroName} (${platform.key})`)
  }

  const tempKey = genData.data.key

  // Step 4: linkQuery 获取战力数据
  const queryUrl = `${API_BASE}/api/hero/capacity/linkQuery?key=${tempKey}`
  const queryResp = await fetch(queryUrl, fetchOptions)
  const queryData = await queryResp.json()

  if (!queryData.data || !queryData.data.dataInfo) {
    throw new Error(`获取战力数据失败: ${heroName} (${platform.key})`)
  }

  const info = queryData.data.dataInfo

  // 转换为小程序期望的格式
  const provinceList = info.area_type_0 || []
  const cityList = info.area_type_1 || []
  const countyList = info.area_type_2 || []

  // 排序并构建 list（按 value 升序，最低分排第一）
  const buildLevel = (rawList) => {
    if (!rawList || rawList.length === 0) {
      return { list: [], min: 0, max: 0 }
    }
    const sorted = [...rawList].sort((a, b) => a.value - b.value)
    return {
      list: sorted.map((item, idx) => ({
        rank: idx + 1,
        loc: `${item.provinceName}${item.cityName ? '/' + item.cityName : ''}${item.countyName ? '/' + item.countyName : ''}`,
        score: item.value,
        // 保留原始分区信息（便于前端展示）
        provinceName: item.provinceName,
        cityName: item.cityName || '',
        countyName: item.countyName || ''
      })),
      min: sorted[0].value,
      max: sorted[sorted.length - 1].value
    }
  }

  const province = buildLevel(provinceList)
  const city = buildLevel(cityList)
  const county = buildLevel(countyList)

  return {
    heroId: parseInt(hero.heroId) || 0,
    heroName: hero.heroName,
    avatar: hero.heroPortraitUrl || `https://game.gtimg.cn/images/yxzj/img201606/heroimg/${hero.heroId}/${hero.heroId}.jpg`,
    platform: platform.key,
    updateTime: new Date().toISOString().split('T')[0],
    power: {
      province: { list: province.list, min: province.min, max: province.max },
      city: { list: city.list, min: city.min, max: city.max },
      county: { list: county.list, min: county.min, max: county.max }
    },
    top10: 0,        // gaizhanqu 不返回国标门槛，用 0 占位
    top100: 0
  }
}
