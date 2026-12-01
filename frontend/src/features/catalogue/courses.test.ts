import { describe, expect, it } from 'vitest'
import { REVIEWED_LESSON_IDS } from '../lessons/lessonRegistry'
import { COURSES } from './courses'

describe('course registry', () => {
  it('has the 12 courses from the brief, with unique ids', () => {
    expect(COURSES.map((c) => c.title)).toEqual([
      '3D CAD Fundamentals',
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
    expect(new Set(COURSES.map((c) => c.id)).size).toBe(12)
  })

  it('marks only CAD interactive, backed by reviewed lessons', () => {
    const available = COURSES.filter((c) => c.status === 'available')
    expect(available.map((c) => c.id)).toEqual(['cad-fundamentals'])
    expect(available[0].lessonIds).toEqual([
      'cad-orientation',
      'cad-camera-controls',
      'cad-sketch-planes',
      'cad-sketch-extrude',
      'cad-extrusion-solids',
      'cad-fillets-edges',
      'cad-mounting-bracket',
    ])
    for (const id of available[0].lessonIds) expect(REVIEWED_LESSON_IDS).toContain(id)
  })

  it('keeps GitHub in development and everything else upcoming, with no playable lessons', () => {
    expect(COURSES.find((c) => c.id === 'github-collaboration')!.status).toBe('in_development')
    for (const c of COURSES.filter((c) => c.status !== 'available')) {
      expect(c.lessonIds).toEqual([])
      expect(c.modules.length).toBeGreaterThan(0)
    }
    expect(COURSES.filter((c) => c.status === 'upcoming')).toHaveLength(10)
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
