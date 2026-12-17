import test from 'node:test'
import assert from 'node:assert/strict'
import { validateFixture } from '../scripts/validate-fixture.mjs'
import { baseReport, interimReport } from '../site/data/before.mjs'
import { annualReport } from '../site/data/after.mjs'

test('构建前拦截单季冒充累计、年报回填基数、时点与原始网址错配', () => {
  const validate = (a, b) => validateFixture({ ...baseReport, ...a }, { ...interimReport, ...b }, annualReport)
  assert.doesNotThrow(() => validate({}, {}))
  assert.throws(() => validate({}, { yoy: 56.72 }), /前三季累计同比/)
  assert.throws(() => validate({}, { period: '2025-Q3' }), /证据 B/)
  assert.throws(() => validate({ url: annualReport.url }, {}), /证据 A/)
  assert.throws(() => validate({ published: annualReport.published }, {}), /证据 A/)
})
