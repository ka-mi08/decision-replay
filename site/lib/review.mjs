import { baseReport, interimReport, earlierBars } from '../data/before.mjs'
import { phase, hurdle, evaluate, compareReturns } from './replay.mjs'

const dates = ['2026-03-06', '2026-03-09']
const days = ['2026-03-05', ...dates, '2026-03-10', '2026-03-11']
const dateError = '请从样例中选择 3 月 6 日或 3 月 9 日。'
const positive = (n) => Number.isFinite(n) && n > 0
const asOf = (day) => day + 'T14:30:00+08:00'
const ref = ({ id, title, published, url, detail }) => ({ id, title, published, url, detail })

// This fixed case has a single issuer. Reject explicit incompatible codes and
// ambiguous entity prefixes instead of assigning them this issuer's filings.
export function scopeMismatch(reason) {
  const s = reason
    .normalize('NFKC')
    .replace(/\s+/gu, '')
    .replace(/同花顺|浙江核新同花顺网络信息股份有限公司|300033(?:\.SZ)?/giu, '')
  if (
    /(?:^|[^0-9])(?:[03689]\d{5})(?:\.(?:SZ|SH|BJ))?(?![0-9])|股份有限公司|贵州茅台|宁德时代|东方财富|比亚迪|中国平安|招商银行|腾讯控股|工商银行|中芯国际|五粮液|苹果公司|英伟达/u.test(
      s,
    )
  )
    return true
  const fields = s.split(/[,。;!?:、]/u)
  for (const part of fields) {
    const head = part.match(/^(.*?)2025(?:年|全年)/u)?.[1]
    if (
      head &&
      /[\u4e00-\u9fff]{2}/u.test(
        head.replace(
          /我的预期为|我预计|我估计|我的判断是|我的预期是|我认为|预期|预计|我判断|我觉得|可能|据此|公司|今年|判断|基于|估计|我的|预测|我看好|大概|在|对|为|我|的|是/g,
          '',
        ),
      )
    )
      return true
  }
  return false
}

export function validate(draft) {
  if (!dates.includes(draft?.day)) return dateError
  const { price, shares, reason, origin, topic, threshold } = draft
  if (!positive(price) || Number(price.toFixed(2)) !== price)
    return '请填写大于零的成交价，最多保留两位小数。'
  if (!Number.isSafeInteger(shares) || shares < 1) return '股数应为正整数。'
  if (!Number.isSafeInteger(Math.round(price * 100) * shares) || !Number.isSafeInteger(shares * 100000))
    return '请缩小模拟交易规模。'
  if (typeof reason !== 'string') return '请检查理由格式。'
  if (origin !== 'missing' && scopeMismatch(reason))
    return '无法确认理由中的标的是同花顺。请简化表述，或选择“复盘其他交易”手动录入。'
  if (!['sample', 'original', 'memory', 'missing'].includes(origin)) return '请选择理由来源。'
  if (!['revenue', 'contract', 'momentum', 'unknown'].includes(topic)) return '请选择核查主题。'
  if (threshold != null && (!Number.isInteger(threshold) || threshold < 0 || threshold > 100)) {
    return '增长门槛应为 0 到 100 的整数。'
  }
  return ''
}

export function lockVersion(draft, versions = []) {
  const message = validate(draft)
  if (message) throw new Error(message)
  const prev = versions.at(-1)
  const snapshot = Object.freeze({
    ...structuredClone(draft),
    version: (prev?.version ?? 0) + 1,
    parent: prev?.version ?? null,
    retrospective: Boolean(prev) || ['memory', 'missing'].includes(draft.origin) || !draft.reason.trim(),
    savedAt: new Date().toISOString(),
  })
  return [...versions, snapshot]
}

function prices(bars, key) {
  const first = bars[0].day
  const last = bars.at(-1).day
  const stock = key === 'stock'
  const code = stock ? 'cn_300033' : 'zs_000300'
  const symbol = stock ? '同花顺 300033.SZ' : '沪深 300 000300.SH'
  const values = bars.map((b) => b.day.slice(5) + ' ' + b[key].toFixed(2)).join('，')
  return {
    id: stock ? 'D' : 'E',
    title: symbol + (stock ? ' · 收盘价' : ' · 收盘点位'),
    published: last,
    url:
      'https://q.stock.sohu.com/hisHq?code=' +
      code +
      '&start=' +
      first.replaceAll('-', '') +
      '&end=' +
      last.replaceAll('-', '') +
      '&stat=1&order=A&period=d&rt=json',
    detail:
      '搜狐证券 · 2026 年日线 hq[][2]，' +
      (stock ? '元/股，未另做复权' : '点') +
      '。与腾讯日线收盘字段交叉核对。' +
      values +
      '。',
  }
}

// Only the whitelisted evidence fields and truncated URLs may enter the pre-decision UI/model.
export function before(day) {
  if (!dates.includes(day)) throw new RangeError(dateError)
  const cutoff = asOf(day)
  if (
    baseReport.period !== '2024-FY' ||
    interimReport.period !== '2025-YTD-Q3' ||
    ![baseReport, interimReport].every((x) => phase(x, cutoff) === 'before' && positive(x.value))
  ) {
    throw new Error('历史基数或前三季累计营收不可核实，已暂停自动核验。')
  }
  const bars = earlierBars
    .filter((bar) => phase({ published: bar.day, quality: 'verified', kind: 'daily' }, cutoff) === 'before')
    .map((bar) => ({ ...bar }))
  return {
    base: baseReport.value,
    ytd: interimReport.value,
    yoy: interimReport.yoy,
    bars,
    sources: [ref(baseReport), ref(interimReport), prices(bars, 'stock'), prices(bars, 'index')],
  }
}

function eligibility(d) {
  if (d.origin === 'missing' || !d.reason.trim()) return '没有留下当时理由，仅展示可核对的事实。'
  if (d.topic !== 'revenue') return '当前材料只能自动核对全年营业收入，所选主题需补充对应证据。'
  if (d.threshold == null) return '缺少明确的增长门槛，暂不判定假设。'
  return ''
}

export async function review(input, fault = 'none') {
  // Freeze the submitted values across the asynchronous evidence load.
  const d = { ...input }
  const error = validate(d)
  if (error) throw new Error(error)
  if (!['none', 'missing', 'conflict', 'stale', 'index', 'timeout'].includes(fault))
    throw new Error('未知的数据状态。')
  const pre = before(d.day)
  const reason = eligibility(d)
  const warnings = reason ? [reason] : []
  const result = {
    bars: pre.bars,
    sources: pre.sources,
    need: reason ? null : hurdle(pre.base, pre.ytd, d.threshold),
    actual: null,
    growth: null,
    achieved: null,
    gap: null,
    paper: null,
    stock: null,
    market: null,
    spread: null,
    profit: null,
    warnings,
  }
  if (d.origin === 'memory')
    warnings.push('理由来自事后回忆。核验仅针对补记的假设，无法证明当时确实这样想。')
  if (fault === 'timeout') {
    warnings.push('事后资料加载超时，仅保留决策前证据。请恢复数据后重试。')
    return result
  }
  let after
  try {
    after = await import('../data/after.mjs')
  } catch {
    warnings.push('事后资料加载失败，仅保留决策前证据。请检查网络并刷新重试。')
    return result
  }
  const report = after.annualReport
  const validReport =
    report?.period === '2025-FY' &&
    positive(report.value) &&
    phase(report, asOf(d.day)) === 'after' &&
    phase(report, '2026-03-11T16:00:00+08:00') === 'before'
  const sources = pre.sources.slice(0, 2)
  if (fault === 'conflict') {
    warnings.push('年报金额与对照记录冲突，暂不判断营收是否达标。请复核同一报告期和单位。')
  } else if (fault === 'missing' || !validReport) {
    warnings.push('年报缺失或披露时点、期间不可核实，暂不判断营收是否达标。')
  } else {
    sources.push(ref(report))
    if (!reason) Object.assign(result, evaluate(pre.base, pre.ytd, report.value, d.threshold))
  }

  const bars = [...earlierBars, ...(after.laterBars ?? [])]
  const validBars =
    bars.length === days.length && bars.every((bar, i) => bar.day === days[i] && positive(bar.stock))
  if (fault === 'stale' || !validBars) {
    warnings.push('行情过期或交易日不完整，无法计算复盘截止日的浮盈和市场对照。')
    result.sources = [...sources, ...pre.sources.slice(2)]
    return result
  }
  const indexUnavailable = fault === 'index' || bars.some((bar) => !positive(bar.index))
  result.bars = bars.map(({ day, stock, index }) => ({
    day,
    stock,
    index: indexUnavailable ? null : index,
  }))
  sources.push(prices(result.bars, 'stock'))
  if (indexUnavailable) warnings.push('缺少同一窗口的沪深 300 点位，省略基准和相对变化。')
  else sources.push(prices(result.bars, 'index'))
  result.sources = sources

  const start = result.bars.find((bar) => bar.day === d.day)
  const end = result.bars.at(-1)
  const delta = compareReturns(d.price, start.stock, end.stock, start.index, end.index)
  result.stock = delta.stock
  result.market = delta.market
  result.spread = delta.gap
  result.paper = delta.paper
  result.profit = ((Math.round(end.stock * 100) - Math.round(d.price * 100)) * d.shares) / 100
  const range = after.priceRanges[d.day]
  if (range && (d.price < range[0] || d.price > range[1])) {
    warnings.push(
      '输入价超出当日日线高低区间 ' +
        range[0].toFixed(2) +
        '–' +
        range[1].toFixed(2) +
        ' 元（证据 D，最低价与最高价）。盈亏仅为假设演算。',
    )
  }
  return result
}
