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
}

export function QuizPanel({ questions }: QuizPanelProps) {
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
    setDraftSelections((prev) => ({ ...prev, [question.id]: opt }))
  }

  const handleCheck = () => {
    if (!selected) return
    setCheckedAnswers((prev) => ({ ...prev, [question.id]: selected }))
  }

  const handleResetQuiz = () => {
    setIndex(0)
    setDraftSelections({})
    setCheckedAnswers({})
  }

  return (
    <section
      aria-labelledby="course-quiz-heading"
      className="mt-10 rounded-lg border border-[#252923]/15 bg-white p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252923]/10 pb-3">
        <div>
          <h2 id="course-quiz-heading" className="font-serif text-2xl text-[#252923]">
            Practice Quiz
          </h2>
          <p className="text-xs text-[#252923]/70">
            Test your understanding across all {questions.length} Digital Electronics questions.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="rounded bg-[#F4F2EC] px-2.5 py-1 font-medium text-[#252923]">
            Score: {stats.correct}/{stats.answered} checked
          </span>
          {stats.answered > 0 && (
            <button
              type="button"
              onClick={handleResetQuiz}
              className="cursor-pointer rounded border border-[#252923]/15 px-2.5 py-1 font-medium text-[#252923] hover:bg-[#F4F2EC]"
            >
              Reset quiz
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#252923]/70">
        <span>
          Question {index + 1} of {questions.length} · <strong>{question.topic}</strong>
        </span>
        <span className="rounded border border-[#252923]/15 px-2 py-0.5 font-medium text-[#252923]">
          {question.difficulty}
        </span>
      </div>

      <fieldset className="mt-3">
        <legend className="text-base font-medium leading-snug text-[#252923]">{question.question}</legend>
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
                    ? 'border-[#56764B] bg-[#CEDCC5]/45'
                    : isWrongChecked
                      ? 'border-red-300 bg-red-50'
                      : isPicked
                        ? 'border-[#56764B] bg-[#FAF9F5]'
                        : 'border-[#252923]/15 bg-white hover:bg-[#FAF9F5]',
                ].join(' ')}
              >
                <input
                  type="radio"
                  name={`quiz-${question.id}`}
                  value={key}
                  checked={isPicked}
                  onChange={() => handleSelect(key)}
                  className="mt-0.5 accent-[#56764B]"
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
              ? 'border-[#56764B]/40 bg-[#CEDCC5]/35 text-[#252923]'
              : 'border-red-200 bg-red-50 text-red-900',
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
        <p className="mt-4 rounded-md border border-[#56764B]/30 bg-[#FAF9F5] px-3.5 py-2.5 text-xs font-medium text-[#252923]">
          Quiz complete: you answered {stats.correct} out of {stats.total} questions correctly.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="cursor-pointer rounded-md border border-[#252923]/20 px-3 py-1.5 text-xs font-medium hover:bg-[#F4F2EC] disabled:cursor-not-allowed disabled:opacity-45"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={index >= questions.length - 1}
            onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}
            className="cursor-pointer rounded-md border border-[#252923]/20 px-3 py-1.5 text-xs font-medium hover:bg-[#F4F2EC] disabled:cursor-not-allowed disabled:opacity-45"
          >
            Next question
          </button>
        </div>

        <button
          type="button"
          disabled={!selected}
          onClick={handleCheck}
          className="cursor-pointer rounded-md bg-[#252923] px-4 py-1.5 text-xs font-medium text-[#F4F2EC] hover:bg-[#3a3f37] disabled:cursor-not-allowed disabled:opacity-45"
        >
          Check answer
        </button>
      </div>
    </section>
  )
}
