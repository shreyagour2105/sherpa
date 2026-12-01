import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/**
 * Niharika's Digital Electronics course, played in the real UI after merging it
 * into the shared workspace: every step advances, Ecto points at something
 * visible, and the course page carries the quiz.
 */
const t = (page: Page, id: string) => page.locator(`[data-sherpa-target="${id}"]`).first()
const heading = (page: Page) => page.locator('section[aria-label=Narration] h2')

async function step(page: Page, title: string) {
  await expect(heading(page)).toHaveText(title)
  await expect(page.getByTestId('ghost-cursor')).toBeVisible()
  await expect(page.locator('section[aria-label=Narration] [role=alert]')).toHaveCount(0)
}
async function sw(page: Page, which: 'a' | 'b', on: boolean) {
  const el = t(page, `de.switch.${which}`)
  if ((await el.getAttribute('aria-pressed')) !== String(on)) await el.click()
}
const done = (page: Page) => expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible()

test.describe('Digital Electronics course (merged from feat/electronics-content-security)', () => {
  test('AND gate', async ({ page }) => {
    await page.goto('/learn/de-and-gate')
    await step(page, 'Select the AND gate')
    await t(page, 'de.gate.and').click()
    await step(page, 'Turn Switch A ON (1)')
    await sw(page, 'a', true)
    await step(page, 'Turn Switch B ON (1) as well')
    await sw(page, 'b', true)
    await done(page)
  })

  test('OR and NOT gates', async ({ page }) => {
    await page.goto('/learn/de-or-not-gates')
    await step(page, 'Switch to the OR gate')
    await t(page, 'de.gate.or').click()
    await step(page, 'Turn at least one switch ON')
    await sw(page, 'a', true)
    await step(page, 'Switch to the NOT gate')
    await t(page, 'de.gate.not').click()
    await step(page, 'Flip Switch A to test inversion')
    await t(page, 'de.switch.a').click()
    await done(page)
  })

  test('NAND, NOR and XOR', async ({ page }) => {
    await page.goto('/learn/de-nand-nor-xor')
    await step(page, 'Select the NAND gate')
    await t(page, 'de.gate.nand').click()
    await step(page, 'Find when NAND turns OFF (1, 1)')
    await sw(page, 'a', true)
    await sw(page, 'b', true)
    await step(page, 'Compare with the NOR gate')
    await t(page, 'de.gate.nor').click()
    await step(page, 'Select the XOR gate')
    await t(page, 'de.gate.xor').click()
    await step(page, 'Make the inputs different (1 and 0)')
    await sw(page, 'b', false)
    await done(page)
  })

  test('truth tables', async ({ page }) => {
    await page.goto('/learn/de-truth-tables')
    await step(page, 'Select the AND gate to inspect')
    await t(page, 'de.gate.and').click()
    await step(page, 'Test all 4 combinations (00, 01, 10, 11)')
    // The step completes the moment the fourth combination is seen, so stop there.
    for (const [a, b] of [[false, false], [false, true], [true, false], [true, true]] as const) {
      if ((await heading(page).textContent()) !== 'Test all 4 combinations (00, 01, 10, 11)') break
      await sw(page, 'a', a)
      if ((await heading(page).textContent()) !== 'Test all 4 combinations (00, 01, 10, 11)') break
      await sw(page, 'b', b)
    }
    await step(page, 'Generate and verify the truth table')
    await t(page, 'de.truth-table.generate').click()
    await done(page)
  })

  test('half-adder, then the course quiz', async ({ page }) => {
    await page.goto('/learn/de-half-adder')
    await step(page, 'Switch to Half-Adder mode')
    await t(page, 'de.mode.half-adder').click()
    await step(page, 'Test 1 + 0 (Sum = 1, Carry = 0)')
    await sw(page, 'b', false)
    await sw(page, 'a', true)
    await step(page, 'Test 1 + 1 (Sum = 0, Carry = 1)')
    await sw(page, 'b', true)
    await step(page, 'Generate the Half-Adder truth table')
    await t(page, 'de.truth-table.generate').click()
    await done(page)
    await expect(page.getByText('take the 15-question quiz')).toBeVisible()
    await page.getByRole('link', { name: 'Back to course' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Digital Electronics' })).toBeVisible()
    await expect(page.getByRole('link', { name: /^(Open lesson|Practice again)$/ })).toHaveCount(5)
    await expect(page.getByText(/quiz/i).first()).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })

  test('lesson page has no accessibility violations', async ({ page }) => {
    await page.goto('/learn/de-and-gate')
    await expect(page.getByTestId('ghost-cursor')).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })
})
