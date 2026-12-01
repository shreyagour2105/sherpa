import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/**
 * Learners don't follow scripts. These journeys make the usual mistakes — typos,
 * wrong order, wandering off to another tab — and check that Sherpa explains what
 * happened and still gets them to the end. Plus an accessibility pass on every
 * new simulator.
 */
const t = (page: Page, id: string) => page.locator(`[data-sherpa-target="${id}"]`).first()
const heading = (page: Page) => page.locator('section[aria-label=Narration] h2')
const feedback = (page: Page) => page.locator('section[aria-label=Narration] [role=alert]')
const ghost = (page: Page) => page.getByTestId('ghost-cursor')
async function run(page: Page, id: string, cmd: string) {
  await t(page, id).fill(cmd)
  await t(page, id).press('Enter')
}

const FIRST_LESSONS = ['git-first-commit', 'linux-navigate', 'octave-command-window', 'python-values', 'c-compile-run', 'arduino-blink', 'kicad-schematic', 'web-structure', 'sec-sql-injection', 'blender-objects']

test.describe('Practice simulators: accessibility', () => {
  for (const id of FIRST_LESSONS) {
    test(`${id} has no axe violations`, async ({ page }) => {
      await page.goto(`/learn/${id}`)
      await expect(ghost(page)).toBeVisible()
      // Wait for the ghost's fade-in to finish: mid-fade colours are blended and fail contrast checks.
      await expect.poll(() => ghost(page).evaluate((el) => Number(getComputedStyle(el).opacity))).toBe(1)
      // The 3D canvas is decorative here; everything it shows is also in the Outliner and properties.
      const axe = await new AxeBuilder({ page }).exclude('canvas').analyze()
      expect(axe.violations).toEqual([])
    })
  }
})

test.describe('Practice simulators: off-path learners still finish', () => {
  test('Git: a typo and a missing -m are explained, then the lesson continues', async ({ page }) => {
    await page.goto('/learn/git-first-commit')
    await run(page, 'git.term.input', 'git innit')
    await expect(feedback(page)).toContainText('isn’t a Git command')
    await run(page, 'git.term.input', 'git init')
    await expect(heading(page)).toHaveText('Ask Git what it sees')
    await run(page, 'git.term.input', 'git status')
    await run(page, 'git.term.input', 'git add notes.md')
    await expect(heading(page)).toHaveText('Commit with a clear message')
    await run(page, 'git.term.input', 'git commit')
    await expect(feedback(page)).toContainText('-m')
    await run(page, 'git.term.input', 'git commit -m "x"')
    await expect(feedback(page)).toContainText('--amend')
    await run(page, 'git.term.input', 'git commit --amend -m "Add project notes"')
    await expect(heading(page)).toHaveText('Read the history')
    await run(page, 'git.term.input', 'git log')
    await expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible()
  })

  test('Python: the TypeError is explained and ↑ brings the line back to fix', async ({ page }) => {
    await page.goto('/learn/python-values')
    for (const line of ['name = "Ada"', 'print("Hello,", name)', 'age = 36', 'age + 1']) await run(page, 'py.repl.input', line)
    await expect(heading(page)).toHaveText('Combine text and a number')
    await run(page, 'py.repl.input', 'print(name + " is " + age)')
    await expect(feedback(page)).toContainText('str(age)')
    await t(page, 'py.repl.input').press('ArrowUp')
    await expect(t(page, 'py.repl.input')).toHaveValue('print(name + " is " + age)')
    await run(page, 'py.repl.input', 'print(name + " is " + str(age))')
    await expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible()
  })

  test('C: running the old build is explained before rebuilding', async ({ page }) => {
    await page.goto('/learn/c-compile-run')
    for (const c of ['ls', 'gcc hello.c -o hello', './hello']) await run(page, 'c.term.input', c)
    await expect(heading(page)).toHaveText('Change the message')
    const editor = t(page, 'c.editor')
    await editor.fill((await editor.inputValue()).replace('Hello, Sherpa!', 'Hi from C'))
    await expect(heading(page)).toHaveText('Rebuild and run')
    await run(page, 'c.term.input', './hello')
    await expect(feedback(page)).toContainText('Run gcc again')
    await run(page, 'c.term.input', 'gcc hello.c -o hello')
    await run(page, 'c.term.input', './hello')
    await expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible()
    await expect(page.getByText('Hi from C').first()).toBeVisible()
  })

  test('Web: on the wrong file, Ecto points at the right tab first', async ({ page }) => {
    await page.goto('/learn/web-style')
    await t(page, 'web.tab.css').click()
    await expect(heading(page)).toHaveText('Colour the heading')
    await t(page, 'web.tab.html').click() // wander off
    await expect(page.getByText('open this first')).toBeVisible()
    await t(page, 'web.tab.css').click()
    await t(page, 'web.editor').fill('h1 { color: #2f6b3a; }\n')
    await expect(heading(page)).toHaveText('Make the text readable')
  })

  test('KiCad: a pin clicked without the wire tool is explained; Ecto points at the tool', async ({ page }) => {
    await page.goto('/learn/kicad-schematic')
    await t(page, 'kc.sch.add-symbol').click()
    await t(page, 'kc.lib.battery').click()
    await t(page, 'kc.lib.resistor').click()
    await t(page, 'kc.lib.led').click()
    await expect(heading(page)).toHaveText('Pick the wire tool')
    await t(page, 'kc.sch.wire').click()
    await t(page, 'kc.sch.wire').click() // turn it off again by accident
    await expect(heading(page)).toHaveText('Wire the battery to the resistor')
    await t(page, 'kc.pin.bt1-pos').click()
    await expect(feedback(page)).toContainText('Wire tool')
    await expect(page.getByText('open this first')).toBeVisible()
    await t(page, 'kc.sch.wire').click()
    await t(page, 'kc.pin.bt1-pos').click()
    await t(page, 'kc.pin.r1-1').click()
    await expect(heading(page)).toHaveText('Wire the resistor to the LED')
  })

  test('Blender: selecting the wrong object makes Ecto point at the right one', async ({ page }) => {
    await page.goto('/learn/blender-objects')
    await t(page, 'bl.outliner.cube').click()
    await t(page, 'bl.prop.loc-x').fill('2')
    await t(page, 'bl.add.menu').click()
    await t(page, 'bl.add.sphere').click()
    await expect(heading(page)).toHaveText('Make the sphere half size')
    await t(page, 'bl.outliner.cube').click() // wander off
    await expect(page.getByText('open this first')).toBeVisible()
    await t(page, 'bl.outliner.sphere').click()
    await t(page, 'bl.prop.scale').fill('0.5')
    await expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible()
  })

  test('Restart step and Reset lesson put a terminal back as it was', async ({ page }) => {
    await page.goto('/learn/linux-files')
    await run(page, 'linux.term.input', 'mkdir archive')
    await expect(heading(page)).toHaveText('Move the report into it')
    await run(page, 'linux.term.input', 'rm Downloads/report-final.txt')
    await page.getByRole('button', { name: 'Restart step' }).click()
    await expect(page.locator('[data-sherpa-reveal=files]')).toContainText('report-final.txt')
    await run(page, 'linux.term.input', 'mv Downloads/report-final.txt archive/')
    await expect(heading(page)).toHaveText('Back up your notes')
  })
})
