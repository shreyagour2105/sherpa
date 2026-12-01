import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.describe('Sherpa CAD 9-step hero lesson', () => {
  test('completes full 9-step CAD workflow including edge selection, fillet, and inspection in Chrome', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })

    await page.goto('/lessons/cad-sketch-extrude')
    await expect(page.getByRole('heading', { name: 'Activate Sketch' })).toBeVisible()

    const canvas = page.locator('canvas')
    await expect(canvas).toBeVisible()
    await expect(async () => {
      const b = await canvas.boundingBox()
      expect(b).not.toBeNull()
      expect(b!.width).toBeGreaterThan(200)
      expect(b!.height).toBeGreaterThan(200)
    }).toPass({ timeout: 5_000 })
    const box = (await canvas.boundingBox())!

    // Accessibility check
    const axe = await new AxeBuilder({ page }).analyze()
    expect(axe.violations).toEqual([])

    // Step 1: Activate Sketch
    await page.locator('[data-sherpa-target="cad.toolbar.sketch"]').click()
    await expect(page.getByRole('heading', { name: 'Select the Top plane' })).toBeVisible()

    // Step 2: Select Top plane
    await page.locator('[data-sherpa-target="cad.tree.plane.top"]').click()
    await expect(page.getByRole('heading', { name: 'Draw a rectangle' })).toBeVisible()

    // Step 3: Select Rectangle tool and drag on the 3D canvas
    await page.locator('[data-sherpa-target="cad.toolbar.rectangle"]').click()
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    await page.mouse.move(cx - 60, cy - 40)
    await page.mouse.down()
    await page.mouse.move(cx + 60, cy + 40, { steps: 6 })
    await page.mouse.up()
    await expect(page.getByRole('heading', { name: 'Dimension to 60 × 40 mm' })).toBeVisible()

    // Step 4: Dimension to 60 x 40 mm
    const widthInput = page.locator('[data-sherpa-target="cad.props.width"]')
    await expect(widthInput).toBeVisible()
    await widthInput.fill('60')
    await widthInput.press('Enter')

    const heightInput = page.locator('[data-sherpa-target="cad.props.height"]')
    await heightInput.fill('40')
    await heightInput.press('Enter')
    await expect(page.getByRole('heading', { name: 'Finish sketch' })).toBeVisible()

    // Step 5: Finish sketch
    await page.locator('[data-sherpa-target="cad.toolbar.finish-sketch"]').click()
    await expect(page.getByRole('heading', { name: 'Extrude 20 mm into a 3D solid' })).toBeVisible()

    // Step 6: Extrude 20 mm
    await page.locator('[data-sherpa-target="cad.toolbar.extrude"]').click()
    await page.locator('[data-sherpa-target="cad.props.extrude-profile"]').click()
    const depthInput = page.locator('[data-sherpa-target="cad.props.depth"]')
    await depthInput.fill('20')
    await depthInput.press('Enter')
    await page.locator('[data-sherpa-target="cad.props.extrude-confirm"]').click()
    await expect(page.getByRole('heading', { name: 'Select a solid edge' })).toBeVisible()

    // Step 7: Select a 3D top edge on the extruded block (probe around the top edge of the solid)
    const edgeProbes: Array<[number, number]> = [
      [cx, cy - 28],
      [cx, cy - 20],
      [cx + 30, cy - 15],
      [cx - 30, cy - 15],
      [cx, cy - 35],
      [cx, cy - 10],
    ]
    let edgeSelected = false
    for (const [px, py] of edgeProbes) {
      await page.mouse.click(px, py)
      const heading = page.getByRole('heading', { name: 'Apply a 3 mm fillet' })
      if (await heading.isVisible().catch(() => false)) {
        edgeSelected = true
        break
      }
    }
    expect(edgeSelected).toBe(true)

    // Step 8: Open Fillet, test invalid radius rejection, then apply 3 mm fillet
    await page.locator('[data-sherpa-target="cad.toolbar.fillet"]').click()
    const radiusInput = page.locator('[data-sherpa-target="cad.props.fillet-radius"]')
    await expect(radiusInput).toBeVisible()
    await radiusInput.fill('25')
    await radiusInput.press('Enter')
    await expect(page.getByRole('alert')).toContainText('between 0.5 and')

    await radiusInput.fill('3')
    await radiusInput.press('Enter')
    await page.locator('[data-sherpa-target="cad.props.fillet-confirm"]').click()
    await expect(page.getByRole('heading', { name: 'Inspect the finished part' })).toBeVisible()
    await expect(page.locator('[data-sherpa-target="cad.tree.fillet"]')).toContainText('R3 mm')

    // Step 9: Orbit the finished filleted part to complete the lesson
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx + 80, cy - 30, { steps: 5 })
    await page.mouse.up()

    await expect(page.getByText('Lesson complete — you built a 60 × 40 × 20 mm solid block with a 3 mm fillet.')).toBeVisible()
    await expect(page.getByText('Fillet: R3 mm')).toBeVisible()

    await page.screenshot({ path: 'test-results/cad-hero-fillet.png' })
    expect(errors).toEqual([])
  })
})
