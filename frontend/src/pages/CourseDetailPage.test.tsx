import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { saveLessonProgress } from '../engine/progressStorage'
import { findCourse } from '../features/catalogue/courses'
import { CourseDetailPage } from './CourseDetailPage'

beforeEach(() => window.localStorage.clear())
afterEach(cleanup)

const contents = () => within(document.getElementById('contents-panel')!)
const cards = () => within(screen.getByRole('region', { name: 'Activities' }))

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
    expect(contents().getAllByRole('link', { name: /^Open lesson: / })).toHaveLength(3)
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    const opens = contents().getAllByRole('link', { name: /^Open lesson: / })
    expect(opens.filter((a) => a.getAttribute('href')?.startsWith('/learn/'))).toHaveLength(7)
    // Labs and projects stay locked until every lesson is genuinely done.
    expect(screen.queryByRole('link', { name: /Start: Challenge lab/ })).toBeNull()
    expect(contents().getAllByText(/Locked · 7 lessons left/).length).toBeGreaterThanOrEqual(4)
    expect(cards().getAllByText(/Locked · 7 lessons left/).length).toBeGreaterThanOrEqual(4)
    expect(screen.getByTestId('skill-badge-card')).toHaveAttribute('data-state', 'locked')
    expect(contents().getByRole('link', { name: 'Take assessment: 3D CAD Fundamentals assessment' })).toHaveAttribute('href', '/courses/cad-fundamentals#assessment')
    expect(screen.getByRole('heading', { level: 2, name: 'Assessment' })).toBeInTheDocument()
  })

  it('links Digital Electronics to its interactive practice sets', async () => {
    at('/courses/digital-electronics')
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(contents().getByRole('link', { name: 'Start: Boolean algebra calculator' })).toHaveAttribute('href', '/practice/digital-electronics#boolean-calculator')
    expect(screen.queryByRole('link', { name: /Start: Challenge lab/ })).toBeNull()
  })

  it('unlocks the challenge lab and both CAD projects once the lessons are done', async () => {
    finishLessons('cad-fundamentals')
    at('/courses/cad-fundamentals')
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(cards().getByRole('link', { name: 'Start: Challenge lab: build a base plate to spec' })).toHaveAttribute('href', '/lab/cad-build-to-spec')
    expect(cards().getByRole('link', { name: 'Start: Final project: mounting bracket' })).toHaveAttribute('href', '/lab/cad-mounting-bracket')
    expect(cards().getByRole('link', { name: 'Start: Design a 3D printable name tag' })).toHaveAttribute('href', '/lab/cad-name-tag')
    expect(cards().getByRole('link', { name: 'Start: Independent modelling challenge' })).toHaveAttribute('href', '/lab/cad-independent-challenge')
    // The badge needs the lab and projects too, not just the lessons.
    expect(screen.getByTestId('skill-badge-card')).toHaveAttribute('data-state', 'locked')
  })

  it('switches between Grid and List layouts and keeps the same activities', async () => {
    at('/courses/cad-fundamentals')
    const lists = () => Array.from(document.querySelectorAll('#activities ~ div ul[data-view]'))
    expect(lists().every((u) => u.getAttribute('data-view') === 'grid')).toBe(true)
    const before = document.querySelectorAll('[data-activity]').length
    await userEvent.click(screen.getByRole('button', { name: 'List' }))
    expect(lists().every((u) => u.getAttribute('data-view') === 'list')).toBe(true)
    expect(document.querySelectorAll('[data-activity]')).toHaveLength(before)
    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('earns the skill badge only when lessons, challenge lab and project are all verified done', async () => {
    finishLessons('cad-fundamentals')
    const now = new Date().toISOString()
    for (const id of ['lab-cad-build-to-spec', 'lab-cad-mounting-bracket', 'lab-cad-name-tag', 'lab-cad-independent-challenge']) {
      saveLessonProgress({ lessonId: id, stepIndex: 0, completedStepIds: [], status: 'completed', updatedAt: now, completedAt: now })
    }
    at('/courses/cad-fundamentals')
    expect(screen.getByTestId('skill-badge-card')).toHaveAttribute('data-state', 'earned')
  })

  it('opens the Arduino course with its five lessons, free-play lab and 15-question assessment', async () => {
    at('/courses/arduino-basics')
    expect(screen.getByRole('heading', { level: 1, name: 'Arduino' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(contents().getAllByRole('link', { name: /^Open lesson: / })).toHaveLength(5)
    expect(screen.getByRole('heading', { name: 'Interactive lab' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Mini projects' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Night Light' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Button-Controlled Lamp' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Traffic Light Controller' })).toBeInTheDocument()
    expect(screen.getByText(/Question 1 of 15/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Arduino Documentation' })).toHaveAttribute('href', 'https://docs.arduino.cc/')
  })

  it('handles an unknown course', () => {
    at('/courses/nope')
    expect(screen.getByRole('heading', { name: 'Course not found' })).toBeInTheDocument()
  })
})
