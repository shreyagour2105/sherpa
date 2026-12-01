import { describe, expect, it } from 'vitest'
import { COURSES } from './courses'

describe('course catalogue', () => {
  it('lists exactly 12 courses with unique ids', () => {
    expect(COURSES).toHaveLength(12)
    expect(new Set(COURSES.map((c) => c.id)).size).toBe(12)
  })

  it('only links courses that are available', () => {
    for (const course of COURSES) {
      if (course.status === 'available') expect(course.href).toMatch(/^\/lessons\//)
      else expect(course.href).toBeUndefined()
    }
  })

  it('marks the CAD course playable and GitHub as in development', () => {
    const cad = COURSES.find((c) => c.id === 'cad-fundamentals')!
    expect(cad.status).toBe('available')
    expect(cad.href).toBe('/lessons/cad-sketch-extrude')
    expect(COURSES.find((c) => c.id === 'github-collaboration')!.status).toBe('in_development')
  })
})
