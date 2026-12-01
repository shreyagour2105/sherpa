import { describe, expect, it } from 'vitest'
import { REVIEWED_LESSON_IDS, findLesson } from '../lessons/lessonRegistry'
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

  it('makes every course interactive, backed by reviewed lessons on its own simulator', () => {
    for (const c of COURSES) {
      expect(c.status, c.id).toBe('available')
      expect(c.lessonIds.length, c.id).toBeGreaterThanOrEqual(3)
      for (const id of c.lessonIds) {
        expect(REVIEWED_LESSON_IDS).toContain(id)
        const found = findLesson(id)
        expect(found.kind === 'reviewed' && found.lesson.tool, id).toBe(c.simulator)
      }
    }
    expect(COURSES[0].lessonIds).toHaveLength(7)
    const arduino = COURSES.find((c) => c.id === 'arduino-basics')!
    expect(arduino.lessonIds).toEqual([
      'arduino-blink',
      'arduino-button-input',
      'arduino-analog-serial',
      'arduino-pwm-brightness',
      'arduino-traffic-state-machine',
    ])
  })

  it('gives every course a short title and one module per lesson or more', () => {
    for (const c of COURSES) {
      expect(c.shortTitle.length).toBeGreaterThan(0)
      expect(c.modules.length).toBeGreaterThanOrEqual(Math.min(3, c.lessonIds.length))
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
