import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { saveLessonProgress } from '../engine/progressStorage'
import { findCourse } from '../features/catalogue/courses'
import { CourseDetailPage } from './CourseDetailPage'

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

function finishLessons(courseId: string) {
  const now = new Date().toISOString()
  for (const id of findCourse(courseId)?.lessonIds ?? []) saveLessonProgress({ lessonId: id, stepIndex: 0, completedStepIds: [], status: 'completed', updatedAt: now, completedAt: now })
}

function at(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/courses/:courseId" element={<CourseDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('CourseDetailPage', () => {
  it('lists real lessons, a challenge lab, a final project and an assessment for the CAD course', async () => {
    at('/courses/cad-fundamentals')
    expect(screen.getByRole('heading', { level: 1, name: '3D CAD Fundamentals' })).toBeInTheDocument()
    // Contents start with the first unfinished module open.
    expect(screen.getAllByRole('link', { name: /^Open lesson: / })).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    const opens = screen.getAllByRole('link', { name: /^Open lesson: / })
    expect(opens.filter((a) => a.getAttribute('href')?.startsWith('/learn/'))).toHaveLength(7)
    // Labs and projects stay locked until every lesson is genuinely done.
    expect(screen.queryByRole('link', { name: /Start: Challenge lab/ })).toBeNull()
    expect(screen.getAllByText(/Locked · 7 lessons left/).length).toBeGreaterThanOrEqual(4)
    expect(screen.getByRole('link', { name: 'Take assessment: 3D CAD Fundamentals assessment' })).toHaveAttribute('href', '/courses/cad-fundamentals#assessment')
    expect(screen.getByRole('heading', { level: 2, name: 'Assessment' })).toBeInTheDocument()
  })

  it('links Digital Electronics to its interactive practice sets', async () => {
    at('/courses/digital-electronics')
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(screen.getByRole('link', { name: 'Start: Boolean algebra calculator' })).toHaveAttribute('href', '/practice/digital-electronics#boolean-calculator')
    expect(screen.queryByRole('link', { name: /Start: Challenge lab/ })).toBeNull()
  })

  it('unlocks the challenge lab and both CAD projects once the lessons are done', async () => {
    finishLessons('cad-fundamentals')
    at('/courses/cad-fundamentals')
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(screen.getByRole('link', { name: 'Start: Challenge lab: build a base plate to spec' })).toHaveAttribute('href', '/lab/cad-build-to-spec')
    expect(screen.getByRole('link', { name: 'Start: Final project: mounting bracket' })).toHaveAttribute('href', '/lab/cad-mounting-bracket')
    expect(screen.getByRole('link', { name: 'Start: Design a 3D printable name tag' })).toHaveAttribute('href', '/lab/cad-name-tag')
    expect(screen.getByRole('link', { name: 'Start: Independent modelling challenge' })).toHaveAttribute('href', '/lab/cad-independent-challenge')
  })

  it('shows an upcoming course as a syllabus preview with no lesson links', () => {
    at('/courses/arduino-basics')
    expect(screen.getByText('This course is a syllabus preview.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Planned modules' })).toBeInTheDocument()
    expect(within(screen.getByRole('main')).queryByRole('link', { name: /Open lesson|Start learning|Continue/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'Arduino Documentation' })).toHaveAttribute('href', 'https://docs.arduino.cc/')
  })

  it('handles an unknown course', () => {
    at('/courses/nope')
    expect(screen.getByRole('heading', { name: 'Course not found' })).toBeInTheDocument()
  })
})
