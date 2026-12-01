import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { CourseDetailPage } from './CourseDetailPage'

afterEach(cleanup)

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
  it('lists real lessons for the interactive CAD course without the Digital Electronics quiz', () => {
    at('/courses/cad-fundamentals')
    expect(screen.getByRole('heading', { level: 1, name: '3D CAD Fundamentals' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Open lesson' })).toHaveLength(5)
    expect(screen.queryByRole('heading', { name: 'Practice Quiz' })).toBeNull()
  })

  it('lists the five Digital Electronics lessons and the 15-question quiz', () => {
    at('/courses/digital-electronics')
    expect(screen.getByRole('heading', { level: 1, name: 'Digital Electronics' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Open lesson' })).toHaveLength(5)
    expect(screen.getByRole('heading', { name: 'Practice Quiz' })).toBeInTheDocument()
    expect(screen.getByText(/Question 1 of 15/)).toBeInTheDocument()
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
