import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { validateFixture } from './validate-fixture.mjs'
import { baseReport, interimReport } from '../site/data/before.mjs'
import { annualReport } from '../site/data/after.mjs'

validateFixture(baseReport, interimReport, annualReport)
const text = (path) => readFile(path, 'utf8')
const [{ outputFiles }, template, css, marketCss, logo] = await Promise.all([
  build({
    entryPoints: ['site/app.mjs'],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    write: false,
    minify: true,
    target: ['es2021'],
    legalComments: 'none',
    charset: 'utf8',
  }),
  text('site/index.html'),
  text('site/styles.css'),
  text('site/market-chart.css'),
  readFile('site/logo.svg'),
])
const tag = 'data:image/svg+xml;base64,' + logo.toString('base64')
const html = template
  .replace(
    '<meta charset="utf-8">',
    `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">`,
  )
  .replaceAll('./logo.svg', tag)
  .replace('<link rel="stylesheet" href="./market-chart.css">', () => '<style>' + marketCss + '</style>')
  .replace('<a href="./" class="brand">', '<a href="" class="brand">')
  .replace('<link rel="stylesheet" href="./styles.css">', () => '<style>' + css + '</style>')
  .replace(
    '<script src="./app.mjs" type="module"></script>',
    () => '<script>' + outputFiles[0].text.replace(/<\/script/gi, '<\\/script') + '</script>',
  )
if (html.includes('="./') && /(?:src|href)="\.\/.+?\.(?:css|mjs|svg)"/.test(html))
  throw Error('检测到未打包的站内资源')
await mkdir('dist', { recursive: true })
await writeFile('dist/回到当时.html', html)
console.log('dist/回到当时.html', Buffer.byteLength(html), 'bytes')
