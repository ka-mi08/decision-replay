// Only fields used in this historical example. A/B come from the publications
// available at decision time, never from next year's comparative columns.
export const baseReport = Object.freeze({
  id: 'A',
  title: '同花顺 · 2024 年度报告',
  published: '2025-02-25',
  url: 'https://static.cninfo.com.cn/finalpage/2025-02-25/1222627630.PDF#page=6',
  detail: '巨潮资讯 · 第 6 页，主要会计数据和财务指标。2024 年全年营业收入 4,186,794,650.06 元。',
  period: '2024-FY',
  value: 4186794650.06,
  quality: 'verified',
})

export const interimReport = Object.freeze({
  id: 'B',
  title: '同花顺 · 2025 年第三季度报告',
  published: '2025-10-23',
  url: 'https://static.cninfo.com.cn/finalpage/2025-10-23/1224724978.PDF#page=2',
  detail:
    '巨潮资讯 · 第 2 页，年初至报告期末营业收入 3,260,860,919.93 元，同比 +39.67%。当季同比 +56.72%，不可作为前三季累计增速。',
  period: '2025-YTD-Q3',
  value: 3260860919.93,
  yoy: 39.67,
  quality: 'verified',
})

// Only the second supported decision date can see the March 6 close.
export const earlierBars = Object.freeze([
  Object.freeze({ day: '2026-03-05', stock: 311.99, index: 4647.69 }),
  Object.freeze({ day: '2026-03-06', stock: 321.15, index: 4660.44 }),
])
