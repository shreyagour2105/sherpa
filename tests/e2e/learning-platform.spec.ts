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
    await expect(page.getByRole('link', { name: 'Start: Challenge lab: branch and commit unaided' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Start: Final project: complete Git workflow' })).toBeVisible()
    await page.getByRole('link', { name: 'Take assessment: Git Fundamentals assessment' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Assessment' })).toBeInViewport()
    expect((await axeSettled(page)).violations).toEqual([])
  })

  test('challenge labs give a task list, no automatic demonstration, and escalating hints', async ({ page }) => {
    await page.goto('/lab/git-branching')
    await expect(page.getByText('Challenge lab', { exact: true })).toBeVisible()
    await expect(page.getByText(/^Task 1 of /)).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(page.locator('[data-testid="ghost-cursor"]')).toHaveCount(0)
    const hint = page.getByRole('button', { name: /hint/i }).first()
    await hint.click()
    await expect(page.getByText(/Nudge \(1 of 3\):/)).toBeVisible()
    await hint.click()
    await expect(page.getByText(/Clue \(2 of 3\):/)).toBeVisible()
    await hint.click()
    await expect(page.getByText(/Demonstration \(3 of 3\):/)).toBeVisible()
    await expect(page.locator('[data-testid="ghost-cursor"]')).toHaveCount(1)
    // The contents menu in the player shows where the lab sits in the course.
    await page.getByRole('button', { name: 'Contents' }).click()
    await expect(page.getByRole('link', { name: /Challenge lab: branch and commit unaided/ })).toHaveAttribute('aria-current', 'page')
    expect((await axeSettled(page)).violations).toEqual([])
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
