import { expect, test, type Page } from '@playwright/test'

/**
 * EXPERIMENT: every GitHub lesson walked the way a learner follows the narration,
 * starting each step from wherever the previous one left the page. At every step
 * Ecto must be pointing at something visible, and nothing may leave the learner stuck.
 */
const t = (page: Page, id: string) => page.locator(`[data-sherpa-target="${id}"]`).first()
const heading = (page: Page) => page.locator('section[aria-label=Narration] h2')

async function expectStep(page: Page, title: string) {
  await expect(heading(page)).toHaveText(title)
  // Ecto points at an on-screen control for every step (or at the tab that leads there).
  await expect(page.getByTestId('ghost-cursor')).toBeVisible()
  await expect(page.locator('section[aria-label=Narration] [role=alert]')).toHaveCount(0)
}
async function done(page: Page) {
  await expect(page.getByRole('region', { name: 'Lesson complete' })).toBeVisible()
}
async function fixReadme(page: Page) {
  await t(page, 'gh.files.readme').click()
  await t(page, 'gh.file.edit').click()
  const editor = t(page, 'gh.editor')
  await editor.fill((await editor.inputValue()).replace('Welcom to', 'Welcome to'))
}

test.describe('GitHub course: learner journeys', () => {
  test.beforeEach(async ({ context }) => {
    // The preview frame blocks the clipboard; make sure lessons don't depend on it.
    await context.clearPermissions()
  })

  test('1 · repo tour (Code menu reached from the history page)', async ({ page }) => {
    await page.goto('/learn/github-repo-tour')
    await expectStep(page, 'Open README.md')
    await t(page, 'gh.files.readme').click()
    await expectStep(page, 'Look at the commit history')
    await t(page, 'gh.code.history').click()
    await expectStep(page, 'Copy the clone address')
    await t(page, 'gh.code.menu').click() // straight from the history page
    await t(page, 'gh.code.clone-copy').click()
    await expectStep(page, 'Read the open issue')
    await t(page, 'gh.tab.issues').click()
    await t(page, 'gh.issues.item-1').click()
    await expectStep(page, 'Star and watch the project')
    await t(page, 'gh.repo.star').click()
    await t(page, 'gh.repo.watch').click()
    await done(page)
  })

  test('2 · branch and commit; edit-locked controls are disabled, not refused', async ({ page }) => {
    await page.goto('/learn/github-branch-commit')
    await expectStep(page, 'Create a branch called fix-typo')
    await t(page, 'gh.branch.menu').click()
    await t(page, 'gh.branch.input').fill('fix-typo')
    await t(page, 'gh.branch.create').click()
    await expectStep(page, 'Open README.md for editing')
    await t(page, 'gh.files.readme').click()
    await t(page, 'gh.file.edit').click()
    await expectStep(page, 'Fix “Welcom” to “Welcome”')
    await expect(t(page, 'gh.tab.issues')).toBeDisabled()
    await expect(t(page, 'gh.branch.menu')).toBeDisabled()
    await expect(t(page, 'gh.commit.open')).toBeDisabled()
    const editor = t(page, 'gh.editor')
    await editor.fill((await editor.inputValue()).replace('Welcom to', 'Welcome to'))
    await expectStep(page, 'Commit with a clear message')
    await t(page, 'gh.commit.open').click()
    await t(page, 'gh.commit.message').fill('Fix typo in README')
    await t(page, 'gh.commit.confirm').click()
    await done(page)
  })

  test('3 · pull request review', async ({ page }) => {
    await page.goto('/learn/github-pull-request')
    await expectStep(page, 'Start a pull request from update-docs')
    await t(page, 'gh.pr.compare-banner').click()
    await expectStep(page, 'Create the pull request')
    await t(page, 'gh.pr.body').fill('Adds a Contributing section.')
    await t(page, 'gh.pr.create').click()
    await expectStep(page, 'Review the files changed')
    await t(page, 'gh.pr.tab-files').click()
    await expectStep(page, 'Check the automated tests')
    await t(page, 'gh.pr.tab-checks').click()
    await expectStep(page, 'Leave a review comment')
    await t(page, 'gh.pr.tab-conversation').click()
    await t(page, 'gh.pr.comment').fill('Looks good, thanks!')
    await t(page, 'gh.pr.comment-submit').click()
    await expectStep(page, 'Merge and delete the branch')
    await t(page, 'gh.pr.merge').click()
    await t(page, 'gh.pr.merge-confirm').click()
    await t(page, 'gh.pr.delete-branch').click()
    await done(page)
  })

  test('4 · issues', async ({ page }) => {
    await page.goto('/learn/github-issues')
    await expectStep(page, 'Start a new issue')
    await t(page, 'gh.tab.issues').click()
    await t(page, 'gh.issues.new').click()
    await expectStep(page, 'Write a specific title')
    await t(page, 'gh.issue.title').fill('Add a usage example to README')
    await expectStep(page, 'Label it and assign yourself')
    await t(page, 'gh.issue.labels').click()
    await t(page, 'gh.issue.label-documentation').click()
    await t(page, 'gh.issue.assign-self').click()
    await expectStep(page, 'Submit the issue')
    await t(page, 'gh.issue.submit').click()
    await expectStep(page, 'Close it with a comment')
    await t(page, 'gh.issue.comment').fill('Added an example.')
    await t(page, 'gh.issue.close').click()
    await done(page)
  })

  test('5 · fix an issue end to end', async ({ page }) => {
    await page.goto('/learn/github-fix-issue')
    await expectStep(page, 'Read issue #1')
    await t(page, 'gh.tab.issues').click()
    await t(page, 'gh.issues.item-1').click()
    await expectStep(page, 'Fix it on a branch and commit')
    await t(page, 'gh.tab.code').click()
    await t(page, 'gh.branch.menu').click()
    await t(page, 'gh.branch.input').fill('fix-readme-typo')
    await t(page, 'gh.branch.create').click()
    await fixReadme(page)
    await t(page, 'gh.commit.open').click()
    await t(page, 'gh.commit.message').fill('Fix typo in README')
    await t(page, 'gh.commit.confirm').click()
    await expectStep(page, 'Open a pull request that closes #1')
    await t(page, 'gh.pr.compare-banner').click()
    await t(page, 'gh.pr.body').fill('Fixes #1')
    await t(page, 'gh.pr.create').click()
    await expectStep(page, 'Make sure CI passed')
    await t(page, 'gh.pr.tab-checks').click()
    await expectStep(page, 'Merge and watch the issue close')
    await t(page, 'gh.pr.tab-conversation').click()
    await t(page, 'gh.pr.merge').click()
    await t(page, 'gh.pr.merge-confirm').click()
    await done(page)
  })

  test('6 · forks, Actions and releases', async ({ page }) => {
    await page.goto('/learn/github-fork-actions-release')
    await expectStep(page, 'Fork the repository')
    await t(page, 'gh.repo.fork').click()
    await expectStep(page, 'Read an Actions run')
    await t(page, 'gh.tab.actions').click()
    await t(page, 'gh.actions.run').click()
    await expectStep(page, 'Draft a new release')
    await t(page, 'gh.tab.releases').click()
    await t(page, 'gh.releases.new').click()
    await expectStep(page, 'Publish v1.0.0')
    await t(page, 'gh.release.tag').fill('v1.0.0')
    await t(page, 'gh.release.title').fill('First release')
    await t(page, 'gh.release.publish').click()
    await done(page)
  })
})
