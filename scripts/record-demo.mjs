// Records the landing-page product clip from the real CAD lesson.
// Usage: npm run dev -w frontend (port 5173), then: node scripts/record-demo.mjs
// Output: frontend/public/media/sherpa-cad-lesson.webm and .jpg (poster)
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const BASE = process.env.SHERPA_URL ?? 'http://localhost:5173'
const OUT = 'frontend/public/media'
const raw = mkdtempSync(join(tmpdir(), 'sherpa-rec-'))
mkdirSync(OUT, { recursive: true })

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl'],
})
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
// Headless recordings don't show the OS pointer, so draw the learner's mouse as a small dark dot.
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

// Capture frames with Chrome's screencast (no extra binaries), encode with system ffmpeg.
const frames = []
const cdp = await context.newCDPSession(page)
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  const file = join(raw, `f${String(frames.length).padStart(5, '0')}.jpg`)
  writeFileSync(file, Buffer.from(data, 'base64'))
  frames.push({ file, t: metadata.timestamp })
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
const startRecording = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: 1280, maxHeight: 800, everyNthFrame: 1 })
const wait = (ms) => page.waitForTimeout(ms)
const learnerClick = async (selector) => {
  const box = await page.locator(selector).boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 })
  await wait(250)
  await page.mouse.down()
  await page.mouse.up()
}

await page.goto(`${BASE}/learn/cad-sketch-extrude`)
await page.locator('canvas').waitFor()
await startRecording()
await page.mouse.move(900, 600)
await wait(2600) // Ecto demonstrates Sketch
await learnerClick('[data-sherpa-target="cad.toolbar.sketch"]')
await wait(700)
await learnerClick('[data-sherpa-target="cad.tree.plane.top"]')
await wait(2400) // Ecto demonstrates Rectangle
await learnerClick('[data-sherpa-target="cad.toolbar.rectangle"]')
await wait(500)
const canvas = await page.locator('canvas').boundingBox()
const cx = canvas.x + canvas.width / 2
const cy = canvas.y + canvas.height / 2
await page.mouse.move(cx - 60, cy - 40, { steps: 14 })
await page.mouse.down()
await page.mouse.move(cx + 60, cy + 40, { steps: 24 })
await page.mouse.up()
await wait(500)
for (const [target, value] of [['cad.props.width', '60'], ['cad.props.height', '40']]) {
  await learnerClick(`[data-sherpa-target="${target}"]`)
  await page.locator(`[data-sherpa-target="${target}"]`).fill(value)
  await page.keyboard.press('Enter')
  await wait(400)
}
await learnerClick('[data-sherpa-target="cad.toolbar.finish-sketch"]')
await wait(2400) // Ecto demonstrates Extrude
await learnerClick('[data-sherpa-target="cad.toolbar.extrude"]')
await wait(400)
await learnerClick('[data-sherpa-target="cad.props.extrude-profile"]')
await wait(400)
await learnerClick('[data-sherpa-target="cad.props.depth"]')
await page.locator('[data-sherpa-target="cad.props.depth"]').fill('20')
await page.keyboard.press('Enter')
await wait(400)
await learnerClick('[data-sherpa-target="cad.props.extrude-confirm"]')
await page.mouse.move(1100, 700, { steps: 10 })
await wait(3000)
await cdp.send('Page.stopScreencast')
await context.close()
await browser.close()

// Screencast frames arrive only when the screen changes: hold each frame until the next one.
const list = frames
  .map((f, i) => `file '${f.file}'\nduration ${Math.max(0.02, (frames[i + 1]?.t ?? f.t + 2) - f.t).toFixed(3)}`)
  .join('\n')
const concat = join(raw, 'frames.txt')
writeFileSync(concat, `${list}\nfile '${frames.at(-1).file}'\n`)
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', concat, '-vf', 'fps=25,scale=1280:-2', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '40', '-row-mt', '1', '-an', `${OUT}/sherpa-cad-lesson.webm`])
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', frames.at(-1).file, '-q:v', '4', `${OUT}/sherpa-cad-lesson.jpg`])
console.log(`Wrote ${OUT}/sherpa-cad-lesson.webm and .jpg`)
