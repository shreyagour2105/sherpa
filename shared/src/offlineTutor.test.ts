import { describe, expect, it } from 'vitest'
import { NO_OFFLINE_ANSWER, noAnswerText, recommendLessons, troubleshootAnswer } from './offlineTutor'
import type { TutorContext } from './tutor'

const ctx = (over: Partial<TutorContext> = {}): TutorContext => ({
  lessonId: 'git-add',
  lessonTitle: 'Staging changes',
  simulator: 'git-sim',
  stepId: 's2',
  stepIndex: 1,
  stepCount: 3,
  stepTitle: 'Stage the file',
  stepNarration: 'Run git add notes.txt.',
  stepHint: 'Type git add notes.txt and press Enter',
  commonMistake: 'Typing git commit before staging anything',
  lessonStatus: 'in_progress',
  simulatorState: {},
  lastAction: { type: 'run_command', target: 'git.terminal', ok: false, message: 'nothing added to commit' },
  lastValidationFailure: null,
  incorrectAttempts: 1,
  ...over,
})

const lessons = [
  { id: 'git-merging', title: 'Merging', description: 'Merge a feature branch back into main and read the result.', tool: 'git-sim' as const },
  { id: 'git-branching', title: 'Branching', description: 'Create a branch and switch to it.', tool: 'git-sim' as const },
  { id: 'cad-fillets', title: 'Fillets', description: 'Round an edge with a merge-free fillet.', tool: 'onshape-sim' as const },
]

describe('offline troubleshooting', () => {
  it('explains the last failed action with the reviewed common mistake and a recovery step', () => {
    const a = troubleshootAnswer('why did that fail?', ctx())!
    expect(a).toContain('nothing added to commit')
    expect(a).toContain('Typing git commit before staging anything')
    expect(a).toContain('To recover: Type git add notes.txt and press Enter.')
  })
  it('uses the validation failure when there is no failed action', () => {
    expect(troubleshootAnswer('what is wrong?', ctx({ lastAction: null, lastValidationFailure: 'The file is not staged yet.' }))).toContain('The file is not staged yet.')
  })
  it('stays out of the way for other questions or when nothing failed', () => {
    expect(troubleshootAnswer('what is a commit?', ctx())).toBeNull()
    expect(troubleshootAnswer('why?', ctx({ lastAction: null }))).toBeNull()
  })
})

describe('lesson recommendations', () => {
  it('suggests lessons for the same tool that match the question, never the current one', () => {
    expect(recommendLessons('how do I merge a branch into main?', lessons, 'git-sim').map((l) => l.id)).toEqual(['git-merging', 'git-branching'])
    expect(recommendLessons('how do I merge?', lessons, 'git-sim', 'git-merging').map((l) => l.id)).toEqual([])
    expect(recommendLessons('what is the weather?', lessons, 'git-sim')).toEqual([])
  })
  it('keeps the honest no-answer wording', () => {
    expect(noAnswerText([], 'try later')).toMatch(new RegExp(`^${NO_OFFLINE_ANSWER}`))
    expect(noAnswerText([lessons[0]!], 'try later')).toContain('These lessons cover it: “Merging”.')
  })
})
