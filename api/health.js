// Vercel Serverless Function: 健康检查
export default function handler(req, res) {
  res.status(200).json({
    code: 200,
    msg: 'ok',
    service: 'gaizhanqu-proxy',
    time: new Date().toISOString(),
    endpoints: [
      'GET /api/health - 健康检查',
      'GET /api/hero-all?name=廉颇 - 获取单英雄4平台战力数据'
    ]
  })
}
