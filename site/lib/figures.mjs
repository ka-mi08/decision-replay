import { icon, esc, num, yi, signed, src, date } from './view.mjs'
import { hurdle } from './replay.mjs'

export function goal(pre, threshold) {
  const need = hurdle(pre.base, pre.ytd, threshold)
  const portion = need == null ? 0 : (pre.ytd / (pre.ytd + need)) * 100
  const total = pre.ytd + need
  return `<div class="card-title"><span>${icon('target')} 假设推演</span><button data-act="formula" class="ghost">计算口径 ${icon('info')}</button></div>
    ${
      need == null
        ? `<div class="no-goal"><h3>等待可核验的假设</h3><p>现有资料可以核对 2025 年全年营业收入同比增速。你也可以只复盘市场表现和交易过程。</p></div>`
        : `
      <div class="aim">第四季度营收至少需要</div>
      <div class="big">${yi(need)}<span>亿元</span></div>
      <div class="scale" role="img" aria-label="前三季收入${yi(pre.ytd)}亿元，第四季度还需${yi(need)}亿元"><div style="width:${portion}%"></div></div>
      <div class="key"><span><b></b>前三季已实现 <em>${yi(pre.ytd)}</em> 亿</span><span><b class="stripe"></b>全年目标 <em>${yi(total)}</em> 亿</span></div>
    `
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
  return `<div class="events">${rows.map(([day, title, detail, id], i) => `<div class="event ${id === 'trade' ? 'pivot' : ''}"><time>${day}</time><div><strong>${title}</strong>${id === 'trade' ? '' : src(id) + (i === 2 && (!r || r.sources.some((s) => s.id === 'E')) ? src('E') : '')}<p>${detail}</p></div></div>`).join('')}</div>`
}

export function performance(r, d) {
  if (!Number.isFinite(r.stock)) return `<div class="quiet">行情不足，未计算区间表现。</div>`
  const rows = r.bars.filter((x) => x.day >= d.day)
  const hasIndex = Number.isFinite(r.market)
  const lines = hasIndex ? ['stock', 'index'] : ['stock']
  const pct = (k, t) => 100 * (rows[t][k] / rows[0][k] - 1)
  const all = lines.flatMap((k) => rows.map((x, i) => pct(k, i)))
  const min = Math.min(...all) - 0.26,
    max = Math.max(...all) + 0.26
  const x = (i) => 50 + i * (460 / (rows.length - 1)),
    y = (v) => 16 + (122 * (max - v)) / (max - min)
  const chart = `<svg viewBox="0 0 540 184" class="chart" role="img" aria-label="从决策日收盘起归一化的价格变化曲线，详细数据见下方行情表">
  ${[...new Set([Math.floor(Math.max(...all) * 10) / 10, 0, Math.ceil(Math.min(...all) * 10) / 10])].map((n) => `<line x1="50" y1="${y(n)}" x2="518" y2="${y(n)}" stroke="#cddedf" stroke-dasharray="${n === 0 ? '0' : '4 4'}"/><text x="0" y="${y(n) + 4}">${n}%</text>`).join('')}
  ${rows.map((b, i) => `<text x="${x(i)}" y="169" text-anchor="middle">${b.day.slice(5).replace('-', '/')}</text>`).join('')}
  ${lines.map((k, j) => `<g stroke="${j ? '#9376bc' : '#087565'}" stroke-width="2.8" fill="none"><polyline stroke-linejoin="round" stroke-dasharray="${j ? '6 4' : '0'}" points="${rows.map((b, i) => [x(i), y(pct(k, i))].join(',')).join(' ')}"/>${rows.map((b, i) => `<circle fill="white" cx="${x(i)}" cy="${y(pct(k, i))}" r="3.6"><title>${b.day} · ${j ? '沪深 300' : '同花顺'} ${num(b[k])} · ${signed(pct(k, i))}</title></circle>`).join('')}</g>`).join('')}</svg>`
  return `<div class="legend"><span>同花顺 <b>${signed(r.stock)}</b> ${src('D')}</span>${hasIndex ? `<span>沪深 300 <b>${signed(r.market)}</b> ${src('E')}</span>` : ''}</div>
  ${chart}<div class="desc">以决策日收盘为起点。${hasIndex ? '两者相差 ' + signed(r.spread, 2, ' 个百分点') + '。' : '暂无同窗基准。'}</div>
  <details><summary>${icon('table')} 查看每日收盘数据</summary><table><thead><tr><th>日期</th><th>个股 / 元</th><th>沪深 300 / 点</th></tr></thead><tbody>${rows.map((b) => `<tr><td>${b.day}</td><td>${num(b.stock)}</td><td>${num(b.index)}</td></tr>`).join('')}</tbody></table></details>`
}
export function evidence(sources, focus) {
  return `<p class="desc">仅显示当前阶段可核查的材料。公告按标注日期归类，当日没有精确披露时刻的资料不作为事前证据。</p>${sources.map((s) => `<article id="ref-${s.id}" class="ref ${s.id === focus ? 'highlight' : ''}"><b>${s.id}</b><div><h3>${esc(s.title)}</h3><small>${s.id === 'D' || s.id === 'E' ? '数据截至' : '公告日期'} ${s.published}</small><p>${esc(s.detail)}</p><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">查阅原始${s.id === 'D' || s.id === 'E' ? '行情' : '公告'} ${icon('ext')}</a></div></article>`).join('')}`
}
