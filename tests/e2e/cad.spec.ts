import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.describe('Sherpa CAD 3-step lesson', () => {
  test('completes sketch, rectangle drag, dimensioning, and extrusion in Chrome', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })

    await page.goto('/lessons/cad-sketch-extrude')
    await expect(page.getByRole('heading', { name: 'Start a sketch on the Top plane' })).toBeVisible()

    const canvas = page.locator('canvas')
    await expect(canvas).toBeVisible()
    await expect(async () => {
      const b = await canvas.boundingBox()
      expect(b).not.toBeNull()
      expect(b!.width).toBeGreaterThan(200)
      expect(b!.height).toBeGreaterThan(200)
    }).toPass({ timeout: 5_000 })
    const box = (await canvas.boundingBox())!

    await page.screenshot({ path: 'test-results/cad-initial.png' })

    // Accessibility check
    const axe = await new AxeBuilder({ page }).analyze()
    expect(axe.violations).toEqual([])

    // Step 1: Start Sketch and pick Top plane
    await page.locator('[data-sherpa-target="cad.toolbar.sketch"]').click()
    await page.locator('[data-sherpa-target="cad.tree.plane.top"]').click()
    await expect(page.getByRole('heading', { name: 'Draw a 60 × 40 mm rectangle' })).toBeVisible()

    // Step 2: Select Rectangle tool and drag on the 3D canvas
    await page.locator('[data-sherpa-target="cad.toolbar.rectangle"]').click()
    const cx = box!.x + box!.width / 2
    const cy = box!.y + box!.height / 2
    await page.mouse.move(cx - 60, cy - 40)
    await page.mouse.down()
    await page.mouse.move(cx + 60, cy + 40, { steps: 6 })
    await page.mouse.up()

    const widthInput = page.locator('[data-sherpa-target="cad.props.width"]')
    await expect(widthInput).toBeVisible()
    await widthInput.fill('60')
    await widthInput.press('Enter')

    const heightInput = page.locator('[data-sherpa-target="cad.props.height"]')
    await heightInput.fill('40')
    await heightInput.press('Enter')

    await page.screenshot({ path: 'test-results/cad-sketch.png' })

    await page.locator('[data-sherpa-target="cad.toolbar.finish-sketch"]').click()
    await expect(page.getByRole('heading', { name: 'Extrude the profile 20 mm' })).toBeVisible()

    // Step 3: Extrude 20 mm
    await page.locator('[data-sherpa-target="cad.toolbar.extrude"]').click()
    await page.locator('[data-sherpa-target="cad.props.extrude-profile"]').click()

    const depthInput = page.locator('[data-sherpa-target="cad.props.depth"]')
    await depthInput.fill('20')
    await depthInput.press('Enter')
    await page.locator('[data-sherpa-target="cad.props.extrude-confirm"]').click()

    await expect(page.getByText('Lesson complete — you built a 60 × 40 × 20 mm solid block.')).toBeVisible()
    await expect(page.getByText('Block: 60 × 40 × 20 mm')).toBeVisible()

    // Verify orbit interaction works after completion
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx + 80, cy - 30, { steps: 5 })
    await page.mouse.up()

    await page.screenshot({ path: 'test-results/cad-completed.png' })

    expect(errors).toEqual([])
  })
})
