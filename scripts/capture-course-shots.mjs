// Captures a screenshot of each practice-simulator course mid-lesson for the landing showcase.
// Usage: start the frontend (npm run dev -w frontend -- --port 5180), then
//   node scripts/capture-course-shots.mjs [baseUrl]
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:5180'
const T = (id) => `[data-sherpa-target="${id}"]`
const run = (id, v) => ({ run: id, v })
const click = (id) => ({ click: id })
const fill = (id, v) => ({ fill: id, v })

const SHOTS = {
  'digital-electronics': ['de-half-adder', [click('de.mode.half-adder'), click('de.switch.a')]],
  'git-fundamentals': ['git-first-commit', [run('git.term.input', 'git init'), run('git.term.input', 'git status'), run('git.term.input', 'git add notes.md'), run('git.term.input', 'git status')]],
  'numerical-computing': ['octave-plot', [run('octave.cmd.input', 'x = linspace(0, 2*pi, 50);'), run('octave.cmd.input', 'y = sin(x);'), run('octave.cmd.input', 'plot(x, y)'), run('octave.cmd.input', "xlabel('Time (s)')")]],
  'python-for-engineers': ['python-lists', [run('py.repl.input', 'temps = [21, 23, 19, 25]'), run('py.repl.input', 'len(temps)'), run('py.repl.input', 'temps.append(22)'), run('py.repl.input', 'sum(temps) / len(temps)')]],
  'c-programming': ['c-fix-errors', [run('c.term.input', 'gcc hello.c -o hello')]],
  'arduino-basics': ['arduino-timing', [click('ard.upload')]],
  'pcb-design': ['kicad-schematic', [click('kc.sch.add-symbol'), click('kc.lib.battery'), click('kc.lib.resistor'), click('kc.lib.led'), click('kc.sch.add-symbol'), click('kc.sch.wire'), click('kc.pin.bt1-pos'), click('kc.pin.r1-1'), click('kc.pin.r1-2'), click('kc.pin.d1-a')]],
  'linux-command-line': ['linux-pipes', [run('linux.term.input', 'man grep'), run('linux.term.input', 'grep ERROR logs/app.log'), run('linux.term.input', 'grep ERROR logs/app.log | wc -l')]],
  'web-development': ['web-structure', [fill('web.editor', '<!DOCTYPE html>\n<html lang="en">\n  <head>\n    <title>My first page</title>\n  </head>\n  <body>\n    <h1>Hello, web</h1>\n    <p>This is my first web page.</p>\n    <a href="https://developer.mozilla.org">MDN Web Docs</a>\n  </body>\n</html>\n')]],
  'cybersecurity-fundamentals': ['sec-sql-injection', [fill('sec.login.user', 'sam'), fill('sec.login.pass', 'guess'), click('sec.login.submit'), click('sec.view.logs'), click('sec.view.app'), fill('sec.login.user', "' OR '1'='1"), fill('sec.login.pass', 'x'), click('sec.login.submit'), click('sec.view.logs')]],
  blender: ['blender-modeling', [click('bl.outliner.cube'), click('bl.prop.tab-modifiers'), click('bl.mod.add-bevel'), fill('bl.mod.segments', '3'), click('bl.outliner.sphere')]],
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome' })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
for (const [course, [lesson, steps]] of Object.entries(SHOTS)) {
  await page.goto(`${base}/learn/${lesson}`)
  await page.waitForSelector('[data-sherpa-target]')
  await page.waitForTimeout(600)
  for (const s of steps) {
    if (s.run) {
      await page.locator(T(s.run)).fill(s.v)
      await page.locator(T(s.run)).press('Enter')
    } else if (s.fill) await page.locator(T(s.fill)).first().fill(s.v)
    else await page.locator(T(s.click)).first().click()
    await page.waitForTimeout(120)
  }
  await page.waitForTimeout(1300)
  await page.screenshot({ path: `frontend/public/media/sherpa-${course}.jpg`, type: 'jpeg', quality: 80 })
  console.log('captured', course)
}
await browser.close()
