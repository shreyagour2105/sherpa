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

export interface CurriculumItem {
  id: string
  title: string
  lessonId?: string
  status: 'available' | 'upcoming'
  note?: string
}

export interface CurriculumModule {
  id: string
  title: string
  summary: string
  items: CurriculumItem[]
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
  curriculum?: CurriculumModule[]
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
      'Move around a 3D workspace, sketch on a reference plane, set exact dimensions, extrude solids, round edges with fillets, and build a practical bracket.',
    difficulty: 'Beginner',
    prerequisites: ['None. A mouse or trackpad helps for orbiting the view.'],
    objectives: [
      'Orbit, pan, zoom and reset a 3D view',
      'Choose the right reference plane for how a part will face',
      'Draw a rectangle and give it exact dimensions',
      'Extrude a closed profile into a solid and apply a fillet',
    ],
    modules: [
      { title: 'Getting Started', summary: 'Viewport orientation, camera controls, and reference planes.' },
      { title: 'Sketching Fundamentals', summary: 'Rectangle sketching and exact millimetre dimensioning.' },
      { title: '3D Modelling', summary: 'Extrusion, solid creation, and rounded edge fillets.' },
      { title: 'Practical Projects', summary: 'Independent bracket modelling challenge.' },
    ],
    curriculum: [
      {
        id: 'mod-getting-started',
        title: 'Module 1: Getting Started',
        summary: 'Viewport navigation and reference planes.',
        items: [
          { id: 'cad-orientation', title: 'Finding your way around 3D CAD', lessonId: 'cad-orientation', status: 'available' },
          { id: 'cad-camera-controls', title: 'Camera controls: orbit, pan, zoom and reset', lessonId: 'cad-camera-controls', status: 'available' },
          { id: 'cad-sketch-planes', title: 'Understanding Top, Front and Right sketch planes', lessonId: 'cad-sketch-planes', status: 'available' },
        ],
      },
      {
        id: 'mod-sketching',
        title: 'Module 2: Sketching Fundamentals',
        summary: '2D profiles and dimensional precision.',
        items: [
          { id: 'cad-sketch-extrude', title: 'Sketch a rectangle and extrude a block', lessonId: 'cad-sketch-extrude', status: 'available' },
          { id: 'cad-sketch-circles', title: 'Drawing and dimensioning circles', status: 'upcoming', note: 'Requires circle sketch tool' },
          { id: 'cad-sketch-constraints', title: 'Sketch constraints and precision', status: 'upcoming', note: 'Requires constraint solver' },
        ],
      },
      {
        id: 'mod-modelling',
        title: 'Module 3: 3D Modelling',
        summary: 'Solids and edge finishing.',
        items: [
          { id: 'cad-extrusion-solids', title: 'Extrusion and solid creation', lessonId: 'cad-extrusion-solids', status: 'available' },
          { id: 'cad-fillets-edges', title: 'Fillets and rounded edges', lessonId: 'cad-fillets-edges', status: 'available' },
          { id: 'cad-holes-cutouts', title: 'Creating holes and cutouts', status: 'upcoming', note: 'Requires boolean cut tool' },
          { id: 'cad-chamfers', title: 'Chamfers and edge finishing', status: 'upcoming', note: 'Requires chamfer tool' },
        ],
      },
      {
        id: 'mod-projects',
        title: 'Module 4: Practical Projects',
        summary: 'Apply your skills independently.',
        items: [
          { id: 'cad-name-tag', title: 'Design a 3D printable name tag', status: 'upcoming', note: 'Requires 3D text engraving' },
          { id: 'cad-mounting-bracket', title: 'Design a mounting bracket', lessonId: 'cad-mounting-bracket', status: 'available' },
          { id: 'cad-independent-challenge', title: 'Independent modelling challenge', status: 'upcoming', note: 'Requires multi-feature support' },
        ],
      },
    ],
    resources: [{ title: 'FreeCAD Documentation', url: 'https://wiki.freecad.org/', note: 'Concepts checked against; no text copied' }],
    simulator: 'onshape-sim',
    plannedLessonIds: [
      'cad-orientation',
      'cad-camera-controls',
      'cad-sketch-planes',
      'cad-sketch-extrude',
      'cad-extrusion-solids',
      'cad-fillets-edges',
      'cad-mounting-bracket',
    ],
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
      'Branch, edit Markdown, commit, open and review pull requests, track issues and merge changes in a simulated practice repository.',
    difficulty: 'Beginner',
    prerequisites: ['None'],
    objectives: [
      'Explore repository files, branches, and Markdown documentation',
      'Create a branch, edit a file, and commit changes',
      'Open, review, comment on, and approve a pull request',
      'Track issues with labels and merge reviewed changes into main',
    ],
    modules: [
      { title: 'Repository orientation', summary: 'Navigate repository structure and edit Markdown documentation.' },
      { title: 'Collaboration', summary: 'Branch, commit, open a pull request, and review diffs.' },
      { title: 'Project participation', summary: 'Track issues and merge reviewed pull requests safely.' },
    ],
    curriculum: [
      {
        id: 'gh-mod-orientation',
        title: 'Module 1: Repository orientation',
        summary: 'Explore files, branches, and Markdown documentation.',
        items: [
          { id: 'github-explore-repo', title: 'Explore a repository', lessonId: 'github-explore-repo', status: 'available' },
          { id: 'github-markdown-docs', title: 'Markdown documentation', lessonId: 'github-markdown-docs', status: 'available' },
        ],
      },
      {
        id: 'gh-mod-collaboration',
        title: 'Module 2: Collaboration',
        summary: 'Branching, committing, pull requests, and code review.',
        items: [
          { id: 'github-branches', title: 'Create and switch branches', lessonId: 'github-branches', status: 'available' },
          { id: 'github-edit-commit', title: 'Edit and commit changes', lessonId: 'github-edit-commit', status: 'available' },
          { id: 'github-first-pr', title: 'Your first pull request', lessonId: 'github-first-pr', status: 'available' },
          { id: 'github-review-pr', title: 'Review a pull request', lessonId: 'github-review-pr', status: 'available' },
        ],
      },
      {
        id: 'gh-mod-participation',
        title: 'Module 3: Project participation',
        summary: 'Issues, labels, and merging contributions.',
        items: [
          { id: 'github-issues', title: 'Issues and project collaboration', lessonId: 'github-issues', status: 'available' },
          { id: 'github-merge-pr', title: 'Merge your first contribution', lessonId: 'github-merge-pr', status: 'available' },
        ],
      },
    ],
    resources: [
      { title: 'GitHub Skills', url: 'https://skills.github.com/', note: 'MIT License' },
      { title: 'GitHub Docs', url: 'https://docs.github.com/', note: 'Content licensed CC BY 4.0' },
    ],
    simulator: 'github-sim',
    plannedLessonIds: [
      'github-explore-repo',
      'github-markdown-docs',
      'github-branches',
      'github-edit-commit',
      'github-first-pr',
      'github-review-pr',
      'github-issues',
      'github-merge-pr',
    ],
  },
  {
    id: 'git-fundamentals',
    title: 'Git Fundamentals',
    category: 'Developer tools',
    description:
      'Track changes from the command line: init, status, add, commit, diff, log, branch, switch, merge and simulated remotes.',
    difficulty: 'Beginner',
    prerequisites: ['Comfort typing commands is helpful but not required'],
    objectives: [
      'Initialise a repository and inspect untracked, modified, and staged files',
      'Stage and commit snapshots with clear commit messages',
      'Inspect changes and history with diff, log, and HEAD',
      'Branch, switch, merge, and collaborate with simulated remotes',
    ],
    modules: [
      { title: 'Getting started', summary: 'Initialise a repository, inspect status, stage, and commit.' },
      { title: 'Working with history', summary: 'Inspect diffs, read commit logs, branch, and merge.' },
      { title: 'Practical collaboration', summary: 'Simulate remotes and complete an end-to-end Git workflow.' },
    ],
    curriculum: [
      {
        id: 'git-mod-start',
        title: 'Module 1: Getting started',
        summary: 'Repository initialisation, working tree status, staging, and commits.',
        items: [
          { id: 'git-init', title: 'Understanding version control', lessonId: 'git-init', status: 'available' },
          { id: 'git-status', title: 'Inspect repository status', lessonId: 'git-status', status: 'available' },
          { id: 'git-add', title: 'Staging changes', lessonId: 'git-add', status: 'available' },
          { id: 'git-commit', title: 'Making your first commit', lessonId: 'git-commit', status: 'available' },
        ],
      },
      {
        id: 'git-mod-history',
        title: 'Module 2: Working with history',
        summary: 'Diffs, commit history, HEAD, branching, and merging.',
        items: [
          { id: 'git-diff', title: 'Inspect changes', lessonId: 'git-diff', status: 'available' },
          { id: 'git-log', title: 'Understanding commit history', lessonId: 'git-log', status: 'available' },
          { id: 'git-branching', title: 'Branching', lessonId: 'git-branching', status: 'available' },
          { id: 'git-merging', title: 'Merging', lessonId: 'git-merging', status: 'available' },
        ],
      },
      {
        id: 'git-mod-collab',
        title: 'Module 3: Practical collaboration',
        summary: 'Simulated remotes and an independent Git workflow challenge.',
        items: [
          { id: 'git-remotes', title: 'Remote repository concepts', lessonId: 'git-remotes', status: 'available' },
          { id: 'git-workflow-challenge', title: 'Complete Git workflow challenge', lessonId: 'git-workflow-challenge', status: 'available' },
        ],
      },
    ],
    resources: [
      { title: 'Software Carpentry: Version Control with Git', url: 'https://swcarpentry.github.io/git-novice/', note: 'CC BY 4.0' },
      { title: 'Learn Git Branching', url: 'https://learngitbranching.js.org/', note: 'MIT License' },
      { title: 'Pro Git (book)', url: 'https://git-scm.com/book/en/v2', note: 'CC BY-NC-SA; linked only' },
    ],
    simulator: 'git-sim',
    plannedLessonIds: [
      'git-init',
      'git-status',
      'git-add',
      'git-commit',
      'git-diff',
      'git-log',
      'git-branching',
      'git-merging',
      'git-remotes',
      'git-workflow-challenge',
    ],
  },
  {
    id: 'numerical-computing',
    title: 'MATLAB and GNU Octave',
    category: 'Engineering',
    description:
      'Use an Octave-inspired numerical computing environment to build vectors, manipulate matrices, solve linear systems and plot waveforms.',
    difficulty: 'Beginner',
    prerequisites: ['High-school algebra'],
    objectives: [
      'Evaluate arithmetic expressions and store workspace variables',
      'Create vectors and matrices using 1-based indexing and colon ranges',
      'Perform matrix and element-wise operations and solve linear systems',
      'Evaluate math functions and plot labelled engineering waveforms',
    ],
    modules: [
      { title: 'Numerical computing fundamentals', summary: 'Command window arithmetic, variables, and vectors.' },
      { title: 'Matrices', summary: 'Matrix creation, 1-based indexing, operations, and linear equations.' },
      { title: 'Engineering visualisation', summary: 'Mathematical functions, plotting, and a signal mini-project.' },
    ],
    curriculum: [
      {
        id: 'oct-mod-fundamentals',
        title: 'Module 1: Numerical computing fundamentals',
        summary: 'Command window, variables, and vectors.',
        items: [
          { id: 'octave-command-window', title: 'Command window and arithmetic', lessonId: 'octave-command-window', status: 'available' },
          { id: 'octave-variables', title: 'Variables and expressions', lessonId: 'octave-variables', status: 'available' },
          { id: 'octave-vectors', title: 'Vectors', lessonId: 'octave-vectors', status: 'available' },
        ],
      },
      {
        id: 'oct-mod-matrices',
        title: 'Module 2: Matrices',
        summary: 'Matrices, 1-based indexing, operations, and linear equations.',
        items: [
          { id: 'octave-matrices', title: 'Matrix creation', lessonId: 'octave-matrices', status: 'available' },
          { id: 'octave-indexing', title: 'Matrix indexing', lessonId: 'octave-indexing', status: 'available' },
          { id: 'octave-matrix-ops', title: 'Matrix operations', lessonId: 'octave-matrix-ops', status: 'available' },
          { id: 'octave-linear-equations', title: 'Linear equations', lessonId: 'octave-linear-equations', status: 'available' },
        ],
      },
      {
        id: 'oct-mod-vis',
        title: 'Module 3: Engineering visualisation',
        summary: 'Math functions, plotting, and sinusoidal signal project.',
        items: [
          { id: 'octave-math-functions', title: 'Mathematical functions', lessonId: 'octave-math-functions', status: 'available' },
          { id: 'octave-plotting', title: 'Plotting functions', lessonId: 'octave-plotting', status: 'available' },
          { id: 'octave-signal-project', title: 'Engineering mini-project', lessonId: 'octave-signal-project', status: 'available' },
        ],
      },
    ],
    resources: [
      { title: 'GNU Octave documentation', url: 'https://docs.octave.org/latest/' },
      { title: 'Math.js', url: 'https://mathjs.org/', note: 'Apache-2.0 License' },
    ],
    simulator: 'octave-sim',
    plannedLessonIds: [
      'octave-command-window',
      'octave-variables',
      'octave-vectors',
      'octave-matrices',
      'octave-indexing',
      'octave-matrix-ops',
      'octave-linear-equations',
      'octave-math-functions',
      'octave-plotting',
      'octave-signal-project',
    ],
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
