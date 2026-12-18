const glyph = {
  dashboard: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  minus: 'M5 12h14',
  trend: 'M3 18l6-6 4 4 8-10M15 6h6v6',
  pivot: 'M3 8h16l-4-4M21 16H5l4 4',
  eye: 'M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12 M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  flag: 'M5 21V4q3-2 7 0t7 0v10q-3 2-7 0t-7 0',
  note: 'M13 5H6q-2 0-2 2v12q0 2 2 2h12q2 0 2-2v-7M10 12l9-9 3 3-9 9-4 1z',
  book: 'M12 6C8 3 5 4 2 4v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3 0-6-1-10 2v14',
  plus: 'M12 4v16M4 12h16',
  shield: 'M12 2l8 3v6q0 7-8 11Q4 18 4 11V5z M8 12l3 3 5-6',
  pen: 'M15 5l4 4M4 15L17 2l5 5L9 20l-6 1z',
  clock: 'M12 3a9 9 0 1 1-.01 0M12 7v5l3 2',
  arrow: 'M4 12h16M14 6l6 6-6 6',
  back: 'M20 12H4m6 6-6-6 6-6',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  target: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l8-8M16 8V4l4-2v3h3l-3 3z',
  spark: 'M10 4c0 6 3 9 8 9-5 0-8 3-8 9 0-6-3-9-8-9 5 0 8-3 8-9zM19 2v6M16 5h6',
  ext: 'M14 3h7v7M21 3L10 14M10 5H4v15h15v-6',
  info: 'M12 3a9 9 0 1 1-.01 0M12 11v5m0-9v.5',
  x: 'M6 6l12 12M6 18L18 6',
  check: 'M4 12l5 5L20 6',
  chev: 'M9 6l6 6-6 6',
  file: 'M5 3h9l5 5v13H5zM14 3v5h5M9 12h6M9 16h4',
  bars: 'M4 20V9m6 11V4m6 16v-6m5 6V7',
  undo: 'M4 11a8 8 0 1 1 2 7M4 4v7h7',
  save: 'M6 3h12v18l-6-4-6 4z',
  trash: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  tune: 'M4 7h7m4 0h5M4 17h3m4 0h9M11 5h4v4h-4zM7 15h4v4H7z',
  table: 'M3 4h18v16H3zM3 10h18M3 15h18M9 10v10',
  warn: 'M12 3L2 21h20L12 3zM12 10v4m0 3v.2',
  calendar: 'M3 5h18v16H3zM7 3v5m10-5v5M3 11h18M8 15h2',
  history: 'M4 11a8 8 0 1 1 2 7M4 4v7h7M12 8v5l3 2',
  layers: 'M12 3L2 8l10 5 10-5zM2 12l10 5 10-5M2 16l10 5 10-5',
}
export const icon = (k) =>
  `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyph[k]}"/></svg>`
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[k],
  )
export const num = (value, p = 2) =>
  Number.isFinite(value)
    ? value.toLocaleString('zh-CN', { minimumFractionDigits: p, maximumFractionDigits: p })
    : '—'
// Use the displayed precision to keep a rounded zero visually neutral.
export function marketMove(value) {
  if (!Number.isFinite(value)) return 'unavailable'
  if (Number(Math.abs(value).toFixed(2)) === 0) return 'flat'
  return value > 0 ? 'up' : 'down'
}
export const signed = (v, p = 2, suffix = '%') =>
  Number.isFinite(v) ? (v > 0 ? '+' : '') + num(v, p) + suffix : '暂无'
export const yi = (v) => (Number.isFinite(v) ? num(v / 1e8) : '—')
export const date = (s) => s.replaceAll('-', '.')
export const tags = {
  revenue: '营收增长',
  contract: '订单与交付',
  momentum: '量价变化',
  unknown: '其他 / 待确认',
}
export const origins = { sample: '模拟笔记', original: '原始笔记', memory: '事后回忆', missing: '没有记录' }
export const faults = {
  none: '正常样例',
  missing: '年报缺失',
  conflict: '年报冲突',
  index: '基准缺失',
  stale: '行情过期',
  timeout: '请求超时',
}
export const options = (obj, key) =>
  Object.entries(obj)
    .map(([v, l]) => `<option value="${v}" ${v === key ? 'selected' : ''}>${l}</option>`)
    .join('')
export const src = (id) =>
  `<button class="src" data-act="sources" data-id="${id}" title="查看证据 ${id}">${id}</button>`
export const step = (title, k) => `<h2>${icon(k)}${title}</h2>`
export const warning = (m) => `<div class="warning">${icon('warn')}<span>${esc(m)}</span></div>`
export const cta = (act, label, ico = 'arrow', cls = 'primary') =>
  `<button type="button" class="${cls}" data-act="${act}">${label}${icon(ico)}</button>`
