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

  it('marks the 6 implemented courses interactive, backed by reviewed lessons', () => {
    const available = COURSES.filter((c) => c.status === 'available')
    expect(available.map((c) => c.id)).toEqual([
      'cad-fundamentals',
      'digital-electronics',
      'github-collaboration',
      'git-fundamentals',
      'numerical-computing',
      'arduino-basics',
    ])
    expect(available[0].lessonIds).toHaveLength(7)
    expect(available[1].lessonIds).toHaveLength(5)
    expect(available[2].lessonIds).toHaveLength(8)
    expect(available[3].lessonIds).toHaveLength(10)
    expect(available[4].lessonIds).toHaveLength(10)
    expect(available[5].lessonIds).toEqual([
      'arduino-blink',
      'arduino-button-input',
      'arduino-analog-serial',
      'arduino-pwm-brightness',
      'arduino-traffic-state-machine',
    ])
    for (const c of available) {
      for (const id of c.lessonIds) expect(REVIEWED_LESSON_IDS).toContain(id)
    }
  })

  it('keeps the remaining 7 courses upcoming, with no playable lessons', () => {
    for (const c of COURSES.filter((c) => c.status !== 'available')) {
      expect(c.lessonIds).toEqual([])
      expect(c.modules.length).toBeGreaterThan(0)
    }
    expect(COURSES.filter((c) => c.status === 'upcoming')).toHaveLength(7)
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
