import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.describe('Sherpa redesigned AI-guided CAD learning workspace', () => {
  test('supports onboarding, Ecto chat, 9-step CAD workflow, step review, and courses navigation in Chrome', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })

    await page.goto('/lessons/cad-sketch-extrude')

    // 1. First-time Wispr Flow-inspired onboarding tour
    await expect(page.getByRole('dialog', { name: 'Workspace onboarding tour' })).toBeVisible()
    await expect(page.getByText('Welcome tour · 1 of 5')).toBeVisible()
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByText('Welcome tour · 2 of 5')).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page.getByText('Welcome tour · 1 of 5')).toBeVisible()
    await page.getByRole('button', { name: 'Skip', exact: true }).click()
    await expect(page.getByRole('dialog', { name: 'Workspace onboarding tour' })).toBeHidden()

    // Verify onboarding stays dismissed on reload
    await page.reload()
    await expect(page.getByRole('dialog', { name: 'Workspace onboarding tour' })).toBeHidden()

    // Verify developer-facing labels are hidden in default production UI
    await expect(page.getByText('Target: cad.toolbar.sketch')).toHaveCount(0)
    await expect(page.getByText('Tutor context ready')).toHaveCount(0)

    const canvas = page.locator('canvas')
    await expect(canvas).toBeVisible()
    await expect(async () => {
      const b = await canvas.boundingBox()
      expect(b).not.toBeNull()
      expect(b!.width).toBeGreaterThan(200)
      expect(b!.height).toBeGreaterThan(200)
    }).toPass({ timeout: 5_000 })
    const box = (await canvas.boundingBox())!

    // Accessibility check on redesigned workspace
    const axe = await new AxeBuilder({ page }).analyze()
    expect(axe.violations).toEqual([])

    // 2. Test floating Ecto assistant (contextual text question with explicit offline fallback badge)
    await page.locator('[data-sherpa-target="sherpa.ecto-toggle"]').click()
    await expect(page.getByRole('region', { name: 'Ecto AI tutor' })).toBeVisible()
    const askInput = page.getByLabel('Ask Ecto a question')
    await askInput.fill('What does this step do?')
    await page.getByRole('button', { name: 'Send question' }).click()
    await expect(page.getByText('Lesson guide (offline)')).toBeVisible()
    await page.getByRole('button', { name: 'Close Ecto panel' }).click()

    await page.screenshot({ path: 'test-results/redesign-initial.png' })

    // 3. Complete all 9 CAD hero steps
    // Step 1: Activate Sketch
    await page.locator('[data-sherpa-target="cad.toolbar.sketch"]').click()
    await expect(page.getByRole('heading', { name: 'Select the Top plane' })).toBeVisible()

    // Step 2: Select Top plane
    await page.locator('[data-sherpa-target="cad.tree.plane.top"]').click()
    await expect(page.getByRole('heading', { name: 'Draw a rectangle' })).toBeVisible()

    // Step 3: Draw rectangle on 3D canvas
    await page.locator('[data-sherpa-target="cad.toolbar.rectangle"]').click()
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    await page.mouse.move(cx - 60, cy - 40)
    await page.mouse.down()
    await page.mouse.move(cx + 60, cy + 40, { steps: 6 })
    await page.mouse.up()
    await expect(page.getByRole('heading', { name: 'Dimension to 60 × 40 mm' })).toBeVisible()

    // Step 4: Dimension 60 x 40 mm
    const widthInput = page.locator('[data-sherpa-target="cad.props.width"]')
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

    // Step 7: Select 3D top edge using the projected 3D edge target
    const edgeSpot = page.locator('[data-sherpa-ghost-target="cad.viewport.edge"]')
    await expect(edgeSpot).toBeVisible()
    const edgeBox = (await edgeSpot.boundingBox())!
    await page.mouse.click(edgeBox.x + edgeBox.width / 2, edgeBox.y + edgeBox.height / 2)
    await expect(page.getByRole('heading', { name: 'Apply a 3 mm fillet' })).toBeVisible()

    // Step 8: Fillet validation + 3 mm apply
    await page.locator('[data-sherpa-target="cad.toolbar.fillet"]').click()
    const radiusInput = page.locator('[data-sherpa-target="cad.props.fillet-radius"]')
    await radiusInput.fill('25')
    await radiusInput.press('Enter')
    await expect(page.getByRole('alert')).toContainText('between 0.5 and')

    await radiusInput.fill('3')
    await radiusInput.press('Enter')
    await page.locator('[data-sherpa-target="cad.props.fillet-confirm"]').click()
    await expect(page.getByRole('heading', { name: 'Inspect the finished part' })).toBeVisible()

    // Step 9: Orbit to complete
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx + 80, cy - 30, { steps: 5 })
    await page.mouse.up()

    await expect(page.getByRole('heading', { name: 'Lesson complete — 60 × 40 × 20 mm block with 3 mm fillet' })).toBeVisible()
    await expect(page.getByText('9/9')).toBeVisible()
    await page.screenshot({ path: 'test-results/redesign-completed.png' })

    // 4. Review completed step without losing geometry, then navigate to Courses
    await page.getByRole('button', { name: 'Review lesson' }).click()
    await expect(page.getByText('Reviewing step 1')).toBeVisible()
    await page.getByRole('button', { name: 'Back to summary' }).click()
    await page.getByRole('link', { name: 'Courses', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Courses' })).toBeVisible()

    expect(errors.filter((e) => !e.includes('Failed to load resource'))).toEqual([])
  })
})
