import assert from 'node:assert/strict'

// These expectations are specific to this publicly documented example. Check
// before bundling so a future filing or single quarter cannot silently replace it.
export function validateFixture(base, interim, annual) {
  const expected = [
    [base, 'A', '2024-FY', '2025-02-25', '1222627630', 6, 4186794650.06],
    [interim, 'B', '2025-YTD-Q3', '2025-10-23', '1224724978', 2, 3260860919.93],
    [annual, 'C', '2025-FY', '2026-03-10', '1225002186', 17, 6028985966.48],
  ]
  for (const [report, id, period, day, pdf, page, value] of expected) {
    const url = 'https://static.cninfo.com.cn/finalpage/' + day + '/' + pdf + '.PDF#page=' + page
    assert.deepEqual(
      [report.id, report.period, report.published, report.url, report.value],
      [id, period, day, url, value],
      '请核对证据 ' + id + ' 的来源、期间、公告日及金额',
    )
  }
  assert.equal(interim.yoy, 39.67, '证据 B 应使用前三季累计同比，请勿改用单季增速')
}
