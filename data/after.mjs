// This module is imported only when a review is revealed.
export const annualReport = Object.freeze({
  id: 'C',
  title: '同花顺 · 2025 年度报告',
  published: '2026-03-10',
  url: 'https://static.cninfo.com.cn/finalpage/2026-03-10/1225002186.PDF#page=17',
  detail: '巨潮资讯 · 第 17 页，营业收入构成。2025 年营业收入合计 6,028,985,966.48 元，同比 +44.00%。',
  period: '2025-FY',
  value: 6028985966.48,
  quality: 'verified',
})

export const laterBars = Object.freeze([
  Object.freeze({ day: '2026-03-09', stock: 316.77, index: 4615.46 }),
  Object.freeze({ day: '2026-03-10', stock: 321.01, index: 4674.76 }),
  Object.freeze({ day: '2026-03-11', stock: 324.64, index: 4704.5 }),
])

// Sohu daily history, hq[][5] and hq[][6]. These are not intraday quotes.
export const priceRanges = Object.freeze({
  '2026-03-06': Object.freeze([309.31, 324.19]),
  '2026-03-09': Object.freeze([307.0, 318.8]),
})
