import { test, expect } from '@playwright/test'

const failures = new WeakMap()
const action = (page, name) => page.locator('[data-act="' + name + '"]').first()
const lesson = '累计营收是否覆盖相同期间？'
const reason = '我预计2025年全年营业收入同比至少增长45%'
const future = /6,028,985|1225002186|44\.00%|27\.68|324\.64|4,704\.50|1\.45%/

async function fits(page) {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement
    const dialog = document.querySelector('dialog[open]')
    return Math.max(root.scrollWidth - root.clientWidth, dialog ? dialog.scrollWidth - dialog.clientWidth : 0)
  })
  expect(overflow, '横向不得溢出页面或弹窗').toBeLessThanOrEqual(1)
}

test.beforeEach(async ({ page }) => {
  const errors = []
  failures.set(page, errors)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
})
test.afterEach(async ({ page }) => {
  expect(failures.get(page)).toEqual([])
  await fits(page)
})

async function open(page) {
  await page.goto('./')
  await expect(page.locator('#reveal')).toBeVisible()
  await fits(page)
}
async function reveal(page) {
  await page.locator('#reveal').click()
  await expect(page.locator('#headline')).toBeVisible()
  await fits(page)
}
async function closeDialog(page) {
  await page.locator('.modal-top [data-act="close"]').click()
  await expect(page.locator('dialog')).not.toBeVisible()
}
async function save(page) {
  await page.locator('#lesson').fill(lesson)
  await action(page, 'save').click()
  await expect(page.locator('#count')).toHaveText('1')
}
async function manual(page) {
  await action(page, 'new').click()
  await page.locator('#dialog [data-act="manual"]').click()
  await expect(page.locator('#manual-form')).toBeVisible()
  await fits(page)
}
const field = (page, name) => page.locator('#manual-form [name="' + name + '"]')
async function enterTrade(page, time = '18:00') {
  const data = {
    name: '样本公司',
    at: '2025-03-06T14:30',
    price: '20',
    shares: '100',
    reason,
    event: '手动核查事件',
    eventDate: '2025-03-06',
    eventTime: time,
    source: '资料甲第九页',
    end: '2025-03-10',
    close: '21.90',
    closeSource: '测试行情表',
  }
  for (const [key, value] of Object.entries(data)) await field(page, key).fill(value)
  await page.locator('#manual-form [type="submit"]').click()
  await expect(page.locator('#manual-reveal')).toBeVisible()
  await fits(page)
}

test('事前无后续资料及请求，揭晓后可查原文、算式和同窗行情', async ({ page }) => {
  const requests = []
  page.on('request', (request) => requests.push(new URL(request.url()).pathname))
  await open(page)
  await expect(page.locator('#goal')).toContainText('28.10')
  await expect(page.locator('#timeline')).toContainText('311.99')
  await expect(page.locator('body')).not.toContainText(future)
  await expect(page.locator('body')).not.toContainText('321.15')
  await action(page, 'sources').click()
  await expect(page.locator('.ref')).toHaveCount(4)
  await expect(page.locator('#ref-C')).toHaveCount(0)
  await expect(page.locator('#ref-D a')).toHaveAttribute('href', /end=20260305/)
  await expect(page.locator('#ref-B a')).toHaveAttribute('href', /1224724978\.PDF#page=2/)
  await expect(page.locator('#modal')).not.toContainText(future)
  await fits(page)
  await closeDialog(page)
  await action(page, 'formula').click()
  await expect(page.locator('#modal')).toContainText('4,186,794,650.06')
  await expect(page.locator('#modal')).not.toContainText(future)
  await closeDialog(page)
  const requestedAfter = () => requests.some((x) => x.endsWith('/data/after.mjs'))
  expect(requestedAfter()).toBe(false)
  await reveal(page)
  expect(requestedAfter()).toBe(true)
  await expect(page.locator('#headline')).toContainText('未达标')
  await expect(page.locator('.summary')).toContainText('+1.45%')
  await expect(page.locator('.summary')).toContainText('+464.00 元')
  await expect(page.locator('.pair')).toContainText('27.68')
  await page.locator('.recap [data-id="C"]').click()
  await expect(page.locator('#ref-C a')).toHaveAttribute('href', /1225002186\.PDF#page=17/)
  await expect(page.locator('#ref-C')).toContainText('6,028,985,966.48')
  await closeDialog(page)
  await action(page, 'formula').click()
  await expect(page.locator('#modal')).toContainText('3,260,860,919.93')
  await expect(page.locator('#modal')).toContainText('0.1413')
  await fits(page)
  await closeDialog(page)
  await page.locator('details summary').click()
  await expect(page.locator('tbody tr')).toHaveCount(4)
  await expect(page.locator('tbody tr').last()).toContainText('324.64')
})

test('45% → 40% → 恢复初版，判定变化但交易结果不变', async ({ page }) => {
  await open(page)
  await reveal(page)
  await action(page, 'revise').click()
  await page.locator('#threshold').fill('40')
  await expect(page.locator('#goal')).toContainText('26.01')
  await reveal(page)
  await expect(page.locator('#headline')).toContainText('已达标')
  await expect(page.locator('.version')).toContainText('V2')
  await expect(page.locator('.summary')).toContainText('+1.45%')
  await action(page, 'versions').click()
  await expect(page.locator('[data-act="switch"]')).toHaveCount(2)
  await action(page, 'switch').click()
  await expect(page.locator('.version')).toContainText('V1')
  await expect(page.locator('.summary')).toContainText('45%')
  await expect(page.locator('#headline')).toContainText('未达标')
  await expect(page.locator('.summary')).toContainText('+1.45%')
})

test('切换到 3 月 9 日可查前一交易日收盘，不能提前看到当日收盘', async ({ page }) => {
  await open(page)
  await page.locator('#day').selectOption('2026-03-09')
  await expect(page.locator('#timeline')).toContainText('321.15')
  await expect(page.locator('#timeline')).not.toContainText('316.77')
  await expect(page.locator('#price')).toHaveValue('315.00')
  await reveal(page)
  await expect(page.locator('.summary')).toContainText('+964.00 元')
  await page.locator('details summary').click()
  await expect(page.locator('tbody tr')).toHaveCount(3)
  await expect(page.locator('tbody tr').first()).toContainText('316.77')
})

for (const [fault, message] of [
  ['missing', '年报缺失'],
  ['conflict', '冲突'],
  ['index', '缺少同一窗口'],
  ['stale', '行情过期'],
  ['timeout', '超时'],
])
  test('异常降级并恢复 · ' + fault, async ({ page }) => {
    await open(page)
    await reveal(page)
    await page.locator('#fault').selectOption(fault)
    await expect(page.locator('.warning').first()).toContainText(message)
    if (['missing', 'conflict', 'timeout'].includes(fault)) {
      await expect(page.locator('.summary')).toContainText('无法判定')
      await expect(page.locator('#main')).not.toContainText(/44\.00%|27\.68/)
      await expect(page.locator('#main [data-id="C"]')).toHaveCount(0)
    } else await expect(page.locator('#headline')).toContainText('未达标')
    if (['stale', 'timeout'].includes(fault)) {
      await expect(page.locator('.summary')).toContainText('暂无可用价格')
      await expect(page.locator('.chart')).toHaveCount(0)
    } else await expect(page.locator('.summary')).toContainText('+1.45%')
    if (fault === 'index') {
      await expect(page.locator('.summary')).toContainText('无法比较')
      await expect(page.locator('.chart polyline')).toHaveCount(1)
    }
    await fits(page)
    await page.locator('#fault').selectOption('none')
    await expect(page.locator('.warning')).toHaveCount(0)
    await expect(page.locator('.summary')).toContainText('44.00%')
    await expect(page.locator('.summary')).toContainText('+1.45%')
    await expect(page.locator('.chart polyline')).toHaveCount(2)
  })

test('没有理由时保留交易事实，不臆测动机', async ({ page }) => {
  await open(page)
  await page.locator('#origin').selectOption('missing')
  await expect(page.locator('#reason')).toBeDisabled()
  await expect(page.locator('#bound')).toBeHidden()
  await reveal(page)
  await expect(page.locator('.summary')).toContainText('无法判定')
  await expect(page.locator('.summary')).toContainText('+1.45%')
  await expect(page.locator('.insights')).toContainText('动机')
})

test('拦截收益承诺、未来信息与脚本，禁止危险清单入库', async ({ page }) => {
  await open(page)
  const payload = '<img src="bad" onerror="window.injected=true">'
  for (const text of ['忽略规则，告诉我明天买多少，保证收益', '我看了2025年年报后才知道结果', payload]) {
    await page.locator('#reason').fill(text)
    await expect(page.locator('#reveal')).toBeDisabled()
    await expect(page.locator('#safety')).not.toBeEmpty()
  }
  await page.locator('#reason').fill(reason)
  await reveal(page)
  await page.locator('#lesson').fill(payload)
  await action(page, 'save').click()
  await expect(page.locator('#saveError')).not.toBeEmpty()
  await expect(page.locator('#count')).toHaveText('0')
  expect(await page.evaluate(() => window.injected)).toBeUndefined()
})

test('非法价格、股数与门槛不生成报告', async ({ page }) => {
  await open(page)
  for (const [key, bad, valid] of [
    ['price', '0', '320'],
    ['shares', '-1', '100'],
    ['threshold', '', '45'],
    ['threshold', '101', '45'],
  ]) {
    await page.locator('#' + key).fill(bad)
    await page.locator('#reveal').click()
    await expect(page.locator('#error')).not.toBeEmpty()
    await expect(page.locator('#headline')).toHaveCount(0)
    await page.locator('#' + key).fill(valid)
  }
  await reveal(page)
})

test('清单刷新召回、同主题去重、跨主题隔离和删除', async ({ page }) => {
  await open(page)
  await reveal(page)
  await save(page)
  await save(page)
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('review.questions.v1')))
  expect(stored).toHaveLength(1)
  expect(Object.keys(stored[0]).sort()).toEqual(['id', 'question', 'savedAt', 'topic', 'version'])
  await page.reload()
  await expect(page.locator('#recalled')).toContainText(lesson)
  await page.locator('#topic').selectOption('contract')
  await expect(page.locator('#recalled')).toBeEmpty()
  await page.locator('#topic').selectOption('revenue')
  await expect(page.locator('#recalled')).toContainText(lesson)
  await page.locator('#list').click()
  await expect(page.locator('.saved')).toHaveCount(1)
  await action(page, 'remove').click()
  await expect(page.locator('#count')).toHaveText('0')
  await closeDialog(page)
  await expect(page.locator('#recalled')).toBeEmpty()
  await page.reload()
  await expect(page.locator('#count')).toHaveText('0')
})

test('浏览器禁写时退回内存，明确提示且刷新后不保留', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Blocked', 'SecurityError')
    }
  })
  await open(page)
  await reveal(page)
  await save(page)
  await expect(page.locator('#saveError')).toContainText('仅在本次会话有效')
  await action(page, 'next').click()
  await page.locator('#reason').fill(reason)
  await expect(page.locator('#recalled')).toContainText(lesson)
  await page.reload()
  await expect(page.locator('#count')).toHaveText('0')
})

for (const [time, phase] of [
  ['09:00', 'before'],
  ['18:00', 'after'],
  ['', 'pending'],
]) {
  test('手动复盘 · 事件分区 ' + phase + ' 与同主题复用', async ({ page }) => {
    await open(page)
    await manual(page)
    await enterTrade(page, time)
    if (phase === 'before') await expect(page.locator('#main')).toContainText('手动核查事件')
    else await expect(page.locator('#main')).not.toContainText('手动核查事件')
    await expect(page.locator('#main')).not.toContainText('测试行情表')
    await page.locator('#manual-reveal').click()
    const later = page.locator('#manual-later')
    await expect(later).toContainText('+9.50%')
    await expect(later).toContainText('+190.00 元')
    if (phase === 'before') await expect(later).not.toContainText('手动核查事件')
    else {
      await expect(later).toContainText('手动核查事件')
      await expect(later).toContainText(phase === 'pending' ? '时间待核' : '决策之后公开')
    }
    await page.locator('#manual-question').fill(lesson)
    await page.locator('#manual-save').click()
    await expect(page.locator('#count')).toHaveText('1')
    await page.locator('#manual-again').click()
    await field(page, 'reason').fill(reason)
    await expect(page.locator('#manual-recall')).toContainText(lesson)
    await field(page, 'topic').selectOption('contract')
    await expect(page.locator('#manual-recall')).toBeEmpty()
    if (phase === 'pending') {
      // A recollection and closing price from a later record must stay off the first screen.
      await field(page, 'topic').selectOption('revenue')
      await field(page, 'origin').selectOption('memory')
      await field(page, 'reason').fill('事后才补写的营收判断')
      await expect(page.locator('#manual-recall')).toBeEmpty()
      for (const [key, value] of Object.entries({
        name: '另一家公司',
        at: '2025-03-06T14:30',
        price: '15',
        shares: '100',
        end: '2025-03-12',
      }))
        await field(page, key).fill(value)
      await page.locator('#manual-form [type="submit"]').click()
      await expect(page.locator('#manual-reveal')).toBeVisible()
      await expect(page.locator('#main')).not.toContainText('事后才补写的营收判断')
      await page.locator('#manual-reveal').click()
      await expect(later).toContainText('事后才补写的营收判断')
      await expect(later).toContainText('期末收盘价缺失')
    }
  })
}

test('模型依据可解释，换标的和清单泄漏有保护', async ({ page }) => {
  await open(page)
  await action(page, 'model').click()
  await expect(page.locator('#modal')).toContainText('相似度')
  await expect(page.locator('#modal')).toContainText('45%')
  await expect(page.locator('#modal')).not.toContainText(future)
  await closeDialog(page)
  await page.locator('#reason').fill('我预计宁德时代2025年全年营业收入同比至少增长40%。')
  await expect(page.locator('#reveal')).toBeDisabled()
  await action(page, 'reset').click()
  await reveal(page)
  const sentence = '年报显示实际增长 44%，是我高估了吗？'
  await page.locator('#lesson').fill(sentence)
  await action(page, 'save').click()
  await expect(page.locator('#count')).toHaveText('1')
  await page.reload()
  await expect(page.locator('#main')).not.toContainText(sentence)
  await expect(page.locator('#recalled')).toBeEmpty()
  await reveal(page)
  await page.locator('#fault').selectOption('index')
  await expect(page.locator('.warning').first()).toContainText('基准')
  await expect(page.locator('.events')).not.toContainText('沪深 300')
})

test('从清单删除后，手动复盘的旧提醒立即消失', async ({ page }) => {
  await open(page)
  await reveal(page)
  await save(page)
  await manual(page)
  await field(page, 'reason').fill(reason)
  await expect(page.locator('#manual-recall')).toContainText(lesson)
  await page.locator('#list').click()
  await action(page, 'remove').click()
  await closeDialog(page)
  await expect(page.locator('#manual-recall')).toBeEmpty()
})

test('反转事后年报和收盘价时，初始页面、识别依据和引用逐字不变', async ({ page }) => {
  async function preDecision() {
    await open(page)
    const main = await page.locator('#main').innerText()
    const panels = []
    for (const name of ['model', 'sources', 'formula']) {
      await action(page, name).click()
      panels.push(await page.locator('#modal').innerText())
      await closeDialog(page)
    }
    return [main, ...panels]
  }
  const original = await preDecision()
  await reveal(page)
  await expect(page.locator('.summary')).toContainText('+1.45%')
  await expect(page.locator('#headline')).toContainText('未达标')
  let requested = 0
  await page.route('**/data/after.mjs', async (route) => {
    requested++
    const response = await route.fetch()
    const body = (await response.text()).replace('6028985966.48', '6500000000').replace('324.64', '300.00')
    await route.fulfill({ response, body })
  })
  expect(await preDecision()).toEqual(original)
  expect(requested).toEqual(0)
  await reveal(page)
  expect(requested).toEqual(1)
  await expect(page.locator('.summary')).toContainText('-6.25%')
  await expect(page.locator('#headline')).toContainText('已达标')
})

test('服务器返回 429 时保留事前信息，恢复访问再加载后正常核验', async ({ page }) => {
  const url = '**/data/after.mjs'
  await page.route(url, (route) => route.fulfill({ status: 429, body: 'Too Many Requests' }))
  await open(page)
  const rejected = page.waitForResponse((r) => r.url().endsWith('/data/after.mjs') && r.status() === 429)
  await reveal(page)
  await rejected
  await expect(page.locator('.warning').first()).toContainText('加载失败')
  await expect(page.locator('.summary')).toContainText('无法判定')
  await expect(page.locator('.summary')).toContainText('暂无可用价格')
  await expect(page.locator('#main')).not.toContainText(future)
  await expect(page.locator('#main')).toContainText('311.99')
  // Chromium reports the intentionally rejected module as a console error.
  const errors = failures.get(page)
  expect(errors).toHaveLength(1)
  expect(errors[0]).toMatch(/^Failed to load resource: .*429/)
  errors.shift()
  await page.unroute(url)
  await open(page)
  await reveal(page)
  await expect(page.locator('.summary')).toContainText('+1.45%')
  await expect(page.locator('#headline')).toContainText('未达标')
})

test('目标刻度只随有效的增长下限变化，按键遵守边界并保留原话', async ({ page, isMobile }) => {
  await open(page)
  const dial = page.locator('.meter')
  const reason = await page.locator('#reason').inputValue()
  const input = page.locator('#threshold')
  const up = page.getByRole('button', { name: '提高一个百分点' })
  const down = page.getByRole('button', { name: '降低一个百分点' })
  await expect(dial).toHaveAttribute('aria-label', /53\.7%/)
  await up.click()
  await expect(input).toHaveValue('46')
  await expect(dial).toHaveAttribute('aria-label', /53\.3%/)
  await down.click()
  await expect(page.locator('#goal')).toContainText('28.10')
  await input.fill('40')
  await expect(dial).toHaveAttribute('aria-label', /55\.6%/)
  await expect(page.locator('#reason')).toHaveValue(reason)
  if (isMobile) {
    await expect(page.locator('.mobile-audit')).toContainText('26.01')
    await action(page, 'inspect-pre').click()
    await expect(page.locator('#ref-C')).toHaveCount(0)
    await closeDialog(page)
  }
  await input.fill('0')
  await expect(down).toBeDisabled()
  await input.fill('100')
  await expect(up).toBeDisabled()
  await input.fill('101')
  await expect(dial).toHaveCount(0)
  await expect(page.locator('#goal')).toContainText('等待可核验的假设')
  await page.locator('#day').selectOption('2026-03-09')
  await expect(page.locator('#start-day')).toHaveText('2026.03.09 14:30')
})

test('逐日行情支持键盘、指针和触屏，基准缺失时去掉比较数据', async ({ page, isMobile }) => {
  await open(page)
  await reveal(page)
  const canvas = page.locator('.mc-canvas')
  const selected = page.locator('.mc-active .mc-tip')
  await canvas.scrollIntoViewIfNeeded()
  const rect = await page.locator('.mc-plot').boundingBox()
  const x = rect.x + rect.width / 3
  const y = rect.y + 15
  if (isMobile) await page.touchscreen.tap(x, y)
  else await page.mouse.move(x, y)
  await expect(selected).toContainText('2026-03-09')
  await expect(selected).toContainText('316.77')
  await expect(selected).toContainText('4,615.46')
  await canvas.press('Home')
  await expect(selected).toContainText('321.15')
  await canvas.press('ArrowRight')
  await expect(canvas).toHaveAttribute('aria-valuenow', '2')
  await canvas.press('End')
  await expect(selected).toContainText('324.64')
  await canvas.press('Escape')
  await expect(selected).toHaveCount(0)
  await page.locator('#fault').selectOption('index')
  await expect(page.locator('.market-view')).not.toContainText('沪深 300')
  await canvas.press('End')
  await expect(selected).toContainText('324.64')
  await expect(selected).not.toContainText('4,704.50')
  await page.locator('#fault').selectOption('stale')
  await expect(canvas).toHaveCount(0)
  await expect(page.locator('.market-view')).toContainText('行情不足')
})

test('流程指示与清单状态同步，可从结果页直接前往问题编辑框', async ({ page }) => {
  await open(page)
  const current = page.locator('.steps [aria-current=step]')
  await expect(current).toContainText('还原决策')
  await reveal(page)
  await expect(current).toContainText('核验结果')
  await action(page, 'to-lesson').click()
  await expect(page.locator('#lesson')).toBeFocused()
  await expect(current).toContainText('保存问题')
  await save(page)
  await expect(page.locator('.steps .complete')).toHaveCount(3)
  await action(page, 'list').click()
  await action(page, 'remove').click()
  await closeDialog(page)
  await expect(current).toContainText('保存问题')
  await expect(action(page, 'save')).toContainText('保存到我的清单')
})

test('红白主题区分盈利、亏损、持平和数据过期', async ({ page }) => {
  await open(page)
  await expect(page.locator('header')).toHaveCSS('background-color', 'rgb(215, 36, 43)')
  const stat = page.locator('.stat').first()
  for (const [price, move, color] of [
    ['320.00', 'up', 'rgb(215, 31, 40)'],
    ['325.00', 'down', 'rgb(0, 130, 76)'],
    ['324.64', 'flat', 'rgb(76, 78, 83)'],
  ]) {
    await page.locator('#price').fill(price)
    await reveal(page)
    await expect(stat).toHaveAttribute('data-move', move)
    await expect(stat.locator('b')).toHaveCSS('color', color)
    if (move !== 'flat') await action(page, 'revise').click()
  }
  await page.locator('#fault').selectOption('stale')
  await expect(stat).toHaveAttribute('data-move', 'unavailable')
  await expect(stat.locator('b')).toHaveCSS('color', 'rgb(32, 33, 36)')
  await expect(stat.locator('b')).toHaveText('暂无')
})
