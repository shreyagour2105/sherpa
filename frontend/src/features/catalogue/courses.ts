import { SIMULATOR_REGISTRY, type SimulatorId } from '@sherpa/shared'
import { REVIEWED_LESSON_IDS } from '../lessons/lessonRegistry'

/**
 * The single frontend course registry. Every page (landing, catalogue,
 * course detail, workspace) reads from here.
 *
 * Ids, statuses and resource links follow Member 1's proposed
 * content/catalogue.json where the courses overlap. Statuses are derived:
 * a course is only `available` when its simulator is registered as
 * available AND every listed lesson is a reviewed lesson that passes
 * parseAndCheckLesson.
 */

export type CourseStatus = 'available' | 'in_development' | 'upcoming'
export type CourseCategory = 'Engineering' | 'Programming' | 'Electronics' | 'Developer tools' | 'Security'
export type Difficulty = 'Beginner' | 'Intermediate'

export interface CourseResource {
  title: string
  url: string
  note?: string
}

export interface CourseModule {
  title: string
  summary: string
}

export interface Course {
  id: string
  title: string
  category: CourseCategory
  description: string
  difficulty: Difficulty
  prerequisites: string[]
  objectives: string[]
  modules: CourseModule[]
  resources: CourseResource[]
  status: CourseStatus
  simulator?: SimulatorId
  /** Playable reviewed lessons, in order. Empty unless the course is available. */
  lessonIds: string[]
}

type CourseInput = Omit<Course, 'status' | 'lessonIds'> & { plannedLessonIds?: string[] }

function deriveStatus(input: CourseInput): Pick<Course, 'status' | 'lessonIds'> {
  const sim = input.simulator ? SIMULATOR_REGISTRY[input.simulator] : undefined
  const lessons = (input.plannedLessonIds ?? []).filter((id) => REVIEWED_LESSON_IDS.includes(id))
  if (sim?.status === 'available' && lessons.length > 0 && lessons.length === (input.plannedLessonIds ?? []).length) {
    return { status: 'available', lessonIds: lessons }
  }
  // A simulator exists in the shared contract and is being built by the team.
  if (input.simulator === 'github-sim') return { status: 'in_development', lessonIds: [] }
  return { status: 'upcoming', lessonIds: [] }
}

const INPUTS: CourseInput[] = [
  {
    id: 'cad-fundamentals',
    title: '3D CAD Fundamentals',
    category: 'Engineering',
    description:
      'Move around a 3D workspace, sketch on a reference plane, set exact dimensions and extrude a flat drawing into a solid part.',
    difficulty: 'Beginner',
    prerequisites: ['None. A mouse or trackpad helps for orbiting the view.'],
    objectives: [
      'Orbit, pan, zoom and reset a 3D view',
      'Choose the right reference plane for how a part will face',
      'Draw a rectangle and give it exact dimensions',
      'Extrude a closed profile into a solid',
      'Edit a finished sketch instead of redrawing it',
      'Build a part from a written spec and check it',
    ],
    modules: [
      { title: 'Finding your way around', summary: 'Camera controls and the three reference planes.' },
      { title: 'Sketch and extrude', summary: 'From a dimensioned 60 × 40 mm rectangle to a 20 mm solid block.' },
      { title: 'Pick the right plane', summary: 'An upright 80 × 50 × 6 mm wall plate sketched on the Front plane.' },
      { title: 'Edit a sketch', summary: 'Change a finished draft to a new 90 × 30 mm spec, then extrude it.' },
      { title: 'Build to a spec', summary: 'A 120 × 80 × 25 mm base plate with less guidance, checked at the end.' },
    ],
    resources: [{ title: 'FreeCAD Documentation', url: 'https://wiki.freecad.org/', note: 'Concepts checked against; no text copied' }],
    simulator: 'onshape-sim',
    plannedLessonIds: ['cad-orientation', 'cad-sketch-extrude', 'cad-front-plane-plate', 'cad-edit-sketch', 'cad-build-to-spec'],
  },
  {
    id: 'digital-electronics',
    title: 'Digital Electronics',
    category: 'Electronics',
    description:
      'Explore logic gates (AND, OR, NOT, NAND, NOR, XOR, XNOR), verify truth tables and build a binary Half-Adder circuit.',
    difficulty: 'Beginner',
    prerequisites: ['None'],
    objectives: [
      'Explain basic logic gates (AND, OR, NOT)',
      'Distinguish NAND, NOR, XOR and XNOR gates',
      'Construct and interpret truth tables for binary inputs',
      'Explain binary addition and build a Half-Adder circuit',
    ],
    modules: [
      { title: 'AND Gate', summary: 'Output 1 only when both inputs are 1.' },
      { title: 'OR and NOT Gates', summary: 'Either-input logic and single-input inversion.' },
      { title: 'NAND, NOR and XOR Gates', summary: 'Inverted gates and exclusive-OR comparison.' },
      { title: 'Understanding Truth Tables', summary: 'Test all 2^n input combinations systematically.' },
      { title: 'Building a Half-Adder', summary: 'Compute Sum = A XOR B and Carry = A AND B.' },
    ],
    resources: [],
    simulator: 'digital-electronics-sim',
    plannedLessonIds: ['de-and-gate', 'de-or-not-gates', 'de-nand-nor-xor', 'de-truth-tables', 'de-half-adder'],
  },
  {
    id: 'github-collaboration',
    title: 'GitHub Essentials',
    category: 'Developer tools',
    description:
      'Branch, edit, commit, open a pull request and merge it in a team-owned practice repository. Nothing is pushed to real GitHub.',
    difficulty: 'Beginner',
    prerequisites: ['None'],
    objectives: [
      'Explain what a repository and a branch are',
      'Make and commit a change on a branch',
      'Open a pull request and read its diff',
      'Merge a reviewed change into main',
    ],
    modules: [
      { title: 'Your first pull request', summary: 'Eight guided steps from opening README.md to merging.' },
      { title: 'Reading a repository', summary: 'A read-only tour of a public repository’s structure.' },
    ],
    resources: [{ title: 'GitHub Docs', url: 'https://docs.github.com/', note: 'Content licensed CC BY 4.0' }],
    simulator: 'github-sim',
  },
  {
    id: 'git-fundamentals',
    title: 'Git Fundamentals',
    category: 'Developer tools',
    description: 'Track changes from the command line: init, status, add, commit, log, branch and switch, in a simulated terminal.',
    difficulty: 'Beginner',
    prerequisites: ['Comfort typing commands is helpful but not required'],
    objectives: [
      'Initialise a repository and check its status',
      'Stage and commit changes with clear messages',
      'Read the history with log',
      'Create and switch branches',
    ],
    modules: [
      { title: 'Snapshots, not files', summary: 'What a commit records and why staging exists.' },
      { title: 'Branches', summary: 'Working safely in parallel and switching between lines of work.' },
    ],
    resources: [
      { title: 'Pro Git (book)', url: 'https://git-scm.com/book/en/v2', note: 'CC BY-NC-SA; linked only' },
      { title: 'Software Carpentry: Version Control with Git', url: 'https://swcarpentry.github.io/git-novice/' },
    ],
    simulator: 'git-sim',
  },
  {
    id: 'numerical-computing',
    title: 'MATLAB and GNU Octave',
    category: 'Engineering',
    description: 'Use a numerical computing environment to build vectors, run calculations and plot results from the command window.',
    difficulty: 'Beginner',
    prerequisites: ['High-school algebra'],
    objectives: ['Create vectors and matrices', 'Use element-wise operations', 'Plot a function and label the axes', 'Write a short script'],
    modules: [
      { title: 'The command window', summary: 'Variables, vectors and the workspace.' },
      { title: 'Plotting', summary: 'linspace, plot and readable figures.' },
    ],
    resources: [{ title: 'GNU Octave documentation', url: 'https://docs.octave.org/latest/' }],
  },
  {
    id: 'python-for-engineers',
    title: 'Python Programming',
    category: 'Programming',
    description: 'Write small Python programs that read data, make decisions and produce useful output.',
    difficulty: 'Beginner',
    prerequisites: ['None'],
    objectives: ['Use variables, lists and dictionaries', 'Write loops and functions', 'Read a CSV file', 'Find and fix common errors'],
    modules: [
      { title: 'First programs', summary: 'Values, names and printing results.' },
      { title: 'Working with data', summary: 'Lists, loops and files.' },
    ],
    resources: [{ title: 'The Python Tutorial', url: 'https://docs.python.org/3/tutorial/' }],
  },
  {
    id: 'c-programming',
    title: 'C Programming',
    category: 'Programming',
    description: 'Understand how C programs are compiled and run, and work with types, functions, arrays and pointers.',
    difficulty: 'Intermediate',
    prerequisites: ['Basic programming in any language'],
    objectives: ['Compile and run a C program', 'Choose appropriate types', 'Pass arrays to functions', 'Read and reason about pointers'],
    modules: [
      { title: 'From source to executable', summary: 'Compiling, linking and running.' },
      { title: 'Memory and pointers', summary: 'Addresses, arrays and common mistakes.' },
    ],
    resources: [{ title: 'C reference (cppreference.com)', url: 'https://en.cppreference.com/w/c' }],
  },
  {
    id: 'arduino-basics',
    title: 'Arduino',
    category: 'Electronics',
    description:
      'Program a simulated Arduino Uno: upload sketches, drive digital and PWM outputs, read buttons and sensors, and print live values over serial.',
    difficulty: 'Beginner',
    prerequisites: ['None. A little programming helps but is not required.'],
    objectives: [
      'Explain what setup() and loop() do in an embedded program',
      'Drive a digital output and read a digital input',
      'Read a 0–1023 analogue value and print it over serial',
      'Control LED brightness with PWM',
      'Build a small traffic-light state machine',
    ],
    modules: [
      { title: 'Blink: setup() and loop()', summary: 'Upload a sketch and step through the blink cycle.' },
      { title: 'Digital input: reading a button', summary: 'Read pin 2 and mirror it on the built-in LED.' },
      { title: 'Analogue input and the Serial Monitor', summary: 'Measure A0 and print readings at 9600 baud.' },
      { title: 'PWM: dimming an LED', summary: 'Use analogWrite() to vary brightness from 0 to 255.' },
      { title: 'A traffic light state machine', summary: 'Drive three lamps through a safe repeating sequence.' },
    ],
    resources: [
      { title: 'Arduino Documentation', url: 'https://docs.arduino.cc/', note: 'Concepts checked against; lesson text and simulator are original' },
    ],
    simulator: 'arduino-sim',
    plannedLessonIds: [
      'arduino-blink',
      'arduino-button-input',
      'arduino-analog-serial',
      'arduino-pwm-brightness',
      'arduino-traffic-state-machine',
    ],
  },
  {
    id: 'pcb-design',
    title: 'KiCad and PCB Design',
    category: 'Electronics',
    description: 'Go from a schematic to a printed circuit board layout: symbols, footprints, traces and design rule checks.',
    difficulty: 'Intermediate',
    prerequisites: ['Basic circuits: voltage, current and resistance'],
    objectives: ['Draw a simple schematic', 'Assign footprints', 'Route traces on two layers', 'Run and fix a design rule check'],
    modules: [
      { title: 'Schematic capture', summary: 'Symbols, wires and net labels.' },
      { title: 'Board layout', summary: 'Placement, routing and DRC.' },
    ],
    resources: [{ title: 'KiCad Documentation', url: 'https://docs.kicad.org/' }],
  },
  {
    id: 'linux-command-line',
    title: 'Linux and Shell',
    category: 'Developer tools',
    description: 'Move around the filesystem, manage files and chain commands together safely in a shell.',
    difficulty: 'Beginner',
    prerequisites: ['None'],
    objectives: ['Navigate directories', 'Create, move and remove files safely', 'Use pipes and redirection', 'Read manual pages'],
    modules: [
      { title: 'Finding your way', summary: 'pwd, ls, cd and paths.' },
      { title: 'Combining commands', summary: 'Pipes, redirection and permissions.' },
    ],
    resources: [{ title: 'The Linux Command Line (William Shotts)', url: 'https://linuxcommand.org/tlcl.php', note: 'Free book, CC BY-NC-ND' }],
  },
  {
    id: 'web-development',
    title: 'Web Development',
    category: 'Programming',
    description: 'Build and style a web page with HTML and CSS, then add behaviour with JavaScript.',
    difficulty: 'Beginner',
    prerequisites: ['None'],
    objectives: ['Structure content with semantic HTML', 'Lay out a page with CSS', 'Respond to user input with JavaScript', 'Use browser developer tools'],
    modules: [
      { title: 'Structure and style', summary: 'HTML elements and CSS layout.' },
      { title: 'Interactivity', summary: 'Events and the DOM.' },
    ],
    resources: [{ title: 'MDN: Learn web development', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development' }],
  },
  {
    id: 'cybersecurity-fundamentals',
    title: 'Cybersecurity Fundamentals',
    category: 'Security',
    description: 'Recognise the most common web application risks and the habits that prevent them.',
    difficulty: 'Beginner',
    prerequisites: ['Basic idea of how websites work'],
    objectives: ['Explain common attack categories', 'Spot unsafe input handling', 'Understand authentication basics', 'Apply least privilege'],
    modules: [
      { title: 'Thinking like an attacker', summary: 'Threats, assets and trust boundaries.' },
      { title: 'Common web risks', summary: 'Injection, broken access control and misconfiguration.' },
    ],
    resources: [{ title: 'OWASP Top 10', url: 'https://owasp.org/www-project-top-ten/' }],
  },
  {
    id: 'blender',
    title: 'Blender',
    category: 'Engineering',
    description: 'Navigate a 3D modelling and rendering tool, model simple objects and render a clear product shot.',
    difficulty: 'Beginner',
    prerequisites: ['None; 3D CAD Fundamentals helps'],
    objectives: ['Navigate the viewport', 'Model with basic mesh tools', 'Apply materials', 'Set up lighting and render'],
    modules: [
      { title: 'Viewport and objects', summary: 'Selecting, moving and editing meshes.' },
      { title: 'Materials and rendering', summary: 'Light, camera and a first render.' },
    ],
    resources: [],
  },
]

export const COURSES: readonly Course[] = INPUTS.map(({ plannedLessonIds: _planned, ...rest }) => ({
  ...rest,
  ...deriveStatus({ ...rest, plannedLessonIds: _planned }),
}))

export const CATEGORIES: readonly CourseCategory[] = ['Engineering', 'Programming', 'Electronics', 'Developer tools', 'Security']

export const STATUS_LABEL: Record<CourseStatus, string> = {
  available: 'Interactive',
  in_development: 'In development',
  upcoming: 'Upcoming',
}

export function findCourse(id: string | undefined): Course | undefined {
  return COURSES.find((c) => c.id === id)
}

/** The course a lesson belongs to, if any. */
export function courseForLesson(lessonId: string): Course | undefined {
  return COURSES.find((c) => c.lessonIds.includes(lessonId))
}
