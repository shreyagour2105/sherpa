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
    await expect(page.getByRole('list', { name: 'Course list' }).getByRole('listitem')).toHaveCount(12)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

    // An upcoming course opens a syllabus preview, never a lesson
    await page.getByRole('link', { name: 'Blender' }).click()
    await expect(page.getByText('This course is a syllabus preview.')).toBeVisible()
    await page.getByRole('link', { name: '← All courses' }).click()

    await page.getByRole('link', { name: '3D CAD Fundamentals' }).click()
    await page.getByRole('link', { name: 'Open lesson' }).last().click()
    await expect(page).toHaveURL(/\/learn\/cad-sketch-extrude$/)
    await expect(page.getByRole('heading', { name: 'Start a sketch on the Top plane' })).toBeVisible()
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
    await expect(page.getByRole('heading', { name: 'Start a sketch on the Top plane' })).toBeVisible()

    // Clicks pass through the overlay
    await target.click()
    await page.locator('[data-sherpa-target="cad.tree.plane.top"]').click()
    await expect(page.getByRole('heading', { name: 'Draw a 60 × 40 mm rectangle' })).toBeVisible()
    await expect(page.locator('[aria-current="step"]')).toContainText('Draw a 60 × 40 mm rectangle')

    await page.getByRole('button', { name: 'Reset lesson' }).click()
    await expect(page.getByRole('dialog', { name: 'Reset this lesson?' })).toBeVisible()
    await page.getByRole('button', { name: 'Keep going' }).click()
    await expect(page.getByRole('heading', { name: 'Draw a 60 × 40 mm rectangle' })).toBeVisible()
    await page.getByRole('button', { name: 'Reset lesson' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Reset lesson' }).click()
    await expect(page.getByRole('heading', { name: 'Start a sketch on the Top plane' })).toBeVisible()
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
    expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.autoplay)).toBe(false)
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
})

test('orientation lesson: orbit, pan, zoom, reset view and planes all advance', async ({ page }) => {
  await page.goto('/learn/cad-orientation')
  const canvas = page.locator('canvas')
  await canvas.waitFor()
  const box = (await canvas.boundingBox())!
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  const heading = page.locator('section[aria-label=Narration] h2')
  const drag = async (button: 'left' | 'right') => {
    await page.mouse.move(cx, cy)
    await page.mouse.down({ button })
    await page.mouse.move(cx + 110, cy + 30, { steps: 10 })
    await page.mouse.up({ button })
  }
  await drag('left')
  await expect(heading).toHaveText('Pan the view')
  await drag('right')
  await expect(heading).toHaveText('Zoom in and out')
  await page.mouse.move(cx, cy)
  await page.mouse.wheel(0, -300)
  await expect(heading).toHaveText('Reset the view')
  await page.locator('[data-sherpa-target="cad.toolbar.reset-view"]').click()
  await expect(heading).toHaveText('Meet the reference planes')
  await page.locator('[data-sherpa-target="cad.tree.plane.top"]').click()
  await expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible()
})
