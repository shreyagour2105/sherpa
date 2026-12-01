import { SIMULATOR_REGISTRY } from '@sherpa/shared'

export type CourseStatus = 'available' | 'in_development' | 'upcoming'

export interface Course {
  id: string
  title: string
  /** One plain sentence on what the learner can do afterwards. */
  outcome: string
  discipline: 'Mechanical' | 'Software' | 'Electronics' | 'Computing'
  level: 'Beginner' | 'Intermediate'
  /** Minutes, only shown for courses that exist. */
  minutes?: number
  status: CourseStatus
  /** Route of the first lesson; only set when the course is playable. */
  href?: string
  /** Lesson id used to read local progress. */
  lessonId?: string
}

/**
 * Status comes from the simulator registry where a simulator exists, so the
 * catalogue cannot claim a course is playable before its simulator is.
 */
function simulatorStatus(id: 'onshape-sim' | 'github-sim' | 'git-sim', fallback: CourseStatus): CourseStatus {
  return SIMULATOR_REGISTRY[id]?.status ?? fallback
}

const cadStatus = simulatorStatus('onshape-sim', 'in_development')

export const COURSES: readonly Course[] = [
  {
    id: 'cad-fundamentals',
    title: '3D CAD fundamentals',
    outcome: 'Sketch on a plane, draw a dimensioned rectangle and extrude it into a solid part.',
    discipline: 'Mechanical',
    level: 'Beginner',
    minutes: 6,
    status: cadStatus,
    ...(cadStatus === 'available' ? { href: '/lessons/cad-sketch-extrude', lessonId: 'cad-sketch-extrude' } : {}),
  },
  {
    id: 'github-collaboration',
    title: 'Your first pull request',
    outcome: 'Branch, edit, commit, open and merge a pull request in a practice repository.',
    discipline: 'Software',
    level: 'Beginner',
    status: simulatorStatus('github-sim', 'in_development'),
  },
  {
    id: 'git-terminal',
    title: 'Git in the terminal',
    outcome: 'Run init, add, commit, branch and log in a safe simulated terminal.',
    discipline: 'Software',
    level: 'Beginner',
    status: simulatorStatus('git-sim', 'upcoming'),
  },
  {
    id: 'numerical-computing',
    title: 'Numerical computing with Octave',
    outcome: 'Build vectors, plot functions and read the command window with confidence.',
    discipline: 'Computing',
    level: 'Beginner',
    status: 'upcoming',
  },
  {
    id: 'circuit-simulation',
    title: 'Circuit simulation basics',
    outcome: 'Wire a resistor network, probe voltages and read a transient plot.',
    discipline: 'Electronics',
    level: 'Beginner',
    status: 'upcoming',
  },
  {
    id: 'pcb-layout',
    title: 'PCB layout essentials',
    outcome: 'Turn a schematic into a two-layer board with clean routing.',
    discipline: 'Electronics',
    level: 'Intermediate',
    status: 'upcoming',
  },
  {
    id: 'microcontrollers',
    title: 'Microcontrollers from zero',
    outcome: 'Blink, read a sensor and talk over serial on a simulated board.',
    discipline: 'Electronics',
    level: 'Beginner',
    status: 'upcoming',
  },
  {
    id: 'linux-shell',
    title: 'The Linux command line',
    outcome: 'Move around the filesystem, manage files and chain commands safely.',
    discipline: 'Computing',
    level: 'Beginner',
    status: 'upcoming',
  },
  {
    id: 'python-engineering',
    title: 'Python for engineering data',
    outcome: 'Load measurements, clean them and plot a result worth sharing.',
    discipline: 'Computing',
    level: 'Beginner',
    status: 'upcoming',
  },
  {
    id: 'engineering-drawings',
    title: 'Reading engineering drawings',
    outcome: 'Interpret views, dimensions and tolerances on a real part drawing.',
    discipline: 'Mechanical',
    level: 'Beginner',
    status: 'upcoming',
  },
  {
    id: 'fea-intro',
    title: 'Introduction to FEA',
    outcome: 'Mesh a bracket, apply loads and read a stress plot without over-trusting it.',
    discipline: 'Mechanical',
    level: 'Intermediate',
    status: 'upcoming',
  },
  {
    id: '3d-printing',
    title: 'Preparing parts for 3D printing',
    outcome: 'Orient, slice and set supports so a part prints first time.',
    discipline: 'Mechanical',
    level: 'Beginner',
    status: 'upcoming',
  },
]

export const STATUS_LABEL: Record<CourseStatus, string> = {
  available: 'Available now',
  in_development: 'In development',
  upcoming: 'Planned',
}
