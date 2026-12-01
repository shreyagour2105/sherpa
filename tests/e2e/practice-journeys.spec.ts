import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { PRACTICE_SOLUTIONS, type SolutionAction } from '../practiceSolutions'

/**
 * Every lesson on the ten practice simulators, played in the real UI the way a
 * learner follows the narration. At every step Ecto must point at something
 * visible, no error may be showing, and each step must advance to the next.
 */
const t = (page: Page, id: string) => page.locator(`[data-sherpa-target="${id}"]`).first()
const heading = (page: Page) => page.locator('section[aria-label=Narration] h2')

function stepTitles(id: string): string[] {
  const lesson = JSON.parse(readFileSync(new URL(`../../content/lessons/${id}.json`, import.meta.url), 'utf8')) as { steps: { title: string }[] }
  return lesson.steps.map((s) => s.title)
}

async function act(page: Page, a: SolutionAction) {
  const el = t(page, a.target)
  if (a.type === 'run') {
    await el.fill(a.value ?? '')
    await el.press('Enter')
  } else if (a.type === 'set_text') {
    await el.fill(a.value ?? '')
  } else {
    await el.click()
  }
}

test.describe('Practice simulators: every lesson can be finished in the UI', () => {
  for (const [lessonId, solution] of Object.entries(PRACTICE_SOLUTIONS)) {
    test(lessonId, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      const titles = stepTitles(lessonId)
      await page.goto(`/learn/${lessonId}`)
      for (let i = 0; i < titles.length; i++) {
        await expect(heading(page), `step ${i + 1}`).toHaveText(titles[i])
        await expect(page.getByTestId('ghost-cursor')).toBeVisible()
        await expect(page.locator('section[aria-label=Narration] [role=alert]')).toHaveCount(0)
        for (const a of solution[i]) await act(page, a)
      }
      await expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible()
      expect(errors).toEqual([])
    })
  }
})
