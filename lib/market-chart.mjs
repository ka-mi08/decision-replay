import { esc, icon, marketMove, num, signed, src } from './view.mjs'

let chartId = 0
const positive = (value) => Number.isFinite(value) && value > 0
const shortDay = (day) => esc(day.slice(5).replace('-', '/'))

// Both series use the same percentage scale. Their baselines are the actual
// decision-day closes, never the user's assumed intraday fill.
function scale(values) {
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  const raw = (max - min || 2) / 5
  const factor = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10]
    .map((n) => factor * n)
    .reduce((a, b) => (Math.abs(a - raw) <= Math.abs(b - raw) ? a : b))
  const low = min === max ? -1 : Math.floor(min / step)
  const high = min === max ? 1 : Math.ceil(max / step)
  const ticks = Array.from({ length: high - low + 1 }, (_, i) => (high - i) * step)
  const y = (pct) => (100 * (high - pct / step)) / (high - low)
  return { ticks, y }
}

function legend(line) {
  return `<div class="mc-key mc-${line.key}">
    <span class="mc-name"><i aria-hidden="true"></i>${line.title}${src(line.ref)}</span>
    <strong data-move="${marketMove(line.last)}">${signed(line.last)}</strong>
  </div>`
}

function plot(rows, lines) {
  const fillId = 'market-fill-' + ++chartId
  const x = (i) => (100 * i) / (rows.length - 1)
  const { ticks, y } = scale(lines.flatMap((line) => line.changes))
  const paths = lines.map((line) => line.changes.map((v, i) => x(i) + ',' + y(v)).join(' '))
  const labels = ticks
    .map((v) => `<span class="mc-y" style="top:${y(v)}%">${Number(v.toFixed(4))}%</span>`)
    .join('')
  const grid = ticks
    .map(
      (v) =>
        `<line class="${v === 0 ? 'mc-baseline' : 'mc-grid'}" x1="0" x2="100" y1="${y(v)}" y2="${y(v)}"/>`,
    )
    .join('')
  const linesSVG = lines
    .map((line, i) => `<polyline class="mc-${line.key}" points="${paths[i]}"/>`)
    .reverse()
    .join('')
  // Daily nodes are also the only selectable values. Never interpolate a quote between closes.
  const nodes = rows
    .map((row, i) => {
      const text = lines.map(
        (line) => `${line.title} ${num(row[line.key])} ${line.unit}，较起点 ${signed(line.changes[i])}`,
      )
      const dots = lines
        .map((line) => `<i class="mc-dot mc-${line.key}" style="top:${y(line.changes[i])}%"></i>`)
        .reverse()
        .join('')
      const values = lines
        .map(
          (line) =>
            `<span class="mc-read mc-${line.key}"><span>${line.title}</span><span>${num(row[line.key])} ${line.unit}</span><b data-move="${marketMove(line.changes[i])}">${signed(line.changes[i])}</b></span>`,
        )
        .join('')
      // On small screens the readout can span the full plot. Keep it in the
      // half opposite the stock marker, with space for the axis labels.
      const placement = (x(i) < 50 ? '' : ' mc-left') + (y(lines[0].changes[i]) < 50 ? ' mc-low' : '')
      return `<div class="mc-day" style="--mc-position:${x(i)}%" data-quote="${esc(row.day + '，' + text.join('。'))}">
      ${dots}<span class="mc-x">${shortDay(row.day)}</span>
      <div class="mc-tip${placement}"><strong>${esc(row.day)}　收盘</strong>${values}</div>
    </div>`
    })
    .join('')
  return `<div class="mc-canvas" tabindex="0" role="slider" aria-label="按交易日查看收盘价及相对决策日的变化，使用左右方向键切换" aria-valuemin="1" aria-valuemax="${rows.length}" aria-valuenow="${rows.length}">
    <div class="mc-plot" aria-hidden="true">
      ${labels}
      <svg class="chart" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
        <defs><linearGradient id="${fillId}" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stop-color="var(--mc-stock)" stop-opacity=".17"/>
          <stop offset="56%" stop-color="var(--mc-stock)" stop-opacity=".075"/>
          <stop offset="100%" stop-color="var(--mc-stock)" stop-opacity=".008"/>
        </linearGradient></defs>
        ${grid}
        <polygon points="0,100 ${paths[0]} 100,100" fill="url(#${fillId})"/>
        ${linesSVG}
      </svg>
      ${nodes}
    </div>
  </div>`
}

export function performance(r, d) {
  const fallback = '<div class="market-view"><div class="mc-missing">行情不足，未计算区间表现。</div></div>'
  if (!Number.isFinite(r.stock) || !Array.isArray(r.bars)) return fallback
  const rows = r.bars.filter((b) => b.day >= d.day)
  if (rows.length < 2 || rows[0].day !== d.day || !rows.every((b) => positive(b.stock))) return fallback
  const hasIndex = Number.isFinite(r.market) && rows.every((b) => positive(b.index))
  const lines = [{ key: 'stock', title: '同花顺', ref: 'D', unit: '元', last: r.stock }]
  if (hasIndex) lines.push({ key: 'index', title: '沪深 300', ref: 'E', unit: '点', last: r.market })
  for (const line of lines) {
    const start = rows[0][line.key]
    line.changes = rows.map((row) => (row[line.key] / start - 1) * 100)
  }
  const spread =
    hasIndex && Number.isFinite(r.spread)
      ? `个股与指数相差 ${signed(r.spread, 2, ' 个百分点')}。`
      : '暂无同窗基准。'
  const cells = rows
    .map(
      (b) =>
        `<tr><td>${esc(b.day)}</td><td>${num(b.stock)}</td>${hasIndex ? '<td>' + num(b.index) + '</td>' : ''}</tr>`,
    )
    .join('')
  return `<div class="market-view">
    <div class="mc-legend">${lines.map(legend).join('')}</div>
    ${plot(rows, lines)}
    <p class="mc-compare">以决策日收盘为起点。${spread}</p>
    <details>
      <summary>${icon('table')} 查看每日收盘数据 ${icon('chev')}</summary>
      <table aria-label="决策日至复盘日的收盘数据">
        <thead><tr><th scope="col">日期</th><th scope="col">个股 / 元</th>${hasIndex ? '<th scope="col">沪深 300 / 点</th>' : ''}</tr></thead>
        <tbody>${cells}</tbody>
      </table>
    </details>
  </div>`
}

export function mountMarketChart(root = document) {
  const canvas = root.querySelector('.market-view .mc-canvas')
  if (!canvas || canvas.dataset.mounted) return
  canvas.dataset.mounted = 'true'
  const plot = canvas.querySelector('.mc-plot')
  const days = [...plot.querySelectorAll('.mc-day')]
  const last = days.length - 1
  let selected = last
  const clear = () => days[selected].classList.remove('mc-active')
  function show(index) {
    clear()
    selected = Math.min(last, Math.max(0, index))
    const day = days[selected]
    canvas.setAttribute('aria-valuenow', String(selected + 1))
    canvas.setAttribute('aria-valuetext', day.dataset.quote)
    day.classList.add('mc-active')
  }
  canvas.setAttribute('aria-valuetext', days[last].dataset.quote)
  function inspect(event) {
    const rect = plot.getBoundingClientRect()
    if (!rect.width) return
    show(Math.round((last * (event.clientX - rect.left)) / rect.width))
  }
  canvas.addEventListener('pointerdown', inspect)
  canvas.addEventListener('pointermove', inspect)
  canvas.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse') clear()
  })
  canvas.addEventListener('pointercancel', clear)
  canvas.addEventListener('focus', () => {
    if (canvas.matches(':focus-visible')) show(selected)
  })
  canvas.addEventListener('blur', clear)
  canvas.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return clear()
    const keys = {
      ArrowRight: selected + 1,
      ArrowUp: selected + 1,
      ArrowDown: selected - 1,
      ArrowLeft: selected - 1,
      Home: 0,
      End: last,
    }
    if (!Object.hasOwn(keys, e.key)) return
    e.preventDefault()
    show(keys[e.key])
  })
}
