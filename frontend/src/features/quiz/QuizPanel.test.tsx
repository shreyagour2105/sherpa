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
    expect(getQuizForCourse('cad-fundamentals')).toEqual([])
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

    // Pick right answer (B)
    await userEvent.click(screen.getByRole('radio', { name: /B\./ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(screen.getByText('Correct!')).toBeInTheDocument()
    expect(screen.getByText('Score: 1/1 checked')).toBeInTheDocument()

    // Advance to Question 2
    await userEvent.click(screen.getByRole('button', { name: 'Next question' }))
    expect(screen.getByText(/Question 2 of 15/)).toBeInTheDocument()

    const checked = checkQuizAnswer(questions[0], 'B')
    expect(checked.isCorrect).toBe(true)
  })
})
