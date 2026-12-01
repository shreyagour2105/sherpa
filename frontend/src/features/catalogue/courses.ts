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
  /** Short tool name for tabs and switchers, e.g. "KiCad". */
  shortTitle: string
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

type CourseInput = Omit<Course, 'status' | 'lessonIds' | 'shortTitle'> & { plannedLessonIds?: string[] }

function deriveStatus(input: CourseInput): Pick<Course, 'status' | 'lessonIds'> {
  const sim = input.simulator ? SIMULATOR_REGISTRY[input.simulator] : undefined
  const lessons = (input.plannedLessonIds ?? []).filter((id) => REVIEWED_LESSON_IDS.includes(id))
  if (sim?.status === 'available' && lessons.length > 0 && lessons.length === (input.plannedLessonIds ?? []).length) {
    return { status: 'available', lessonIds: lessons }
  }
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
      'Work like a real team in a practice repository: read a project, branch and commit, review and merge pull requests, track work in issues, and publish a release. Nothing is pushed to real GitHub.',
    difficulty: 'Beginner',
    prerequisites: ['None. Git Fundamentals helps but isn’t required.'],
    objectives: [
      'Read a repository: README, files, history and clone address',
      'Make changes safely on a branch with clear commits',
      'Open, review, comment on and merge a pull request',
      'Write, label, assign and close issues',
      'Link a pull request so merging closes an issue',
      'Fork a project, read an Actions run and publish a release',
    ],
    modules: [
      { title: 'Find your way around', summary: 'README, history, clone, issues, stars and watching.' },
      { title: 'Branches and commits', summary: 'Fix a typo on a branch and commit it with a clear message.' },
      { title: 'Pull requests', summary: 'Review a teammate’s branch: diff, checks, comment, merge, delete.' },
      { title: 'Issues', summary: 'A specific title, labels, an assignee, and closing with a note.' },
      { title: 'Fix an issue end to end', summary: 'Branch, fix, “Fixes #1”, check CI and merge — with less guidance.' },
      { title: 'Forks, Actions and releases', summary: 'Fork, read a workflow run, and publish v1.0.0.' },
      { title: 'Not covered yet', summary: 'Projects, Discussions, Wiki, Codespaces, branch protection and settings.' },
    ],
    resources: [{ title: 'GitHub Docs', url: 'https://docs.github.com/', note: 'Content licensed CC BY 4.0' }],
    simulator: 'github-sim',
    plannedLessonIds: [
      'github-repo-tour',
      'github-branch-commit',
      'github-pull-request',
      'github-issues',
      'github-fix-issue',
      'github-fork-actions-release',
    ],
  },
  {
    id: 'git-fundamentals',
    title: 'Git Fundamentals',
    category: 'Developer tools',
    description:
      'Track changes from the command line in a practice terminal: init, status, add, commit, diff, log, branches and merging. Nothing runs on your computer.',
    difficulty: 'Beginner',
    prerequisites: ['None. Comfort typing commands helps but isn’t required.'],
    objectives: [
      'Turn a folder into a repository and read git status',
      'Stage and commit changes with clear messages',
      'See exactly what changed with git diff',
      'Read the history with git log',
      'Create a branch, commit on it and merge it back',
    ],
    modules: [
      { title: 'Your first commit', summary: 'git init, status, add, commit and log.' },
      { title: 'Track a change', summary: 'Edit a file, read the diff, stage and commit it.' },
      { title: 'Branches', summary: 'Work on a branch, switch back to main and merge.' },
    ],
    resources: [
      { title: 'Git reference documentation', url: 'https://git-scm.com/docs' },
      { title: 'Pro Git (book)', url: 'https://git-scm.com/book/en/v2', note: 'CC BY-NC-SA; linked only' },
      { title: 'Software Carpentry: Version Control with Git', url: 'https://swcarpentry.github.io/git-novice/' },
    ],
    simulator: 'git-sim',
    plannedLessonIds: ['git-first-commit', 'git-track-changes', 'git-branches'],
  },
  {
    id: 'numerical-computing',
    title: 'MATLAB and GNU Octave',
    category: 'Engineering',
    description:
      'Use a numerical computing Command Window to store variables, work on whole vectors at once, avoid the matrix-vs-element-wise trap and plot a labelled function.',
    difficulty: 'Beginner',
    prerequisites: ['High-school algebra'],
    objectives: [
      'Create variables, vectors and matrices',
      'Use element-wise operations (.* ./ .^) correctly',
      'Summarise data with functions like mean and sum',
      'Plot a function and label the axes',
    ],
    modules: [
      { title: 'The Command Window', summary: 'Variables, vectors and the workspace.' },
      { title: 'Element-wise operations', summary: 'The dot that changes everything, and a first matrix.' },
      { title: 'Plotting', summary: 'linspace, sin, plot, xlabel and title.' },
    ],
    resources: [{ title: 'GNU Octave documentation', url: 'https://docs.octave.org/latest/' }],
    simulator: 'octave-sim',
    plannedLessonIds: ['octave-command-window', 'octave-elementwise', 'octave-plot'],
  },
  {
    id: 'python-for-engineers',
    title: 'Python Programming',
    category: 'Programming',
    description:
      'Write your first lines of Python at an interactive prompt: variables, printing, lists, built-in functions, decisions and loops — and read the errors that come with them.',
    difficulty: 'Beginner',
    prerequisites: ['None'],
    objectives: [
      'Use variables for text and numbers, and print them',
      'Read a TypeError and fix it',
      'Build and grow a list, then count, total and compare it',
      'Make decisions with if and repeat work with for',
    ],
    modules: [
      { title: 'Values and variables', summary: 'Strings, numbers, print and the str + int trap.' },
      { title: 'Lists', summary: 'append, len, sum, max and a running average.' },
      { title: 'Decisions and loops', summary: 'Comparisons, if and for.' },
    ],
    resources: [{ title: 'The Python Tutorial', url: 'https://docs.python.org/3/tutorial/' }],
    simulator: 'python-sim',
    plannedLessonIds: ['python-values', 'python-lists', 'python-decisions'],
  },
  {
    id: 'c-programming',
    title: 'C Programming',
    category: 'Programming',
    description:
      'Edit, compile and run C programs in a practice editor and terminal. Read compiler errors, rebuild after every change and see why types matter in arithmetic.',
    difficulty: 'Intermediate',
    prerequisites: ['Basic programming in any language helps'],
    objectives: [
      'Compile a C program with gcc and run it',
      'Rebuild after every change to the source',
      'Read a compiler error and fix it',
      'Choose between int and double, match printf formats and cast',
    ],
    modules: [
      { title: 'Compile and run', summary: 'gcc, -o, ./program and why rebuilding matters.' },
      { title: 'Compiler errors', summary: 'Read file:line:column and fix a missing semicolon.' },
      { title: 'Types', summary: 'Integer division, %.2f and casting to double.' },
    ],
    resources: [
      { title: 'C reference (cppreference.com)', url: 'https://en.cppreference.com/w/c' },
      { title: 'GCC online documentation', url: 'https://gcc.gnu.org/onlinedocs/' },
    ],
    simulator: 'c-sim',
    plannedLessonIds: ['c-compile-run', 'c-fix-errors', 'c-types'],
  },
  {
    id: 'arduino-basics',
    title: 'Arduino',
    category: 'Electronics',
    description:
      'Write sketches for a practice Arduino Uno: blink the built-in LED, change its timing and read a knob over serial. Verify, upload and watch the board respond.',
    difficulty: 'Beginner',
    prerequisites: ['None'],
    objectives: [
      'Explain what setup() and loop() are for',
      'Drive a digital output with pinMode and digitalWrite',
      'Verify and upload, and know the board runs the last upload',
      'Read an analogue input and print it to the Serial Monitor',
    ],
    modules: [
      { title: 'Blink', summary: 'pinMode, digitalWrite, delay, Verify and Upload.' },
      { title: 'Timing', summary: 'Change delays and re-upload.' },
      { title: 'Sensors', summary: 'analogRead, Serial.println and the Serial Monitor.' },
    ],
    resources: [{ title: 'Arduino Documentation', url: 'https://docs.arduino.cc/' }],
    simulator: 'arduino-sim',
    plannedLessonIds: ['arduino-blink', 'arduino-timing', 'arduino-sensor'],
  },
  {
    id: 'pcb-design',
    title: 'KiCad and PCB Design',
    category: 'Electronics',
    description:
      'Go from a circuit diagram to a routed board in a practice schematic and PCB editor: symbols, wires, the electrical rules check, footprints, traces and the design rules check.',
    difficulty: 'Intermediate',
    prerequisites: ['Basic circuits: voltage, current and resistance'],
    objectives: [
      'Place symbols and wire them into a complete circuit',
      'Use the electrical rules check to catch mistakes',
      'Assign footprints that match the real parts',
      'Route traces and pass the design rules check',
    ],
    modules: [
      { title: 'Schematic capture', summary: 'Battery, resistor and LED, wired and checked.' },
      { title: 'Footprints', summary: 'R_0805 and a 3 mm LED, applied to the design.' },
      { title: 'Board layout', summary: 'Update the PCB, route the ratsnest and run DRC.' },
    ],
    resources: [{ title: 'KiCad Documentation', url: 'https://docs.kicad.org/' }],
    simulator: 'kicad-sim',
    plannedLessonIds: ['kicad-schematic', 'kicad-footprints', 'kicad-pcb'],
  },
  {
    id: 'linux-command-line',
    title: 'Linux and Shell',
    category: 'Developer tools',
    description:
      'Move around a filesystem, manage files safely and chain commands with pipes and redirection, in a practice shell with a live view of every file.',
    difficulty: 'Beginner',
    prerequisites: ['None'],
    objectives: [
      'Know where you are and move around with pwd, ls and cd',
      'Read files and use relative paths',
      'Create, move, copy and remove files safely',
      'Search text with grep and read manual pages',
      'Combine commands with pipes and save output with redirection',
    ],
    modules: [
      { title: 'Find your way around', summary: 'pwd, ls, cd, cat and the .. shortcut.' },
      { title: 'Manage files', summary: 'mkdir, mv, cp and rm — and checking your work.' },
      { title: 'Pipes and redirection', summary: 'grep a log, count with wc and save to a file.' },
    ],
    resources: [
      { title: 'GNU Coreutils manual', url: 'https://www.gnu.org/software/coreutils/manual/coreutils.html' },
      { title: 'The Linux Command Line (William Shotts)', url: 'https://linuxcommand.org/tlcl.php', note: 'Free book, CC BY-NC-ND' },
    ],
    simulator: 'linux-sim',
    plannedLessonIds: ['linux-navigate', 'linux-files', 'linux-pipes'],
  },
  {
    id: 'web-development',
    title: 'Web Development',
    category: 'Programming',
    description:
      'Build a page with HTML, style it with CSS and make it respond with JavaScript, in a practice editor with a live preview.',
    difficulty: 'Beginner',
    prerequisites: ['None'],
    objectives: [
      'Structure content with headings, paragraphs, links and lists',
      'Write CSS rules and lay out elements with flexbox',
      'Select elements and respond to clicks with JavaScript',
    ],
    modules: [
      { title: 'Structure', summary: 'h1, p, a and ul in index.html.' },
      { title: 'Style', summary: 'Selectors, colour, readable text and flexbox.' },
      { title: 'Interactivity', summary: 'querySelector, addEventListener and textContent.' },
    ],
    resources: [{ title: 'MDN: Learn web development', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development' }],
    simulator: 'web-sim',
    plannedLessonIds: ['web-structure', 'web-style', 'web-interactive'],
  },
  {
    id: 'cybersecurity-fundamentals',
    title: 'Cybersecurity Fundamentals',
    category: 'Security',
    description:
      'Find and fix three of the most common web application flaws in a deliberately vulnerable practice app: SQL injection, broken access control and weak password storage.',
    difficulty: 'Beginner',
    prerequisites: ['A basic idea of how websites work'],
    objectives: [
      'Explain how SQL injection works and prevent it with parameterised queries',
      'Spot and fix broken access control',
      'Store passwords as slow, salted hashes',
      'Slow down password guessing with sign-in limits',
      'Prove every fix by re-running the attack',
    ],
    modules: [
      { title: 'SQL injection', summary: 'Break a login with a quote, then fix it with parameters.' },
      { title: 'Access control', summary: 'Another customer’s invoice, and the ownership check that stops it.' },
      { title: 'Passwords', summary: 'Plain text, a guessing script, hashing and rate limits.' },
    ],
    resources: [
      { title: 'OWASP Top 10', url: 'https://owasp.org/www-project-top-ten/' },
      { title: 'OWASP Cheat Sheet Series', url: 'https://cheatsheetseries.owasp.org/' },
    ],
    simulator: 'security-sim',
    plannedLessonIds: ['sec-sql-injection', 'sec-access-control', 'sec-passwords'],
  },
  {
    id: 'blender',
    title: 'Blender',
    category: 'Engineering',
    description:
      'Learn the basics of 3D modelling and rendering in a practice editor: select and move objects, add shapes, use modifiers and smooth shading, apply materials and render an image.',
    difficulty: 'Beginner',
    prerequisites: ['None; 3D CAD Fundamentals helps'],
    objectives: [
      'Select objects in the Outliner and the viewport',
      'Move and scale objects with exact values',
      'Use a Bevel modifier and smooth shading',
      'Apply a material and render from the scene camera',
    ],
    modules: [
      { title: 'Objects', summary: 'Select, move, add a sphere and scale it.' },
      { title: 'Modifiers and shading', summary: 'Bevel with segments, Shade Smooth.' },
      { title: 'Materials and rendering', summary: 'A base colour and a first render.' },
    ],
    resources: [{ title: 'Blender Manual', url: 'https://docs.blender.org/manual/en/latest/' }],
    simulator: 'blender-sim',
    plannedLessonIds: ['blender-objects', 'blender-modeling', 'blender-render'],
  },
]

const SHORT_TITLE: Record<string, string> = {
  'cad-fundamentals': '3D CAD',
  'github-collaboration': 'GitHub',
  'digital-electronics': 'Digital logic',
  'git-fundamentals': 'Git',
  'numerical-computing': 'MATLAB / Octave',
  'python-for-engineers': 'Python',
  'c-programming': 'C',
  'arduino-basics': 'Arduino',
  'pcb-design': 'KiCad',
  'linux-command-line': 'Linux shell',
  'web-development': 'Web',
  'cybersecurity-fundamentals': 'Security',
  blender: 'Blender',
}

export const COURSES: readonly Course[] = INPUTS.map(({ plannedLessonIds: _planned, ...rest }) => ({
  ...rest,
  shortTitle: SHORT_TITLE[rest.id] ?? rest.title,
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
