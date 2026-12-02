import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { QuizPanel } from './QuizPanel'
import { checkQuizAnswer, getQuizForCourse } from './quizLoader'

afterEach(cleanup)

describe('Arduino assessment integration', () => {
  it('loads all 15 questions from arduino-quiz.json', () => {
    const questions = getQuizForCourse('arduino-basics')
    expect(questions).toHaveLength(15)
    expect(questions[0].id).toBe('A01')
    expect(questions[14].id).toBe('A15')
    expect(new Set(questions.map((q) => q.id)).size).toBe(15)
  })
})

describe('Digital Electronics quiz integration', () => {
  it('loads all 15 questions from digital-electronics-quiz.json', () => {
    const questions = getQuizForCourse('digital-electronics')
    expect(questions).toHaveLength(15)
    expect(questions[0].id).toBe('Q01')
    expect(questions[14].id).toBe('Q15')
    // Every course with interactive lessons now has a reviewed assessment bank.
    for (const id of ['cad-fundamentals', 'github-collaboration', 'git-fundamentals', 'numerical-computing']) {
      expect(getQuizForCourse(id).length).toBeGreaterThanOrEqual(8)
    }
    expect(getQuizForCourse('python-for-engineers')).toEqual([])
  })

  it('validates answers and reveals explanations in QuizPanel', async () => {
    const questions = getQuizForCourse('digital-electronics')
    render(<QuizPanel questions={questions} />)

    expect(screen.getByText(/Question 1 of 15/)).toBeInTheDocument()
    expect(screen.getByText(questions[0].question)).toBeInTheDocument()

    // Pick wrong answer first (A instead of B)
    await userEvent.click(screen.getByRole('radio', { name: /A\./ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(screen.getByText(/Incorrect — the right answer is B\./)).toBeInTheDocument()
    expect(screen.getByText(questions[0].explanation)).toBeInTheDocument()

    // A checked answer is final: deterministic grading, no second try on the same question.
    expect(screen.getByRole('radio', { name: /B\./ })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Check answer' })).toBeDisabled()
    expect(screen.getByText('Score: 0/1 checked')).toBeInTheDocument()

    // Question 2, answered correctly
    await userEvent.click(screen.getByRole('button', { name: 'Next question' }))
    expect(screen.getByText(/Question 2 of 15/)).toBeInTheDocument()
    const right = questions[1].correct_option
    await userEvent.click(screen.getByRole('radio', { name: new RegExp(`^${right}\\.`) }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(screen.getByText('Correct!')).toBeInTheDocument()
    expect(screen.getByText('Score: 1/2 checked')).toBeInTheDocument()

    const checked = checkQuizAnswer(questions[0], 'B')
    expect(checked.isCorrect).toBe(true)
  })
})

describe('assessment results', () => {
  it('reports the final score once every question is checked', async () => {
    const questions = getQuizForCourse('git-fundamentals').slice(0, 2)
    const scores: { correct: number; total: number }[] = []
    render(<QuizPanel questions={questions} courseTitle="Git Fundamentals" onFinished={(s) => scores.push(s)} />)
    expect(screen.getByText(/2 questions on Git Fundamentals/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: new RegExp(`^${questions[0].correct_option}\\.`) }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(scores).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Next question' }))
    const wrong = (['A', 'B', 'C', 'D'] as const).find((k) => k !== questions[1].correct_option)!
    await userEvent.click(screen.getByRole('radio', { name: new RegExp(`^${wrong}\\.`) }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(scores).toEqual([{ correct: 1, total: 2 }])
  })
})
