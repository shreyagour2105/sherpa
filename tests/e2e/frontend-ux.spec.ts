import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

/** Member 2 journeys: navigation, catalogue honesty, workspace controls, accessibility. */
test.describe('Sherpa frontend journeys', () => {
  test('landing → catalogue → course → lesson, with no console errors or a11y violations', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))

    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stop watching tutorials. Start building.')
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Explore courses' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Explore courses' })).toBeVisible()
    await expect(page.getByRole('list', { name: 'Course list' }).getByRole('article')).toHaveCount(13)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

    // Every course is interactive now: its page lists real lessons.
    await page.getByRole('link', { name: 'Blender' }).click()
    await page.getByRole('button', { name: 'Expand all' }).click()
    await expect(page.locator('#contents-panel').getByRole('link', { name: /^Open lesson: / })).toHaveCount(3)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.getByRole('link', { name: '← All courses' }).click()

    await page.getByRole('link', { name: '3D CAD Fundamentals' }).click()
    // Course contents are collapsible (Sherpa 2.0); expand them to see every guided lesson.
    await page.getByRole('button', { name: 'Expand all' }).click()
    await expect(page.locator('#contents-panel').getByRole('link', { name: /^Open lesson: / })).toHaveCount(11)
    await page.locator('#contents-panel a[href="/learn/cad-sketch-extrude"]').click()
    await expect(page).toHaveURL(/\/learn\/cad-sketch-extrude$/)
    await expect(page.getByRole('heading', { name: 'Activate Sketch' })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('workspace: ghost lands on target, overlay never blocks clicks, reset asks first', async ({ page }) => {
    await page.goto('/learn/cad-sketch-extrude')
    const target = page.locator('[data-sherpa-target="cad.toolbar.sketch"]')
    await expect(page.getByTestId('ghost-cursor')).toBeVisible()
    await page.waitForTimeout(700)
    const t = (await target.boundingBox())!
    const c = (await page.getByTestId('ghost-cursor').boundingBox())!
    expect(Math.abs(c.x - (t.x + t.width / 2))).toBeLessThan(4)
    expect(Math.abs(c.y - (t.y + t.height / 2))).toBeLessThan(4)

    // The ghost demonstrates but never completes the step itself
    await page.waitForTimeout(1500)
    await expect(page.getByRole('heading', { name: 'Activate Sketch' })).toBeVisible()

    // Clicks pass through the overlay
    await target.click()
    await page.locator('[data-sherpa-target="cad.tree.plane.top"]').click()
    await expect(page.getByRole('heading', { name: 'Draw a rectangle' })).toBeVisible()
    await expect(page.locator('[aria-current="step"]')).toContainText('Draw a rectangle')

    await page.getByRole('button', { name: 'Reset lesson' }).click()
    await expect(page.getByRole('dialog', { name: 'Reset this lesson?' })).toBeVisible()
    await page.getByRole('button', { name: 'Keep going' }).click()
    await expect(page.getByRole('heading', { name: 'Draw a rectangle' })).toBeVisible()
    await page.getByRole('button', { name: 'Reset lesson' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Reset lesson' }).click()
    await expect(page.getByRole('heading', { name: 'Activate Sketch' })).toBeVisible()
  })

  test('tutor panel opens from the keyboard and offers contextual questions', async ({ page }) => {
    await page.goto('/learn/cad-sketch-extrude')
    const ask = page.getByRole('button', { name: 'Ask Ecto' })
    await ask.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('region', { name: 'Ask Ecto' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Type a question for Ecto' })).toBeFocused()
    await expect(page.getByRole('button', { name: 'Why does a part start as a flat sketch?' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('region', { name: 'Ask Ecto' })).toBeHidden()
  })

  test('reduced motion: the landing clip does not autoplay and the ghost jumps straight to the target', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.goto('/')
    const autoplay = await page.locator('video').evaluateAll((vs) => vs.map((v) => (v as HTMLVideoElement).autoplay))
    expect(autoplay.length).toBeGreaterThan(0)
    expect(autoplay.every((a) => a === false)).toBe(true)
    await page.goto('/learn/cad-sketch-extrude')
    await page.waitForTimeout(250)
    const t = (await page.locator('[data-sherpa-target="cad.toolbar.sketch"]').boundingBox())!
    const c = (await page.getByTestId('ghost-cursor').boundingBox())!
    expect(Math.abs(c.x - (t.x + t.width / 2))).toBeLessThan(4)
    await context.close()
  })

  test('unknown routes and lessons show helpful empty states', async ({ page }) => {
    await page.goto('/learn/does-not-exist')
    await expect(page.getByRole('heading', { name: 'This lesson isn’t available' })).toBeVisible()
    await page.goto('/nowhere')
    await expect(page.getByRole('heading', { name: 'This page doesn’t exist' })).toBeVisible()
  })

  test('curriculum sidebar expands modules, navigates next/previous, and runs practical mode without continuous ghost', async ({
    page,
  }) => {
    await page.goto('/learn/cad-orientation')
    await expect(page.getByRole('button', { name: /Module 1: Getting Started/i })).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByRole('button', { name: /Module 2: Sketching Fundamentals/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    )

    // Expand Module 2 and verify upcoming label
    await page.getByRole('button', { name: /Module 2: Sketching Fundamentals/i }).click()
    await expect(page.getByText('Drawing and dimensioning circles')).toBeVisible()

    // Navigate Next -> cad-camera-controls, then Previous -> cad-orientation
    await page.getByRole('link', { name: 'Next →' }).click()
    await expect(page).toHaveURL(/\/learn\/cad-camera-controls$/)
    await page.getByRole('link', { name: '← Previous' }).click()
    await expect(page).toHaveURL(/\/learn\/cad-orientation$/)

    // Practical exercise: no continuous ghost cursor initially
    await page.goto('/learn/cad-mounting-bracket')
    await expect(page.getByRole('heading', { name: 'Create an 80 × 50 mm sketch on the Top plane' })).toBeVisible()
    await expect(page.getByTestId('ghost-cursor')).toHaveCount(0)
  })
})
