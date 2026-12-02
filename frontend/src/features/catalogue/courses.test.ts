import { describe, expect, it } from 'vitest'
import { REVIEWED_LESSON_IDS } from '../lessons/lessonRegistry'
import { COURSES } from './courses'

describe('course registry', () => {
  it('has the 13 courses (12 original + Digital Electronics), with unique ids', () => {
    expect(COURSES.map((c) => c.title)).toEqual([
      '3D CAD Fundamentals',
      'Digital Electronics',
      'GitHub Essentials',
      'Git Fundamentals',
      'MATLAB and GNU Octave',
      'Python Programming',
      'C Programming',
      'Arduino',
      'KiCad and PCB Design',
      'Linux and Shell',
      'Web Development',
      'Cybersecurity Fundamentals',
      'Blender',
    ])
    expect(new Set(COURSES.map((c) => c.id)).size).toBe(13)
  })

  it('marks all 13 courses interactive, each with at least three reviewed lessons', () => {
    const available = COURSES.filter((c) => c.status === 'available')
    expect(available).toHaveLength(13)
    const byId = (id: string) => COURSES.find((c) => c.id === id)!
    expect(byId('cad-fundamentals').lessonIds).toHaveLength(11)
    expect(byId('digital-electronics').lessonIds).toHaveLength(5)
    expect(byId('github-collaboration').lessonIds).toHaveLength(8)
    expect(byId('git-fundamentals').lessonIds).toHaveLength(10)
    expect(byId('numerical-computing').lessonIds).toHaveLength(10)
    for (const c of available) {
      expect(c.lessonIds.length, c.id).toBeGreaterThanOrEqual(3)
      for (const id of c.lessonIds) expect(REVIEWED_LESSON_IDS).toContain(id)
    }
  })

  it('gives every course the syllabus fields and https-only resources', () => {
    for (const c of COURSES) {
      expect(c.description.length).toBeGreaterThan(20)
      expect(c.prerequisites.length).toBeGreaterThan(0)
      expect(c.objectives.length).toBeGreaterThanOrEqual(3)
      for (const r of c.resources) expect(r.url).toMatch(/^https:\/\//)
    }
  })
})
