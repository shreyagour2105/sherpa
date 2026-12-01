import { z } from 'zod'
import arduinoQuizRaw from '../../../../content/educational/arduino-quiz.json'
import digitalElectronicsQuizRaw from '../../../../content/educational/digital-electronics-quiz.json'

export const QUIZ_OPTION_KEYS = ['A', 'B', 'C', 'D'] as const
export type QuizOptionKey = (typeof QUIZ_OPTION_KEYS)[number]

export const QuizOptionKeySchema = z.enum(QUIZ_OPTION_KEYS)

export const QuizQuestionSchema = z
  .object({
    id: z.string().min(1),
    topic: z.string().min(1),
    difficulty: z.enum(['Easy', 'Medium', 'Hard']),
    question: z.string().min(1),
    options: z
      .object({
        A: z.string().min(1),
        B: z.string().min(1),
        C: z.string().min(1),
        D: z.string().min(1),
      })
      .strict(),
    correct_option: QuizOptionKeySchema,
    explanation: z.string().min(1),
  })
  .strict()

export type QuizQuestion = z.infer<typeof QuizQuestionSchema>

const QuizBankSchema = z.array(QuizQuestionSchema).min(1)

function parseBank(raw: unknown): readonly QuizQuestion[] {
  const parsed = QuizBankSchema.safeParse(raw)
  return parsed.success ? parsed.data : []
}

const QUIZZES: Readonly<Record<string, readonly QuizQuestion[]>> = {
  'digital-electronics': parseBank(digitalElectronicsQuizRaw),
  'arduino-basics': parseBank(arduinoQuizRaw),
}

export function getQuizForCourse(courseId: string): readonly QuizQuestion[] {
  return QUIZZES[courseId] ?? []
}

export interface QuizCheckResult {
  isCorrect: boolean
  correctOption: QuizOptionKey
  explanation: string
}

export function checkQuizAnswer(question: QuizQuestion, selected: QuizOptionKey): QuizCheckResult {
  return {
    isCorrect: selected === question.correct_option,
    correctOption: question.correct_option,
    explanation: question.explanation,
  }
}

export function scoreQuiz(
  questions: readonly QuizQuestion[],
  checkedAnswers: Readonly<Record<string, QuizOptionKey>>,
): { answered: number; correct: number; total: number } {
  let answered = 0
  let correct = 0
  for (const q of questions) {
    const pick = checkedAnswers[q.id]
    if (!pick) continue
    answered += 1
    if (pick === q.correct_option) correct += 1
  }
  return { answered, correct, total: questions.length }
}
