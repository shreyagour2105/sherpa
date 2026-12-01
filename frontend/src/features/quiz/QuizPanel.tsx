import { useState } from 'react'
import {
  QUIZ_OPTION_KEYS,
  checkQuizAnswer,
  scoreQuiz,
  type QuizOptionKey,
  type QuizQuestion,
} from './quizLoader'

interface QuizPanelProps {
  questions: readonly QuizQuestion[]
  courseTitle?: string
  /** Called once each time every question has been checked, with the final score. */
  onFinished?: (score: { correct: number; total: number }) => void
}

export function QuizPanel({ questions, courseTitle = 'this course', onFinished }: QuizPanelProps) {
  const [index, setIndex] = useState(0)
  const [draftSelections, setDraftSelections] = useState<Record<string, QuizOptionKey>>({})
  const [checkedAnswers, setCheckedAnswers] = useState<Record<string, QuizOptionKey>>({})

  if (questions.length === 0) return null

  const question = questions[Math.min(index, questions.length - 1)]
  const selected = draftSelections[question.id] ?? null
  const checkedPick = checkedAnswers[question.id] ?? null
  const result = checkedPick ? checkQuizAnswer(question, checkedPick) : null
  const stats = scoreQuiz(questions, checkedAnswers)

  const handleSelect = (opt: QuizOptionKey) => {
    if (checkedPick) return // an answer is final once checked
    setDraftSelections((prev) => ({ ...prev, [question.id]: opt }))
  }

  const handleCheck = () => {
    if (!selected || checkedPick) return
    const next = { ...checkedAnswers, [question.id]: selected }
    setCheckedAnswers(next)
    const s = scoreQuiz(questions, next)
    if (s.answered === s.total) onFinished?.({ correct: s.correct, total: s.total })
  }

  const handleResetQuiz = () => {
    setIndex(0)
    setDraftSelections({})
    setCheckedAnswers({})
  }

  return (
    <section
      id="assessment"
      aria-labelledby="course-quiz-heading"
      className="mt-10 rounded-lg border border-[var(--ink)]/15 bg-[var(--surface)] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ink)]/10 pb-3">
        <div>
          <h2 id="course-quiz-heading" className="font-serif text-2xl text-[var(--ink)]">
            Assessment
          </h2>
          <p className="text-xs text-[var(--ink)]/70">
            {questions.length} questions on {courseTitle}. Each answer is final once checked; 80% earns the assessment badge.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="rounded bg-[var(--paper)] px-2.5 py-1 font-medium text-[var(--ink)]">
            Score: {stats.correct}/{stats.answered} checked
          </span>
          {stats.answered > 0 && (
            <button
              type="button"
              onClick={handleResetQuiz}
              className="cursor-pointer rounded border border-[var(--ink)]/15 px-2.5 py-1 font-medium text-[var(--ink)] hover:bg-[var(--paper)]"
            >
              Reset quiz
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink)]/70">
        <span>
          Question {index + 1} of {questions.length} · <strong>{question.topic}</strong>
        </span>
        <span className="rounded border border-[var(--ink)]/15 px-2 py-0.5 font-medium text-[var(--ink)]">
          {question.difficulty}
        </span>
      </div>

      <fieldset className="mt-3">
        <legend className="text-base font-medium leading-snug text-[var(--ink)]">{question.question}</legend>
        <div className="mt-3 space-y-2">
          {QUIZ_OPTION_KEYS.map((key) => {
            const isPicked = selected === key
            const isCorrectChoice = result && result.correctOption === key
            const isWrongChecked = result && checkedPick === key && !result.isCorrect

            return (
              <label
                key={key}
                className={[
                  'flex cursor-pointer items-start gap-3 rounded-md border px-3.5 py-2.5 text-sm transition-colors',
                  isCorrectChoice
                    ? 'border-[var(--accent)] bg-[var(--sage)]/45'
                    : isWrongChecked
                      ? 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/40'
                      : isPicked
                        ? 'border-[var(--accent)] bg-[var(--surface-2)]'
                        : 'border-[var(--ink)]/15 bg-[var(--surface)] hover:bg-[var(--surface-2)]',
                ].join(' ')}
              >
                <input
                  type="radio"
                  name={`quiz-${question.id}`}
                  value={key}
                  checked={isPicked}
                  disabled={Boolean(checkedPick)}
                  onChange={() => handleSelect(key)}
                  className="mt-0.5 accent-[var(--accent)]"
                />
                <span>
                  <strong className="mr-1.5 font-mono text-xs">{key}.</strong>
                  {question.options[key]}
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      {result && (
        <div
          role="status"
          className={[
            'mt-4 rounded-md border p-3.5 text-sm',
            result.isCorrect
              ? 'border-[var(--accent)]/40 bg-[var(--sage)]/35 text-[var(--ink)]'
              : 'border-red-200 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200',
          ].join(' ')}
        >
          <p className="font-semibold">
            {result.isCorrect
              ? 'Correct!'
              : `Incorrect — the right answer is ${result.correctOption}.`}
          </p>
          <p className="mt-1 text-xs leading-relaxed">{result.explanation}</p>
        </div>
      )}

      {stats.answered === stats.total && (
        <p className="mt-4 rounded-md border border-[var(--accent)]/30 bg-[var(--surface-2)] px-3.5 py-2.5 text-xs font-medium text-[var(--ink)]">
          Quiz complete: you answered {stats.correct} out of {stats.total} questions correctly.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="cursor-pointer rounded-md border border-[var(--ink)]/20 px-3 py-1.5 text-xs font-medium hover:bg-[var(--paper)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={index >= questions.length - 1}
            onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}
            className="cursor-pointer rounded-md border border-[var(--ink)]/20 px-3 py-1.5 text-xs font-medium hover:bg-[var(--paper)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            Next question
          </button>
        </div>

        <button
          type="button"
          disabled={!selected || Boolean(checkedPick)}
          onClick={handleCheck}
          className="cursor-pointer rounded-md bg-[var(--ink)] px-4 py-1.5 text-xs font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          Check answer
        </button>
      </div>
    </section>
  )
}
