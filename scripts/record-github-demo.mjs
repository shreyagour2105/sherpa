// Records the landing-page clip for GitHub Essentials from the real simulator.
// Usage: npm run dev -w frontend (port 5173), then: node scripts/record-github-demo.mjs
// Output: frontend/public/media/sherpa-github-lesson.webm and .jpg (poster)
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const BASE = process.env.SHERPA_URL ?? 'http://localhost:5173'
const OUT = 'frontend/public/media'
const raw = mkdtempSync(join(tmpdir(), 'sherpa-gh-rec-'))
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' })
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
await context.addInitScript(() => {
  window.addEventListener('DOMContentLoaded', () => {
    const dot = document.createElement('div')
    dot.setAttribute('aria-hidden', 'true')
    dot.style.cssText =
      'position:fixed;z-index:99;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#252923;border:2px solid #fff;pointer-events:none;left:-20px;top:-20px;transition:transform .1s'
    document.body.appendChild(dot)
    window.addEventListener('mousemove', (e) => {
      dot.style.left = `${e.clientX}px`
      dot.style.top = `${e.clientY}px`
    })
    window.addEventListener('mousedown', () => (dot.style.transform = 'scale(.7)'))
    window.addEventListener('mouseup', () => (dot.style.transform = 'scale(1)'))
  })
})
const page = await context.newPage()
const frames = []
const cdp = await context.newCDPSession(page)
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const file = join(raw, `f${String(frames.length).padStart(5, '0')}.jpg`)
  writeFileSync(file, Buffer.from(data, 'base64'))
  frames.push({ file, t: metadata.timestamp })
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})

const wait = (ms) => page.waitForTimeout(ms)
const sel = (id) => `[data-sherpa-target="${id}"]`
const click = async (id) => {
  const box = await page.locator(sel(id)).first().boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 16 })
  await wait(200)
  await page.mouse.down()
  await page.mouse.up()
}
const type = async (id, text) => {
  await click(id)
  await page.locator(sel(id)).first().pressSequentially(text, { delay: 45 })
}

await page.goto(`${BASE}/learn/github-fix-issue`)
await page.locator(sel('gh.tab.issues')).waitFor()
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: 1280, maxHeight: 800, everyNthFrame: 1 })
await page.mouse.move(900, 600)
await wait(2200)
await click('gh.tab.issues')
await wait(500)
await click('gh.issues.item-1')
await wait(1800)
await click('gh.tab.code')
await wait(500)
await click('gh.branch.menu')
await type('gh.branch.input', 'fix-readme-typo')
await click('gh.branch.create')
await wait(500)
await click('gh.files.readme')
await wait(400)
await click('gh.file.edit')
await wait(400)
const editor = page.locator(sel('gh.editor'))
await editor.fill((await editor.inputValue()).replace('Welcom to', 'Welcome to'))
await wait(700)
await click('gh.commit.open')
await type('gh.commit.message', 'Fix typo in README')
await click('gh.commit.confirm')
await wait(1600)
await click('gh.pr.compare-banner')
await wait(400)
await type('gh.pr.body', 'Fixes #1')
await click('gh.pr.create')
await wait(1400)
await click('gh.pr.tab-checks')
await wait(1500)
await click('gh.pr.tab-conversation')
await wait(400)
await click('gh.pr.merge')
await wait(300)
await click('gh.pr.merge-confirm')
await page.mouse.move(1100, 700, { steps: 10 })
await wait(2800)
await cdp.send('Page.stopScreencast')
await context.close()
await browser.close()

const list = frames
  .map((f, i) => `file '${f.file}'\nduration ${Math.max(0.02, (frames[i + 1]?.t ?? f.t + 2) - f.t).toFixed(3)}`)
  .join('\n')
const concat = join(raw, 'frames.txt')
writeFileSync(concat, `${list}\nfile '${frames.at(-1).file}'\n`)
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', concat, '-vf', 'fps=25,scale=1280:-2', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '40', '-row-mt', '1', '-an', `${OUT}/sherpa-github-lesson.webm`])
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', frames.at(-1).file, '-q:v', '4', `${OUT}/sherpa-github-lesson.jpg`])
console.log(`Wrote ${OUT}/sherpa-github-lesson.webm and .jpg`)
