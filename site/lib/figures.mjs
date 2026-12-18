import { icon, esc, num, yi, signed, src, date } from './view.mjs'
import { hurdle } from './replay.mjs'
export { performance } from './market-chart.mjs'

// The dial only uses figures already available to the decision maker.
function progressMeter(portion) {
  const start = -126
  const arc = 252
  const ticks = Array.from({ length: 73 }, (_, i) => {
    const fill = i / 72 <= portion / 100 ? 'var(--brand)' : '#ecd9d2'
    return `<line x1="100" y1="12" x2="100" y2="${i % 6 ? 26 : 31}" stroke="${fill}" stroke-width="${i % 6 ? 2.5 : 3.1}" stroke-linecap="round" transform="rotate(${start + (arc * i) / 72} 100 100)"/>`
  })
  return `<svg class="meter" viewBox="0 0 200 163" role="img" aria-label="前三季营收已完成全年目标的 ${num(portion, 1)}%">
    <circle cx="100" cy="100" r="96" class="track" pathLength="100" stroke-dasharray="70 30" transform="rotate(144 100 100)"/>
    <circle cx="100" cy="100" r="63" class="track" pathLength="100" stroke-dasharray="70 30" transform="rotate(144 100 100)"/>
    ${ticks.join('')}
    <g transform="rotate(${start + (arc * portion) / 100} 100 100)">
      <rect x="97" y="7" width="6" height="25" rx="3" fill="#f48b25"/>
      <path d="M95 38h10l-5 7z" fill="#f48b25"/>
    </g>
    <text x="100" y="101" text-anchor="middle" class="meter-value">${num(portion, 1)}<tspan font-size="18">%</tspan></text>
    <text x="100" y="124" text-anchor="middle" class="meter-caption">目标完成度</text>
  </svg>`
}

export function goal(pre, threshold) {
  const need = hurdle(pre.base, pre.ytd, threshold)
  const total = pre.ytd + need
  return `<div class="card-title"><h2>${icon('target')}假设推演</h2><button data-act="formula" class="ghost">计算口径 ${icon('info')}</button></div>
    ${
      need == null
        ? `<div class="no-goal"><h3>等待可核验的假设</h3><p>填写 2025 年全年营收增速下限，即可反推第四季度所需营收。其他主题可以继续核对市场表现和交易过程。</p></div>`
        : `<div class="forecast">
          <div class="forecast-data">
           <div class="aim">第四季度营收至少需要</div>
           <div class="big">${yi(need)}<span>亿元</span></div>
           <div class="goal-parts"><div>前三季已实现<strong>${yi(pre.ytd)} <small>亿</small></strong></div><div>全年目标<strong>${yi(total)} <small>亿</small></strong></div></div>
          </div>
          ${progressMeter((100 * pre.ytd) / total)}
        </div>`
    }`
}

export function timeline(pre, d, r = null) {
  const end = pre.bars.at(-1)
  const hasIndex = !r || r.sources.some((s) => s.id === 'E')
  const rows = [
    ['2025.02.25', '2024 年度报告', `全年营业收入 ${yi(pre.base)} 亿元`, 'A'],
    ['2025.10.23', '2025 年第三季度报告', `累计营收 ${yi(pre.ytd)} 亿元，同比 +${num(pre.yoy)}%`, 'B'],
    [
      date(end.day),
      '前一交易日收盘',
      `同花顺 ${num(end.stock)} 元` + (hasIndex ? ` · 沪深 300 ${num(end.index)} 点` : ''),
      'D',
    ],
  ]
  const price = Number.isFinite(d.price) && d.price > 0 ? num(d.price) + ' 元' : '价格待填'
  const shares = Number.isSafeInteger(d.shares) && d.shares > 0 ? num(d.shares, 0) + ' 股' : '股数待填'
  rows.push([date(d.day), '模拟买入 · 14:30', price + ' × ' + shares, 'trade'])
  if (r) {
    if (r.sources.some((s) => s.id === 'C'))
      rows.push([
        '2026.03.10',
        '2025 年度报告',
        Number.isFinite(r.growth) ? '全年营收同比 ' + signed(r.growth) : '可查阅原文，未自动核验假设',
        'C',
      ])
    if (r.paper != null)
      rows.push([
        '2026.03.11',
        '复盘日收盘',
        `同花顺 ${num(r.bars.at(-1).stock)} 元` +
          (r.market == null ? '' : ' · 沪深 300 ' + num(r.bars.at(-1).index) + ' 点'),
        'D',
      ])
  }
  const symbols = { A: 'file', B: 'file', C: 'file', D: 'trend', trade: 'pivot' }
  return `<ol class="events">${rows
    .map(
      ([day, title, detail, id]) => `
   <li class="event ${id === 'trade' ? 'pivot' : ''}">
     <time>${day}</time><span class="event-node">${icon(symbols[id])}</span>
     <div class="event-detail"><strong>${title}</strong>${id === 'trade' ? '' : src(id) + (id === 'D' && hasIndex ? src('E') : '')}<p>${detail}</p></div>
   </li>`,
    )
    .join('')}</ol>`
}

export function evidence(sources, focus) {
  return `<p class="desc">仅显示当前阶段可核查的材料。公告按标注日期归类，当日没有精确披露时刻的资料不作为事前证据。</p>${sources.map((s) => `<article id="ref-${s.id}" class="ref ${s.id === focus ? 'highlight' : ''}"><b>${s.id}</b><div><h3>${esc(s.title)}</h3><small>${s.id === 'D' || s.id === 'E' ? '数据截至' : '公告日期'} ${s.published}</small><p>${esc(s.detail)}</p><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">查阅原始${s.id === 'D' || s.id === 'E' ? '行情' : '公告'} ${icon('ext')}</a></div></article>`).join('')}`
}
