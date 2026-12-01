import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** EXPERIMENT: GitHub Essentials course through the real UI (local branch only). */
const t = (page: Page, id: string) => page.locator(`[data-sherpa-target="${id}"]`).first()
const heading = (page: Page) => page.locator('section[aria-label=Narration] h2')

test('GitHub course page lists six interactive lessons and opens the player', async ({ page }) => {
  await page.goto('/courses/github-collaboration')
  await expect(page.getByRole('link', { name: 'Open lesson' })).toHaveCount(6)
  await expect(page.getByText('Not covered yet')).toBeHidden() // only shown for non-interactive previews
  await page.getByRole('link', { name: 'Open lesson' }).first().click()
  await expect(page.getByText('Practice repository — nothing here is pushed to GitHub.')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})

test('end to end: fix issue #1 with a branch, a linked pull request and a merge', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/learn/github-fix-issue')
  await t(page, 'gh.tab.issues').click()
  await t(page, 'gh.issues.item-1').click()
  await expect(heading(page)).toHaveText('Fix it on a branch and commit')

  // Committing straight to main is caught, and Restart step recovers
  await t(page, 'gh.tab.code').click()
  await t(page, 'gh.files.readme').click()
  await t(page, 'gh.file.edit').click()
  const editor = t(page, 'gh.editor')
  await editor.fill((await editor.inputValue()).replace('Welcom to', 'Welcome to'))
  await t(page, 'gh.commit.open').click()
  await t(page, 'gh.commit.message').fill('Fix typo')
  await t(page, 'gh.commit.confirm').click()
  await expect(page.locator('section[aria-label=Narration] [role=alert]')).toContainText('straight to main')
  await page.getByRole('button', { name: 'Restart step' }).click()

  await t(page, 'gh.tab.code').click()
  await t(page, 'gh.branch.menu').click()
  await t(page, 'gh.branch.input').fill('fix-readme-typo')
  await t(page, 'gh.branch.create').click()
  await t(page, 'gh.files.readme').click()
  await t(page, 'gh.file.edit').click()
  await editor.fill((await editor.inputValue()).replace('Welcom to', 'Welcome to'))
  await t(page, 'gh.commit.open').click()
  await t(page, 'gh.commit.message').fill('Fix typo in README')
  await t(page, 'gh.commit.confirm').click()
  await expect(heading(page)).toHaveText('Open a pull request that closes #1')

  await t(page, 'gh.pr.compare-banner').click()
  await t(page, 'gh.pr.body').fill('Fixes #1')
  await t(page, 'gh.pr.create').click()
  await expect(page.getByText('Merging will close issue #1.')).toBeVisible()
  await t(page, 'gh.pr.tab-checks').click()
  await expect(page.getByText('✓ CI / test — passed')).toBeVisible()
  await t(page, 'gh.pr.tab-conversation').click()
  await t(page, 'gh.pr.merge').click()
  await t(page, 'gh.pr.merge-confirm').click()
  await expect(page.getByText(/Lesson complete — you merged pull request #2 into main, closed issue #1\./)).toBeVisible()
  expect(errors).toEqual([])
})

test('issues and releases lessons complete through the UI', async ({ page }) => {
  await page.goto('/learn/github-issues')
  await t(page, 'gh.tab.issues').click()
  await t(page, 'gh.issues.new').click()
  await t(page, 'gh.issue.title').fill('Add a usage example to README')
  await t(page, 'gh.issue.labels').click()
  await t(page, 'gh.issue.label-documentation').click()
  await t(page, 'gh.issue.assign-self').click()
  await expect(heading(page)).toHaveText('Submit the issue')
  await t(page, 'gh.issue.submit').click()
  await t(page, 'gh.issue.comment').fill('Added an example.')
  await t(page, 'gh.issue.close').click()
  await expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible()

  await page.goto('/learn/github-fork-actions-release')
  await t(page, 'gh.repo.fork').click()
  await t(page, 'gh.tab.actions').click()
  await t(page, 'gh.actions.run').click()
  await t(page, 'gh.tab.releases').click()
  await t(page, 'gh.releases.new').click()
  await t(page, 'gh.release.tag').fill('v1.0.0')
  await t(page, 'gh.release.publish').click()
  await expect(page.getByText('Lesson complete — you published v1.0.0.')).toBeVisible()
})
