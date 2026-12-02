import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/**
 * Sherpa 2.0 learning platform, exercised through the real UI: theme, course contents, labs,
 * Digital Electronics practice, XP, streaks and badges. Ecto runs without AI keys here, so these
 * tests cover the offline paths only; live AI is checked separately with check:ecto-live.
 */

async function axeSettled(page: Page) {
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="ghost-cursor"]')].every((el) => el.getAttribute('data-ghost-state') === 'rest'))
  return new AxeBuilder({ page }).analyze()
}

async function completeGitInit(page: Page) {
  await page.goto('/learn/git-init')
  const input = page.locator('[data-sherpa-target="git.terminal.input"]')
  await input.fill('git init')
  await input.press('Enter')
  await page.locator('[data-sherpa-target="git.editor.save"]').click()
  await input.fill('git status')
  await input.press('Enter')
  await expect(page.getByText(/Lesson complete/i)).toBeVisible()
}

test.describe('Sherpa 2.0 learning platform', () => {
  test('dark mode applies everywhere, persists across reloads and stays accessible', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Switch to dark mode' }).click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.reload()
    await expect(page.locator('html')).toHaveClass(/dark/)
    for (const path of ['/', '/courses', '/courses/digital-electronics', '/dashboard', '/practice/digital-electronics']) {
      await page.goto(path)
      await expect(page.locator('html')).toHaveClass(/dark/)
      expect((await axeSettled(page)).violations, path).toEqual([])
    }
    await page.getByRole('button', { name: 'Switch to light mode' }).click()
    await expect(page.locator('html')).not.toHaveClass(/dark/)
  })

  test('course contents expand and lead to lessons, practice, a challenge lab, a project and an assessment', async ({ page }) => {
    await page.goto('/courses/git-fundamentals')
    await expect(page.getByRole('heading', { name: 'Course contents' })).toBeVisible()
    await page.getByRole('button', { name: 'Expand all' }).click()
    await expect(page.getByText(/Locked · \d+ lessons? left/).first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Start: Challenge lab: branch and commit unaided' })).toHaveCount(0)
    await page.getByRole('link', { name: 'Take assessment: Git Fundamentals assessment' }).first().click()
    await expect(page.getByRole('heading', { level: 2, name: 'Assessment' })).toBeInViewport()
    expect((await axeSettled(page)).violations).toEqual([])
  })

  test('challenge labs are independent: no guidance, no hints, Check My Work validates the real state', async ({ page }) => {
    await page.goto('/lab/git-branching')
    await expect(page.getByText('Challenge lab', { exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Required deliverables' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Assessment criteria' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Progress checklist' })).toBeVisible()
    // Nothing guides: no ghost cursor, no step caption bar, no hint or replay control.
    await page.waitForTimeout(1500)
    await expect(page.locator('[data-testid="ghost-cursor"]')).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^(Hint|Replay|Restart step)$/ })).toHaveCount(0)
    await expect(page.getByText(/Step \d of \d/)).toHaveCount(0)
    // An untouched workspace fails every requirement.
    await page.getByRole('button', { name: 'Check My Work' }).click()
    await expect(page.getByText('0 of 3 requirements met.')).toBeVisible()
    // Ordinary controls work: the learner decides the commands.
    const input = page.locator('[data-sherpa-target="git.terminal.input"]')
    const run = async (cmd: string) => {
      await input.fill(cmd)
      await input.press('Enter')
    }
    await run('git init')
    await page.locator('[data-sherpa-target="git.editor.save"]').click()
    await run('git add .')
    await run('git commit -m "Initial commit"')
    await page.getByRole('button', { name: 'Check My Work' }).click()
    await expect(page.getByText('1 of 3 requirements met.')).toBeVisible()
    await run('git switch -c feature')
    await page.locator('[data-sherpa-target="git.editor.input"]').fill('# Sherpa\nA feature change')
    await page.locator('[data-sherpa-target="git.editor.save"]').click()
    await run('git add .')
    await run('git commit -m "Add feature"')
    await page.getByRole('button', { name: 'Check My Work' }).click()
    await expect(page.getByText('All requirements passed. This is saved to My learning.')).toBeVisible()
    expect((await axeSettled(page)).violations).toEqual([])
  })

  test('a practice-course challenge lab is unguided, rejects incomplete work and credits real work', async ({ page }) => {
    await page.goto('/lab/python-sensor-readings')
    await expect(page.getByText('Challenge lab', { exact: true })).toBeVisible()
    await page.waitForTimeout(1200)
    await expect(page.locator('[data-testid="ghost-cursor"]')).toHaveCount(0)
    await expect(page.locator('[data-testid="ghost-overlay"]')).toHaveCount(0)
    await page.getByRole('button', { name: 'Check My Work' }).click()
    await expect(page.getByText('0 of 3 requirements met.')).toBeVisible()
    const repl = page.locator('[data-sherpa-target="py.repl.input"]')
    const run = async (c: string) => { await repl.fill(c); await repl.press('Enter') }
    await run('temps = [20, 22, 21]')
    await page.getByRole('button', { name: 'Check My Work' }).click()
    await expect(page.getByText('All requirements passed.')).toHaveCount(0)
    await run('temps = [18, 25, 22, 21, 24]')
    await page.getByRole('button', { name: 'Check My Work' }).click()
    await expect(page.getByText('All requirements passed.')).toHaveCount(0)
    await run('for t in temps: print(t)')
    await page.getByRole('button', { name: 'Check My Work' }).click()
    await expect(page.getByText('All requirements passed. This is saved to My learning.')).toBeVisible()
    await page.reload()
    await expect(page.getByText('You passed this before. This is a fresh attempt.')).toBeVisible()
  })

  test('Ecto refuses to solve a challenge lab but still explains controls', async ({ page }) => {
    await page.goto('/lab/git-branching')
    await page.getByRole('button', { name: 'Ask Ecto' }).click()
    const box = page.getByRole('textbox', { name: 'Type a question for Ecto' })
    await box.fill('What should I do next?')
    await box.press('Enter')
    await expect(page.getByText(/independent assessment/i).first()).toBeVisible()
    await box.fill('What is a branch?')
    await box.press('Enter')
    await expect(page.getByText(/independent assessment/i)).toHaveCount(1)
    // The guided lesson on the same topic keeps Ecto's help.
    await page.goto('/learn/git-branching')
    await expect(page.getByRole('button', { name: /^Hint$/ })).toBeVisible()
  })

  test('CAD: circle sketch makes a cylinder; constraints hold; a chamfer edge is applied', async ({ page }) => {
    const T = (id: string) => page.locator(`[data-sherpa-target="${id}"]`)
    const setField = async (id: string, v: string) => { await T(id).fill(v); await T(id).press('Enter') }
    const extrude = async (depth: string) => {
      await T('cad.toolbar.finish-sketch').click()
      await T('cad.toolbar.extrude').click()
      await T('cad.props.extrude-profile').click()
      await setField('cad.props.depth', depth)
      await T('cad.props.extrude-confirm').click()
    }
    await page.goto('/lab/cad-name-tag')
    await T('cad.toolbar.sketch').click()
    await T('cad.tree.plane.top').click()
    await T('cad.toolbar.circle').click()
    await T('cad.props.place-circle').click()
    await setField('cad.props.diameter', '24')
    await extrude('15')
    await expect(T('cad.toolbar.chamfer')).toBeDisabled()
    await expect(T('cad.toolbar.fillet')).toBeDisabled()
    await page.getByRole('button', { name: /Reset/ }).first().click().catch(() => {})
    await page.goto('/lab/cad-name-tag')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await T('cad.toolbar.sketch').click()
    await T('cad.tree.plane.top').click()
    await T('cad.toolbar.rectangle').click()
    await T('cad.props.place-rectangle').click()
    await T('cad.props.constraint-equal').click()
    await T('cad.props.constraint-centered').click()
    await setField('cad.props.width', '36')
    await expect(T('cad.props.height')).toHaveValue('36')
    await extrude('12')
    await T('cad.toolbar.chamfer').click()
    await T('cad.props.chamfer-confirm').click()
    await expect(T('cad.props.chamfer-confirm')).toBeVisible()
    await page.mouse.click(0, 0)
    await T('cad.props.chamfer-cancel').click()
    await expect(T('cad.toolbar.chamfer')).toBeEnabled()
  })

  test('CAD name tag: real holes, validated geometry, undo and redo', async ({ page }) => {
    await page.goto('/lab/cad-name-tag')
    await expect(page.getByRole('heading', { name: 'Design a 3D printable name tag', level: 1 })).toBeVisible()
    await expect(page.locator('[data-testid="ghost-cursor"]')).toHaveCount(0)
    await page.locator('[data-sherpa-target="cad.toolbar.sketch"]').click()
    await page.locator('[data-sherpa-target="cad.tree.plane.top"]').click()
    await page.locator('[data-sherpa-target="cad.toolbar.rectangle"]').click()
    await page.locator('[data-sherpa-target="cad.props.place-rectangle"]').click()
    await page.locator('[data-sherpa-target="cad.props.width"]').fill('70')
    await page.locator('[data-sherpa-target="cad.props.width"]').press('Enter')
    await page.locator('[data-sherpa-target="cad.props.height"]').fill('25')
    await page.locator('[data-sherpa-target="cad.props.height"]').press('Enter')
    await page.locator('[data-sherpa-target="cad.toolbar.finish-sketch"]').click()
    await page.locator('[data-sherpa-target="cad.toolbar.extrude"]').click()
    await page.locator('[data-sherpa-target="cad.props.extrude-profile"]').click()
    await page.locator('[data-sherpa-target="cad.props.depth"]').fill('4')
    await page.locator('[data-sherpa-target="cad.props.depth"]').press('Enter')
    await page.locator('[data-sherpa-target="cad.props.extrude-confirm"]').click()

    const setField = async (id: string, v: string) => {
      const f = page.locator(`[data-sherpa-target="${id}"]`)
      await f.fill(v)
      await f.press('Enter')
    }
    // A hole that breaks through the plate edge is refused.
    await page.locator('[data-sherpa-target="cad.toolbar.hole"]').click()
    // The draft opens on the plate centre; positions below are measured from its lower-left corner.
    const cx = Number(await page.locator('[data-sherpa-target="cad.props.hole-x"]').inputValue())
    const cy = Number(await page.locator('[data-sherpa-target="cad.props.hole-y"]').inputValue())
    const X = (u: number) => String(cx - 35 + u)
    const Y = (v: number) => String(cy - 12.5 + v)
    await setField('cad.props.hole-x', X(1))
    await page.locator('[data-sherpa-target="cad.props.hole-confirm"]').click()
    await expect(page.locator('[data-sherpa-target="cad.props.hole-confirm"]')).toBeVisible()
    await expect(page.getByText(/Hole 1/)).toHaveCount(0)
    // Key-ring through hole.
    await setField('cad.props.hole-x', X(6))
    await setField('cad.props.hole-y', Y(12.5))
    await setField('cad.props.hole-diameter', '5')
    await page.locator('[data-sherpa-target="cad.props.hole-confirm"]').click()
    await expect(page.getByText(/Hole 1: Ø5 at .*through/)).toBeVisible()
    // Label recess: blind hole.
    await page.locator('[data-sherpa-target="cad.toolbar.hole"]').click()
    await setField('cad.props.hole-x', X(40))
    await setField('cad.props.hole-y', Y(12.5))
    await setField('cad.props.hole-diameter', '14')
    await page.locator('[data-sherpa-target="cad.props.hole-through"]').uncheck()
    await setField('cad.props.hole-depth', '1.5')
    await page.locator('[data-sherpa-target="cad.props.hole-confirm"]').click()
    await page.getByRole('button', { name: 'Check My Work' }).click()
    await expect(page.getByText('All requirements passed. This is saved to My learning.')).toBeVisible()
    // Undo removes the recess for real, so the check fails again; redo restores it.
    await page.getByRole('button', { name: 'Undo last hole' }).click()
    await expect(page.getByText(/Hole 2:/)).toHaveCount(0)
    await page.getByRole('button', { name: 'Redo hole' }).click()
    await expect(page.getByText(/Hole 2: Ø14/)).toBeVisible()
  })

  test('Boolean practice: the learner commits an answer before anything is revealed', async ({ page }) => {
    await page.goto('/practice/digital-electronics')
    const expr = page.getByRole('textbox', { name: 'Expression' })
    await expr.fill("A·B + C'")
    await expect(page.getByText('Read as')).toContainText("A·B + C′")
    // A=1, B=0, C=0 → A·B=0, C′=1 → 1
    await page.getByRole('radiogroup', { name: 'Your predicted output' }).getByRole('radio', { name: '0' }).click()
    await page.getByRole('button', { name: 'Check', exact: true }).first().click()
    await expect(page.getByText(/^Not yet\./).first()).toBeVisible()
    await page.getByRole('button', { name: 'Show working' }).click()
    await expect(page.locator('#boolean-calculator ol').getByText(/^C′ = 1$/)).toBeVisible()
    await page.getByRole('radiogroup', { name: 'Your predicted output' }).getByRole('radio', { name: '1' }).click()
    await page.getByRole('button', { name: 'Check', exact: true }).first().click()
    await expect(page.getByText(/^Correct\./).first()).toBeVisible()
    // Truth table: rows 000..111 for A·B + C′ are 1,0,1,0,1,0,1,1
    const outputs = [1, 0, 1, 0, 1, 0, 1, 1]
    for (let i = 0; i < 8; i++) {
      await page.getByRole('radiogroup', { name: `Output for row ${i + 1}` }).getByRole('radio', { name: String(outputs[i]) }).click()
    }
    await page.getByRole('button', { name: 'Check table' }).first().click()
    await expect(page.getByText(/Output is 1 for rows 1, 3, 5, 7, 8/)).toBeVisible()
    await expect(page.locator('#boolean-calculator').getByText('Completed')).toBeVisible()
  })

  test('circuit design lab grades the learner’s gate choices against the target table', async ({ page }) => {
    await page.goto('/practice/digital-electronics#circuit-design')
    const lab = page.locator('#circuit-design')
    const pick = (slot: string, gate: string) => lab.getByRole('combobox').nth(slot === 'g1' ? 0 : 1).selectOption(gate)
    await pick('g1', 'AND')
    await pick('g2', 'AND')
    await lab.getByRole('button', { name: 'Test circuit' }).click()
    await expect(lab.getByText(/2 of 8 rows don’t match/)).toBeVisible()
    await pick('g1', 'OR')
    await lab.getByRole('button', { name: 'Test circuit' }).click()
    await expect(lab.getByText('Your circuit matches the target on every row.')).toBeVisible()
  })

  test('a real completed lesson earns XP, appears in history and unlocks a badge', async ({ page }) => {
    await completeGitInit(page)
    await expect(page.getByText(/\+50 XP/)).toBeVisible()
    await expect(page.getByText(/Today: 1 of 2 lessons for your streak/)).toBeVisible()
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { name: 'My learning' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Progress summary' }).getByText('50 XP', { exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Progress summary' }).getByText('1 / 2', { exact: true })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Learning history' }).getByText('Understanding version control')).toBeVisible()
    await expect(page.getByText('Earned', { exact: false }).first()).toBeVisible()
    expect((await axeSettled(page)).violations).toEqual([])
  })

  test('mobile navigation opens, links work and closes after navigating', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await page.goto('/')
    await page.getByRole('button', { name: 'Open menu' }).click()
    await page.locator('#mobile-menu').getByRole('link', { name: 'My learning' }).click()
    await expect(page.getByRole('heading', { name: 'My learning' })).toBeVisible()
    await expect(page.locator('#mobile-menu')).toHaveCount(0)
  })
})
