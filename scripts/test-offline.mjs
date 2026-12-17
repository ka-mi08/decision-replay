import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const file = process.argv[2] || 'dist/回到当时.html'
const browser = await chromium.launch()
try {
  for (const width of [1440, 1280, 1024, 900, 860, 850, 768, 700, 412, 390, 340, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, offline: true, locale: 'zh-CN' })
    const errors = [],
      remote = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) remote.push(new URL(r.url()).origin)
    })
    page.setDefaultTimeout(4000)
    const fit = async () =>
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'horizontal overflow',
      )
    const click = (selector) => page.locator(selector).first().click()
    const has = async (s, part) =>
      assert.ok((await page.locator(s).innerText()).includes(part), s + ' expected ' + part)
    await page.goto(pathToFileURL(file).href)
    await has('#goal', '28.10')
    assert.match(await page.locator('.meter').getAttribute('aria-label'), /53\.7%/)
    await click('[data-delta="1"]')
    assert.match(await page.locator('.meter').getAttribute('aria-label'), /53\.3%/)
    await click('[data-delta="-1"]')
    assert.equal(await page.locator('#threshold').inputValue(), '45')
    assert.doesNotMatch(await page.locator('body').innerText(), /44\.00%|27\.68|1\.45%|324\.64/)
    await fit()
    await click('#reveal')
    await has('#headline', '未达标')
    await has('.summary', '+1.45%')
    await fit()
    await page.locator('.mc-canvas').press('Home')
    await has('.mc-active .mc-tip', '321.15')
    await fit()
    await click('[data-act=to-lesson]')
    assert.equal(await page.locator('#lesson').evaluate((el) => el === document.activeElement), true)
    await click('[data-act=save]')
    await has('#count', '1')
    await click('[data-act=revise]')
    await page.locator('#threshold').fill('40')
    await click('#reveal')
    await has('#headline', '已达标')
    await has('.summary', '+1.45%')
    await page.locator('#fault').selectOption('missing')
    await has('.summary', '无法判定')
    await page.reload()
    await has('#recalled', '反推')
    await click('[data-act=manual]')
    const fields = {
      name: '样本',
      at: '2025-05-08T14:30',
      price: '10',
      shares: '100',
      reason: '在手订单能按期交付',
      end: '2025-05-09',
      close: '12',
      event: '验收完成',
      eventDate: '2025-05-08',
      eventTime: '18:00',
      source: '模拟公告',
    }
    for (const [key, value] of Object.entries(fields)) await page.locator('[name=' + key + ']').fill(value)
    await click('#manual-form [type=submit]')
    assert.doesNotMatch(await page.locator('#main').innerText(), /验收完成|20\.00%/)
    await click('#manual-reveal')
    await has('#manual-later', '验收完成')
    await has('#manual-later', '20.00%')
    await fit()
    assert.deepEqual(errors, [])
    assert.deepEqual(remote, [])
    console.log(
      width +
        'px OK · 初始隔离、目标刻度、揭晓、行情提示、保存跳转、对照、缺失、刷新召回、手动复盘、无横向溢出，无 HTTP(S) 请求或脚本错误',
    )
    await page.close()
  }
} finally {
  await browser.close()
}
