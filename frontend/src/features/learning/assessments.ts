import type { Predicate, SimulatorId } from '@sherpa/shared'
import type { Requirement } from '../../engine/assessmentEngine'
import { PRACTICE_ASSESSMENTS } from './assessmentsPractice'

/**
 * Challenge labs and final projects. Each defines the brief the learner sees and the requirements
 * Check My Work evaluates against the live simulator state. Nothing here is a sequence of steps.
 */
export interface AssessmentSpec {
  id: string
  kind: 'lab' | 'project'
  title: string
  tool: SimulatorId
  /** Lesson id whose starting scenario a practice simulator begins from. */
  scenario?: string
  brief: string
  objectives: string[]
  deliverables: string[]
  tools: string[]
  criteria: string[]
  requirements: Requirement[]
}

const eq = (field: string, value: string | number | boolean): Predicate => ({ op: 'equals', field, value })
const exactly = (field: string, n: number): Predicate => ({ op: 'inRange', field, min: n, max: n })
const atLeast = (field: string, n: number): Predicate => ({ op: 'inRange', field, min: n, max: 1_000_000 })
const near = (field: string, v: number, tol: number): Predicate => ({ op: 'inRange', field, min: v - tol, max: v + tol })
const any = (...conditions: Predicate[]): Predicate => ({ op: 'any', conditions })
/** True when some hole (in any creation order) matches: centre measured from the face's lower-left corner, diameter, kind and depth. */
const holeAt = (u: number, v: number, diameter: number, through: boolean, depth?: number): Predicate =>
  any(
    ...[1, 2, 3, 4, 5, 6].map((n) =>
      all(near(`hole${n}.u`, u, 0.5), near(`hole${n}.v`, v, 0.5), near(`hole${n}.diameter`, diameter, 0.01), eq(`hole${n}.through`, through), ...(depth === undefined ? [] : [near(`hole${n}.depth`, depth, 0.01)])),
    ),
  )
const all = (...conditions: Predicate[]): Predicate => ({ op: 'all', conditions })

const CAD_TOOLS = ['Sketch', 'Rectangle', 'Extrude', 'Fillet', 'Hole', 'Undo and Redo', 'Camera controls']
const CAD_CRITERIA = ['Dimensions are checked to the nearest 0.01 mm.', 'Holes are real cuts in the solid, not drawn on it.', 'You can check as often as you like; there is no penalty.']
const GIT_TOOLS = ['Terminal', 'File list', 'Commit history', 'Branch list']
const GH_TOOLS = ['Code, Branches, Pull requests and Commits tabs', 'File editor', 'Branch menu']
const OCT_TOOLS = ['Command Window', 'Script Editor', 'Workspace variables', 'Plot window']

const PLATE_TOOLS = [...CAD_TOOLS]

export const ASSESSMENTS: Record<string, AssessmentSpec> = {
  ...PRACTICE_ASSESSMENTS,
  'cad-name-tag': {
    id: 'cad-name-tag', kind: 'project', title: 'Design a 3D printable name tag', tool: 'onshape-sim',
    brief: 'Design a name tag that could be printed as it is: a flat plate with a key-ring hole and a recessed label area. Measure every position from the lower-left corner of the plate.',
    objectives: ['Turn a printable-part specification into a solid.', 'Cut a through hole and a blind recess in the right places.'],
    deliverables: [
      'A plate 70 × 25 mm on the Top plane, 4 mm thick.',
      'A key-ring hole: through hole, Ø5 mm, centre 6 mm from the left end and 12.5 mm from the bottom edge.',
      'A label recess: blind hole, Ø14 mm, 1.5 mm deep, centre 40 mm from the left end and 12.5 mm from the bottom edge.',
      'No other holes.',
    ],
    tools: PLATE_TOOLS, criteria: [...CAD_CRITERIA, 'Hole positions are accepted within 0.5 mm; diameters and depths within 0.01 mm.'],
    requirements: [
      { id: 'plate', text: 'Plate is 70 × 25 mm on the Top plane, 4 mm thick', check: all(eq('profile.plane', 'top'), exactly('profile.width', 70), exactly('profile.height', 25), eq('solid.count', 1), exactly('solid.depth', 4)) },
      { id: 'keyring', text: 'Key-ring through hole Ø5 mm is in position', check: holeAt(6, 12.5, 5, true) },
      { id: 'recess', text: 'Label recess Ø14 mm, 1.5 mm deep is in position', check: holeAt(40, 12.5, 14, false, 1.5) },
      { id: 'count', text: 'The part has exactly two holes', check: exactly('hole.count', 2) },
    ],
  },
  'cad-independent-challenge': {
    id: 'cad-independent-challenge', kind: 'project', title: 'Independent modelling challenge', tool: 'onshape-sim',
    brief: 'Model a mounting plate that combines every operation you have learned. Measure every position from the lower-left corner of the plate.',
    objectives: ['Plan a multi-feature part before you start.', 'Place repeated holes accurately.', 'Combine through holes and a blind pocket in one part.'],
    deliverables: [
      'A plate 100 × 60 mm on the Top plane, 8 mm thick.',
      'Four through holes, Ø6 mm, each centred 10 mm in from two edges (a hole near every corner).',
      'One blind pocket, Ø20 mm, 4 mm deep, centred on the plate (50 mm, 30 mm).',
      'No other holes.',
    ],
    tools: PLATE_TOOLS, criteria: [...CAD_CRITERIA, 'Hole positions are accepted within 0.5 mm; diameters and depths within 0.01 mm.'],
    requirements: [
      { id: 'plate', text: 'Plate is 100 × 60 mm on the Top plane, 8 mm thick', check: all(eq('profile.plane', 'top'), exactly('profile.width', 100), exactly('profile.height', 60), eq('solid.count', 1), exactly('solid.depth', 8)) },
      { id: 'corner-1', text: 'Mounting hole near the lower-left corner', check: holeAt(10, 10, 6, true) },
      { id: 'corner-2', text: 'Mounting hole near the lower-right corner', check: holeAt(90, 10, 6, true) },
      { id: 'corner-3', text: 'Mounting hole near the upper-left corner', check: holeAt(10, 50, 6, true) },
      { id: 'corner-4', text: 'Mounting hole near the upper-right corner', check: holeAt(90, 50, 6, true) },
      { id: 'pocket', text: 'Central blind pocket Ø20 mm, 4 mm deep', check: holeAt(50, 30, 20, false, 4) },
      { id: 'count', text: 'The part has exactly five holes', check: exactly('hole.count', 5) },
    ],
  },
  'cad-build-to-spec': {
    id: 'cad-build-to-spec', kind: 'lab', title: 'Build a base plate to spec', tool: 'onshape-sim',
    brief: 'Model a rectangular base plate from the specification below. Decide the plane, sketch, dimensions and operations yourself.',
    objectives: ['Read a specification and turn it into a 3D solid.', 'Apply exact dimensions.'],
    deliverables: ['A base plate 120 mm × 80 mm, 25 mm thick, sketched on the Top plane.'],
    tools: CAD_TOOLS, criteria: CAD_CRITERIA,
    requirements: [
      { id: 'footprint', text: 'Footprint is 120 × 80 mm on the Top plane', check: all(eq('profile.count', 1), eq('profile.plane', 'top'), exactly('profile.width', 120), exactly('profile.height', 80)) },
      { id: 'thickness', text: 'Solid is 25 mm thick', check: all(eq('solid.count', 1), exactly('solid.depth', 25)) },
    ],
  },
  'cad-mounting-bracket': {
    id: 'cad-mounting-bracket', kind: 'project', title: 'Design a mounting bracket', tool: 'onshape-sim',
    brief: 'Produce the mounting bracket base described in the deliverables, working entirely on your own.',
    objectives: ['Plan a part from a written specification.', 'Combine sketch, extrude and fillet.'],
    deliverables: ['An 80 × 50 mm bracket base on the Top plane, 12 mm thick, with one 4 mm fillet on an edge.'],
    tools: CAD_TOOLS, criteria: CAD_CRITERIA,
    requirements: [
      { id: 'footprint', text: 'Footprint is 80 × 50 mm on the Top plane', check: all(eq('profile.count', 1), eq('profile.plane', 'top'), exactly('profile.width', 80), exactly('profile.height', 50)) },
      { id: 'thickness', text: 'Solid is 12 mm thick', check: all(eq('solid.count', 1), exactly('solid.depth', 12)) },
      { id: 'fillet', text: 'One 4 mm fillet is applied', check: all(eq('fillet.count', 1), exactly('fillet.appliedRadius', 4)) },
    ],
  },
  'git-branching': {
    id: 'git-branching', kind: 'lab', title: 'Branch and commit', tool: 'git-sim',
    brief: 'Start from an empty folder. Show that you can record history on main and then work on a separate branch.',
    objectives: ['Create a repository and record history.', 'Work on a feature branch without changing main.'],
    deliverables: ['A repository with a commit on main.', 'A second branch that you are working on, with its own commit.'],
    tools: GIT_TOOLS, criteria: ['Checks read the actual repository state.', 'Any valid sequence that reaches the end state passes.'],
    requirements: [
      { id: 'main-commit', text: 'The repository has history on main', check: all(eq('git.initialized', true), atLeast('git.commitCount', 1)) },
      { id: 'branch', text: 'A second branch exists', check: atLeast('git.branchCount', 2) },
      { id: 'feature-commit', text: 'You are on a branch other than main, with a new commit', check: all(atLeast('git.commitCount', 2), { op: 'notEquals', field: 'git.currentBranch', value: 'main' }) },
    ],
  },
  'git-workflow-challenge': {
    id: 'git-workflow-challenge', kind: 'project', title: 'Complete a Git workflow', tool: 'git-sim',
    brief: 'Take a new project from nothing to published work using Git. Choose each command yourself.',
    objectives: ['Run an end-to-end workflow.', 'Integrate feature work and publish it.'],
    deliverables: ['A repository with history.', 'Feature work merged into main.', 'A remote configured and main pushed.'],
    tools: GIT_TOOLS, criteria: ['Checks read the actual repository state.', 'Any valid sequence that reaches the end state passes.'],
    requirements: [
      { id: 'repo', text: 'The repository is initialised and has history', check: all(eq('git.initialized', true), atLeast('git.commitCount', 1)) },
      { id: 'feature', text: 'Feature work was done on a separate branch', check: all(atLeast('git.branchCount', 2), atLeast('git.commitCount', 2)) },
      { id: 'merged', text: 'The feature is merged and you are on main', check: all(eq('git.currentBranch', 'main'), atLeast('git.mergedCount', 1)) },
      { id: 'pushed', text: 'A remote is configured and your work is pushed', check: all(eq('git.remoteConfigured', true), atLeast('git.pushedCount', 1)) },
    ],
  },
  'github-first-pr': {
    id: 'github-first-pr', kind: 'lab', title: 'Open a pull request', tool: 'github-sim',
    brief: 'Propose a change to the practice repository the way a contributor would.',
    objectives: ['Make a change on a branch.', 'Open a pull request for review.'],
    deliverables: ['A new branch with an edited README.md committed.', 'An open pull request from that branch.'],
    tools: GH_TOOLS, criteria: ['Checks read the repository state.', 'Any valid route to the end state passes.'],
    requirements: [
      { id: 'branch', text: 'You created a branch of your own', check: atLeast('repo.branchCount', 3) },
      { id: 'edit', text: 'README.md was edited and committed', check: all(eq('repo.editedFile', true), atLeast('repo.commitCount', 3)) },
      { id: 'pr', text: 'A pull request is open', check: atLeast('repo.prCount', 2) },
    ],
  },
  'github-merge-pr': {
    id: 'github-merge-pr', kind: 'project', title: 'Merge a reviewed contribution', tool: 'github-sim',
    brief: 'A contribution is waiting for you. Take it through review to the end of its life on main.',
    objectives: ['Review before merging.', 'Leave the repository tidy.'],
    deliverables: ['An approved pull request merged into main.', 'The merged branch removed.'],
    tools: GH_TOOLS, criteria: ['Checks read the repository state.', 'Any valid route to the end state passes.'],
    requirements: [
      { id: 'approved', text: 'The pull request was approved', check: eq('repo.prApproved', true) },
      { id: 'merged', text: 'It is merged into main', check: all(eq('repo.prMerged', true), atLeast('repo.mainCommitCount', 2)) },
      { id: 'cleanup', text: 'The merged branch was deleted', check: atLeast('repo.deletedBranchCount', 1) },
    ],
  },
  'octave-linear-equations': {
    id: 'octave-linear-equations', kind: 'lab', title: 'Solve a linear system', tool: 'octave-sim',
    brief: 'Solve a two-equation linear system with matrices in the Command Window.',
    objectives: ['Represent a system as Ax = b.', 'Solve it numerically.'],
    deliverables: ['A 2 × 2 coefficient matrix A.', 'A 2 × 1 right-hand side b.', 'The solution x computed with matrix division.'],
    tools: OCT_TOOLS, criteria: ['Checks read the Workspace and the commands you ran.', 'Any values that make a valid 2 × 2 system pass.'],
    requirements: [
      { id: 'a', text: 'A 2 × 2 coefficient matrix exists', check: all(eq('octave.hasMatrix', true), exactly('octave.matrixRows', 2), exactly('octave.matrixCols', 2)), sticky: true },
      { id: 'b', text: 'A 2 × 1 right-hand side exists', check: all(exactly('octave.matrixRows', 2), exactly('octave.matrixCols', 1)), sticky: true },
      { id: 'x', text: 'The system was solved with matrix division', check: atLeast('octave.solvedLinearCount', 1), sticky: true },
    ],
  },
  'octave-signal-project': {
    id: 'octave-signal-project', kind: 'project', title: 'Engineering signal analysis', tool: 'octave-sim',
    brief: 'Generate a signal, compute a damped version of it and present it as a labelled plot.',
    objectives: ['Build a time vector.', 'Apply mathematical functions to a vector.', 'Present results clearly.'],
    deliverables: ['A 50-point time vector.', 'A damped cosine signal computed from it.', 'A plot of 50 points with axis labels, made with the Script Editor.'],
    tools: OCT_TOOLS, criteria: ['Checks read the Workspace and the plot.', 'Any correct approach passes.'],
    requirements: [
      { id: 't', text: 'A 50-point time vector exists', check: all(eq('octave.hasVector', true), exactly('octave.matrixCols', 50)), sticky: true },
      { id: 'signal', text: 'A signal was computed using at least two math functions', check: all(eq('octave.lastResultType', 'vector'), { op: 'inRange', field: 'octave.mathFuncCount', min: 2, max: 100 }), sticky: true },
      { id: 'plot', text: 'A 50-point plot with labels exists', check: all(atLeast('octave.plotCount', 1), exactly('octave.plotPointCount', 50), eq('octave.plotHasLabels', true)), sticky: true },
    ],
  },
}

export const assessmentFor = (id: string | undefined): AssessmentSpec | null => (id ? (ASSESSMENTS[id] ?? null) : null)
