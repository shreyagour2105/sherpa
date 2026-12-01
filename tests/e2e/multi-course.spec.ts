import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Axe samples real pixels, so run it after Ecto's ghost cursor has finished fading in. */
async function axeSettled(page: Page) {
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="ghost-cursor"]')].every((el) => el.getAttribute('data-ghost-state') === 'rest'))
  return new AxeBuilder({ page }).analyze()
}

test.describe('Sherpa multi-course simulators', () => {
  test('GitHub Essentials: explores repository with zero a11y violations', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await page.goto('/learn/github-explore-repo')
    await expect(page.getByRole('heading', { name: 'Open CONTRIBUTING.md' })).toBeVisible()
    expect((await axeSettled(page)).violations).toEqual([])

    await page.locator('[data-sherpa-target="github.file.guide"]').click()
    await expect(page.getByRole('heading', { name: 'Inspect src/index.ts' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('Git Fundamentals: runs git init, saves file, checks status, and persists progress', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await page.goto('/learn/git-init')
    await expect(page.getByRole('heading', { name: 'Initialize the repository' })).toBeVisible()
    const input = page.locator('[data-sherpa-target="git.terminal.input"]')
    await expect(input).toBeVisible()
    expect((await axeSettled(page)).violations).toEqual([])

    await input.fill('git init')
    await input.press('Enter')

    await expect(page.getByRole('heading', { name: 'Save a file to the working tree' })).toBeVisible()
    await page.locator('[data-sherpa-target="git.editor.save"]').click()

    await expect(page.getByRole('heading', { name: 'Inspect repository status' })).toBeVisible()
    await input.fill('git status')
    await input.press('Enter')

    await expect(page.getByText(/Lesson complete/i)).toBeVisible()
    await page.reload()
    await expect(page.getByText(/You completed this lesson before/i)).toBeVisible()
    expect(errors).toEqual([])
  })

  test('MATLAB and GNU Octave: evaluates arithmetic in command window with zero a11y violations', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await page.goto('/learn/octave-command-window')
    await expect(page.getByRole('heading', { name: 'Evaluate an arithmetic expression' })).toBeVisible()
    expect((await axeSettled(page)).violations).toEqual([])

    const input = page.locator('[data-sherpa-target="octave.command.input"]')
    await input.fill('2 + 3 * 4')
    await page.locator('[data-sherpa-target="octave.command.run"]').click()

    await expect(page.getByText('14').first()).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Override precedence with parentheses' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('Digital Electronics: loads AND gate lesson with zero a11y violations and Ecto answers questions', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await page.goto('/learn/de-and-gate')
    await expect(page.getByRole('region', { name: 'Digital Electronics Simulator' })).toBeVisible()
    expect((await axeSettled(page)).violations).toEqual([])

    await page.getByRole('button', { name: /ask ecto/i }).first().click()
    const input = page.getByLabel('Type a question for Ecto')
    const askBtn = page.getByRole('button', { name: 'Ask', exact: true })
    await input.fill('When does an AND gate output 1?')
    await askBtn.click()
    await expect(page.locator('section[aria-label="Ask Ecto"]')).toContainText(/AND gate|Select the AND gate/i)
    await expect(page.locator('section[aria-label="Ask Ecto"]')).not.toContainText('Request body failed validation')
    expect(errors).toEqual([])
  })
})
