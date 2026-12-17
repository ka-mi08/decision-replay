// Display and trade dates are always in Asia/Shanghai, independent of browser locale.
const dayCN = (ms) => new Date(ms + 8 * 3_600_000).toISOString().slice(0, 10)
const isoDay = /^\d{4}-\d{2}-\d{2}$/
const isoTime =
  /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/

function startOfDay(day) {
  const midnight = Date.parse(day + 'T00:00:00+08:00')
  // Date.parse silently normalizes some illegal dates, such as February 30.
  return Number.isFinite(midnight) && dayCN(midnight) === day ? midnight : NaN
}

function timestamp(s) {
  const match = typeof s === 'string' && s.match(isoTime)
  return match && Number.isFinite(startOfDay(match[1])) ? Date.parse(s) : NaN
}

export function phase(item, cutoff) {
  const cut = timestamp(cutoff)
  if (!Number.isFinite(cut) || item?.quality !== 'verified') return 'pending'
  const date = item.published
  if (typeof date === 'string' && isoDay.test(date)) {
    const midnight = startOfDay(date)
    if (!Number.isFinite(midnight)) return 'pending'
    const today = dayCN(cut)
    if (date !== today) return date < today ? 'before' : 'after'
    // A full daily bar is unknowable at 14:30. A date-only filing may be either side.
    return item.kind === 'daily' && cut < midnight + 15 * 3_600_000 ? 'after' : 'pending'
  }
  if (item.kind === 'daily') return 'pending'
  const pub = timestamp(date)
  return !Number.isFinite(pub) || pub === cut ? 'pending' : pub < cut ? 'before' : 'after'
}

export function packBefore(items, cutoff) {
  return items
    .filter((e) => phase(e, cutoff) === 'before')
    .map(({ id, field, value, unit, published }) => ({ id, field, value, unit, published }))
}

// Compare amounts in integer cents times basis points. In floating point,
// 100 * (1 + 10/100) exceeds 110. That would incorrectly fail an inclusive test.
function hundredths(value) {
  const scaled = Math.round(value * 100)
  return Number.isSafeInteger(scaled) && scaled / 100 === value ? BigInt(scaled) : null
}

function target(base, ytd, percent) {
  if (![base, ytd, percent].every(Number.isFinite) || base <= 0 || ytd < 0 || percent < 0 || percent > 100)
    return null
  const [previous, current, bps] = [base, ytd, percent].map(hundredths)
  if (previous == null || current == null || bps == null) return null
  const annualTarget = previous * (10_000n + bps)
  return { previous, current, annualTarget }
}

export function hurdle(base, ytd, percent) {
  const t = target(base, ytd, percent)
  return t ? Number(t.annualTarget - t.current * 10_000n) / 1_000_000 : null
}

export function evaluate(base, ytd, annual, percent) {
  const t = target(base, ytd, percent)
  if (!t || !Number.isFinite(annual) || annual < 0) return null
  const actual = hundredths(annual)
  if (actual == null) return null
  const diff = actual * 10_000n - t.annualTarget
  return {
    achieved: diff >= 0n,
    actual: Number(actual - t.current) / 100,
    growth: (Number(actual - t.previous) * 100) / Number(t.previous),
    gap: Number(diff) / 1_000_000,
  }
}

export function compareReturns(entry, stock0, stock1, index0, index1) {
  const pct = (start, end) =>
    [start, end].every((x) => Number.isFinite(x) && x > 0) ? 100 * (end / start - 1) : null
  const stock = pct(stock0, stock1)
  const market = pct(index0, index1)
  return {
    paper: pct(entry, stock1),
    stock,
    market,
    gap: stock == null || market == null ? null : stock - market,
  }
}
