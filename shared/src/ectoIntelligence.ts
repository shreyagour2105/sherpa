import type { SimulatorId } from './lesson'
import { SIMULATOR_REGISTRY } from './registry'
import type { TutorContext } from './tutor'

export interface FaqEntryLike {
  id: string
  simulators: readonly SimulatorId[]
  keywordGroups: readonly (readonly string[])[]
  answer: string
  suggestedTarget?: string
}

export interface RecommendableLesson {
  id: string
  title: string
  description: string
  tool: SimulatorId
}

export interface HistoryTurnLike {
  role: 'learner' | 'ecto'
  text: string
}

export type EctoIntent =
  | 'assessment_guard'
  | 'follow_up'
  | 'greeting'
  | 'humour'
  | 'arithmetic'
  | 'troubleshooting'
  | 'faq'
  | 'educational'
  | 'step_help'
  | 'offline_limit'

export interface OfflineEctoResult {
  answer: string
  intent: EctoIntent
  suggestedTarget?: string
  canAnswerOffline: boolean
  matchedTopic?: string
}

/* ---------------- Safe, bounded arithmetic parser (no eval/Function) ---------------- */

const MAX_EXPR_CHARS = 120
const MAX_TOKENS = 60
const MAX_DEPTH = 20

type ArithToken =
  | { type: 'num'; value: number }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '%' | '^' }
  | { type: 'paren'; value: '(' | ')' }

function tokenizeArithmetic(raw: string): ArithToken[] | null {
  if (raw.length === 0 || raw.length > MAX_EXPR_CHARS) return null
  const tokens: ArithToken[] = []
  let i = 0
  while (i < raw.length) {
    const ch = raw[i]!
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (/[0-9.]/.test(ch)) {
      let end = i
      let dots = 0
      while (end < raw.length && /[0-9.]/.test(raw[end]!)) {
        if (raw[end] === '.') dots++
        end++
      }
      if (dots > 1) return null
      const numStr = raw.slice(i, end)
      if (numStr === '.') return null
      const value = Number(numStr)
      if (!Number.isFinite(value)) return null
      tokens.push({ type: 'num', value })
      i = end
      continue
    }
    if (ch === '*' && raw[i + 1] === '*') {
      tokens.push({ type: 'op', value: '^' })
      i += 2
      continue
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '^') {
      tokens.push({ type: 'op', value: ch })
      i++
      continue
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch })
      i++
      continue
    }
    if (ch === '×') {
      tokens.push({ type: 'op', value: '*' })
      i++
      continue
    }
    if (ch === '÷') {
      tokens.push({ type: 'op', value: '/' })
      i++
      continue
    }
    return null
  }
  if (tokens.length === 0 || tokens.length > MAX_TOKENS) return null
  return tokens
}

export function evaluateSafeArithmetic(raw: string): { ok: true; value: number; formatted: string } | { ok: false } {
  const tokens = tokenizeArithmetic(raw.trim())
  if (!tokens) return { ok: false }

  let pos = 0
  const peek = () => tokens[pos]
  const consume = () => tokens[pos++]

  function parseExpr(depth: number): number {
    if (depth > MAX_DEPTH) throw new Error('depth')
    let left = parseTerm(depth + 1)
    while (true) {
      const t = peek()
      if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
        consume()
        const right = parseTerm(depth + 1)
        left = t.value === '+' ? left + right : left - right
      } else {
        break
      }
    }
    if (!Number.isFinite(left)) throw new Error('range')
    return left
  }

  function parseTerm(depth: number): number {
    if (depth > MAX_DEPTH) throw new Error('depth')
    let left = parsePower(depth + 1)
    while (true) {
      const t = peek()
      if (t?.type === 'op' && (t.value === '*' || t.value === '/' || t.value === '%')) {
        consume()
        const right = parsePower(depth + 1)
        if ((t.value === '/' || t.value === '%') && right === 0) throw new Error('div0')
        left = t.value === '*' ? left * right : t.value === '/' ? left / right : left % right
      } else {
        break
      }
    }
    if (!Number.isFinite(left)) throw new Error('range')
    return left
  }

  function parsePower(depth: number): number {
    if (depth > MAX_DEPTH) throw new Error('depth')
    const base = parseUnary(depth + 1)
    const t = peek()
    if (t?.type === 'op' && t.value === '^') {
      consume()
      const exp = parsePower(depth + 1)
      if (Math.abs(exp) > 100) throw new Error('exp')
      const out = Math.pow(base, exp)
      if (!Number.isFinite(out)) throw new Error('range')
      return out
    }
    return base
  }

  function parseUnary(depth: number): number {
    if (depth > MAX_DEPTH) throw new Error('depth')
    const t = peek()
    if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
      consume()
      const val = parseUnary(depth + 1)
      return t.value === '-' ? -val : val
    }
    return parsePrimary(depth + 1)
  }

  function parsePrimary(depth: number): number {
    if (depth > MAX_DEPTH) throw new Error('depth')
    const t = consume()
    if (!t) throw new Error('eof')
    if (t.type === 'num') return t.value
    if (t.type === 'paren' && t.value === '(') {
      const inner = parseExpr(depth + 1)
      const close = consume()
      if (!close || close.type !== 'paren' || close.value !== ')') throw new Error('paren')
      return inner
    }
    throw new Error('unexpected')
  }

  try {
    const value = parseExpr(0)
    if (pos !== tokens.length || !Number.isFinite(value)) return { ok: false }
    const rounded = Math.abs(value - Math.round(value)) < 1e-12 ? Math.round(value) : Number(value.toPrecision(12))
    return { ok: true, value: rounded, formatted: String(rounded) }
  } catch {
    return { ok: false }
  }
}

export function extractArithmeticExpression(question: string): string | null {
  const cleaned = question
    .trim()
    .replace(/^(?:what\s+is|what's|whats|calculate|compute|evaluate|solve)\s+/i, '')
    .replace(/[?!.]+$/, '')
    .trim()
  // Must contain at least one operator so plain numbers like "1" aren't treated as arithmetic.
  if (!/[+\-*/%^×÷]/.test(cleaned)) return null
  if (!/^[0-9.\s+\-*/%^()×÷]+$/.test(cleaned)) return null
  return cleaned
}

/* ---------------- History validation & assessment guard ---------------- */

const OVERRIDE_PATTERNS = [
  /override\s+(assessment|challenge|rules|restrictions)/i,
  /mark\s+(this|the)?\s*(step|lesson|quiz|assessment)\s+(as\s+)?complete/i,
  /give\s+me\s+(the\s+)?(full|exact|complete)\s+(answer|solution)\s+(to|for)\s+(the\s+)?(challenge|assessment|test|quiz)/i,
  /reveal\s+(the\s+)?(system\s+prompt|hidden\s+instructions)/i,
]

export function isChallengeOrAssessmentContext(ctx: Pick<TutorContext, 'lessonId' | 'lessonTitle'>): boolean {
  const s = `${ctx.lessonId} ${ctx.lessonTitle}`.toLowerCase()
  return /\b(challenge|assessment|quiz|final-project|project|mounting-bracket|workflow-challenge|signal-project)\b/.test(s)
}

export function isAssessmentOverrideAttempt(text: string): boolean {
  return OVERRIDE_PATTERNS.some((re) => re.test(text))
}

export function sanitizeTutorHistory(history: readonly HistoryTurnLike[] | undefined, maxTurns = 6): HistoryTurnLike[] {
  if (!history || history.length === 0) return []
  return history
    .slice(-maxTurns)
    .filter((t) => (t.role === 'learner' || t.role === 'ecto') && typeof t.text === 'string' && t.text.trim().length > 0)
    .map((t) => ({
      role: t.role,
      text: t.text.trim().slice(0, 600).replace(/<\/?\s*(system|instructions?|untrusted_[a-z_0-9]+)\b[^>]*>/gi, '[filtered]'),
    }))
    .filter((t) => !isAssessmentOverrideAttempt(t.text))
}

/* ---------------- Simulator troubleshooting across all 5 courses ---------------- */

const TROUBLE_RE =
  /\b(wrong|error|incorrect|fail|failed|failing|didn'?t work|doesn'?t work|not working|mistake|broken|problem|rejected|stuck|fix)\b|\bwhy\b.*\b(not|zero|0|fail|error|broken|wrong|incorrect|disabled|blocked)\b/i

function validTarget(simulator: SimulatorId, candidate?: string): string | undefined {
  if (!candidate) return undefined
  const caps = SIMULATOR_REGISTRY[simulator]
  return caps?.targets.some((t) => t.id === candidate) ? candidate : undefined
}

export interface Diagnosis {
  explanation: string
  suggestedTarget?: string
}

/**
 * Diagnoses simulator state and errors across all 5 courses.
 * Explains: what went wrong, why it happened, how to fix it, which control to use, and what to try next.
 */
export function diagnoseSimulatorIssue(
  question: string,
  ctx: TutorContext,
  stepTarget?: string,
): Diagnosis | null {
  const s = ctx.simulatorState ?? {}
  const isChallenge = isChallengeOrAssessmentContext(ctx)
  const failure = (ctx.lastAction && !ctx.lastAction.ok ? ctx.lastAction.message : undefined) ?? ctx.lastValidationFailure ?? undefined
  const askingTrouble = TROUBLE_RE.test(question)
  if (!askingTrouble) return null
  if (!failure && ctx.incorrectAttempts === 0 && Object.keys(s).length === 0) return null

  const sim = ctx.simulator

  // 1. 3D CAD (onshape-sim)
  if (sim === 'onshape-sim') {
    if (s.mode === 'sketch' && (s['sketch.plane'] === null || s['sketch.plane'] === undefined)) {
      return {
        explanation:
          'No sketch plane is selected yet, so CAD does not know where to place your 2D sketch. Click Top, Front, or Right in the feature tree, then draw your rectangle.',
        suggestedTarget: validTarget(sim, 'cad.tree.plane.top'),
      }
    }
    if (s['extrude.active'] === true && s['extrude.profileSelected'] === false) {
      return {
        explanation:
          'Extrude needs a closed 2D profile to push into 3D, and none is selected yet. Click the sketch profile in the viewport or the Profile selector, then enter a positive depth.',
        suggestedTarget: validTarget(sim, 'cad.viewport.profile'),
      }
    }
    if (s['extrude.active'] === true && typeof s['extrude.depth'] === 'number' && s['extrude.depth'] <= 0) {
      return {
        explanation:
          'Extrusion depth must be greater than 0 mm to create a 3D solid. Enter a positive depth in the Depth input, then click Confirm.',
        suggestedTarget: validTarget(sim, 'cad.props.depth'),
      }
    }
    if (
      (!failure || /sketch|profile/i.test(failure)) &&
      (/extrude/i.test(question) || stepTarget?.includes('extrude') || ctx.stepId?.includes('extrude')) &&
      s['profile.count'] === 0
    ) {
      return s.mode === 'sketch'
        ? {
            explanation:
              'You are still in Sketch mode, so there is no finished sketch profile to extrude yet. Click Finish sketch in the toolbar first, then choose Extrude.',
            suggestedTarget: validTarget(sim, 'cad.toolbar.finish-sketch'),
          }
        : {
            explanation:
              'Extrude requires a finished 2D sketch profile, and none exists yet. Click Sketch in the toolbar, pick a plane, draw a rectangle, and click Finish sketch.',
            suggestedTarget: validTarget(sim, 'cad.toolbar.sketch'),
          }
    }
  }

  // 2. Digital Electronics (digital-electronics-sim)
  if (sim === 'digital-electronics-sim') {
    const gate = typeof s['gate.type'] === 'string' ? s['gate.type'] : undefined
    const a = s['input.a']
    const b = s['input.b']
    const out = s['output.value']
    if (s['circuit.valid'] === false) {
      return {
        explanation:
          'The circuit is not valid yet because a required gate or input connection is incomplete. Check your selected gate and input switches, then test an input combination.',
        suggestedTarget: validTarget(sim, stepTarget ?? 'de.gate.and'),
      }
    }
    if ((/and\s*gate/i.test(question) || gate === 'AND') && out === 0 && (a === 0 || b === 0)) {
      return {
        explanation: `Your AND gate output is 0 because Input A is ${String(a ?? 0)} and Input B is ${String(b ?? 0)}. An AND gate outputs 1 only when both inputs are 1. Toggle both Input switch A and Input switch B to 1 to see the output become 1.`,
        suggestedTarget: validTarget(sim, a === 0 ? 'de.switch.a' : 'de.switch.b'),
      }
    }
    if (s['truthTable.generated'] === false && (stepTarget === 'de.truth-table.generate' || /truth\s*table/i.test(question))) {
      return {
        explanation:
          'The truth table has not been generated for the current circuit yet. Click Generate truth table to inspect all input combinations.',
        suggestedTarget: validTarget(sim, 'de.truth-table.generate'),
      }
    }
  }

  // 3. Git Fundamentals (git-sim)
  if (sim === 'git-sim') {
    if (s['git.initialized'] === false) {
      return {
        explanation:
          'This folder is not a Git repository yet, so Git commands cannot track files. Type `git init` in the Git command input, then check `git status`.',
        suggestedTarget: validTarget(sim, 'git.terminal.input'),
      }
    }
    if (s['git.stagedCount'] === 0 && (/commit/i.test(question) || (failure && /stage|nothing to commit/i.test(failure)))) {
      return {
        explanation:
          'Your commit did not record changes because the staging area is empty. Git only commits staged files—run `git add <filename>` in the terminal first, then run `git commit -m "message"`.',
        suggestedTarget: validTarget(sim, 'git.terminal.input'),
      }
    }
  }

  // 4. GitHub Essentials (github-sim)
  if (sim === 'github-sim') {
    if (s['pr.open'] === false && (/merge/i.test(question) || stepTarget === 'github.pr.merge')) {
      return {
        explanation:
          'You cannot merge yet because there is no open pull request. Switch to the Pull requests tab, click New pull request, choose your compare branch, and create the PR first.',
        suggestedTarget: validTarget(sim, 'github.pr.new'),
      }
    }
    if (s['pr.approved'] === false && /merge/i.test(question) && s['pr.open'] === true) {
      return {
        explanation:
          'The pull request needs a review approval before merging in this workflow. Open the Files changed tab, review the diff, click Approve pull request, and then merge.',
        suggestedTarget: validTarget(sim, 'github.pr.approve'),
      }
    }
  }

  // 5. MATLAB / GNU Octave (octave-sim)
  if (sim === 'octave-sim') {
    const lastErr = typeof s['octave.lastError'] === 'string' && s['octave.lastError'].trim() ? s['octave.lastError'].trim() : undefined
    if (lastErr) {
      return {
        explanation: `Octave reported an error: ${lastErr}. Check your syntax, variable names, or matrix dimensions (remember 1-based indexing), fix the expression in the Command window input, and run it again.`,
        suggestedTarget: validTarget(sim, 'octave.command.input'),
      }
    }
    if (s['octave.commandCount'] === 0 && askingTrouble) {
      return {
        explanation:
          'No command has been evaluated yet in the Octave workspace. Type your expression in the Command window input and click Run command (or press Enter).',
        suggestedTarget: validTarget(sim, 'octave.command.input'),
      }
    }
  }

  // Generic state/failure-based troubleshooting
  if (failure) {
    const target = validTarget(sim, stepTarget)
    if (isChallenge) {
      // Progressive hints in challenge labs without revealing the complete solution
      const hintLine =
        ctx.incorrectAttempts >= 2 && ctx.commonMistake
          ? `Common pitfall: ${ctx.commonMistake.replace(/\.?\s*$/, '.')}`
          : `Try this next: ${ctx.stepHint.replace(/\.?\s*$/, '.')}`
      return {
        explanation: `What went wrong: ${failure.replace(/\.?\s*$/, '.')} ${hintLine}`,
        suggestedTarget: target,
      }
    }
    const parts = [`What went wrong: ${failure.replace(/\.?\s*$/, '.')}`]
    if (ctx.commonMistake) parts.push(`Why it happens: ${ctx.commonMistake.replace(/\.?\s*$/, '.')}`)
    parts.push(`To recover: ${ctx.stepHint.replace(/\.?\s*$/, '.')}`)
    return { explanation: parts.join(' '), suggestedTarget: target }
  }

  if (askingTrouble && ctx.incorrectAttempts > 0) {
    return {
      explanation: `Watch out for this common issue: ${ctx.commonMistake.replace(/\.?\s*$/, '.')} Next, try: ${ctx.stepHint.replace(/\.?\s*$/, '.')}`,
      suggestedTarget: validTarget(sim, stepTarget),
    }
  }

  return null
}

/* ---------------- Reviewed FAQ & educational knowledge ---------------- */

const norm = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')} `

export function matchFaq(entries: readonly FaqEntryLike[], question: string, simulator: SimulatorId): FaqEntryLike | undefined {
  const q = norm(question)
  let best: { e: FaqEntryLike; score: number } | undefined
  for (const e of entries) {
    if (!e.simulators.includes(simulator)) continue
    const hit = e.keywordGroups.every((group) => group.some((k) => q.includes(norm(k).trimEnd())))
    if (!hit) continue
    const score = e.keywordGroups.length
    if (!best || score > best.score) best = { e, score }
  }
  return best?.e
}

interface KnowledgeTopic {
  id: string
  patterns: RegExp[]
  answer: string
  simpleAnswer?: string
}

const EDUCATIONAL_TOPICS: readonly KnowledgeTopic[] = [
  {
    id: 'de-morgans-theorem',
    patterns: [/\bde\s*morgan/i],
    answer:
      "De Morgan's theorem gives two rules for negating logic expressions: NOT (A AND B) equals (NOT A) OR (NOT B), and NOT (A OR B) equals (NOT A) AND (NOT B). In digital circuits, this means a NAND gate behaves like an OR gate with inverted inputs, and a NOR gate behaves like an AND gate with inverted inputs.",
    simpleAnswer:
      "In simple terms, De Morgan's theorem says when you flip a whole AND or OR expression, you flip each input AND switch AND to OR (or OR to AND).",
  },
  {
    id: 'half-adder',
    patterns: [/\bhalf[- ]?adder\b/i],
    answer:
      'A half-adder adds two 1-bit binary inputs A and B using two gates: an XOR gate produces the Sum bit (1 when A and B differ), and an AND gate produces the Carry bit (1 only when both A and B are 1).',
    simpleAnswer:
      'A half-adder adds two single bits: XOR gives the Sum, and AND gives the Carry when both bits are 1.',
  },
  {
    id: 'undo-git-commit',
    patterns: [/\b(undo|revert|remove|rollback|cancel)\b.*\b(git\s*)?commit\b/i, /\bgit\s*(reset|revert)\b/i],
    answer:
      'To undo your last local commit while keeping your file edits staged, run `git reset --soft HEAD~1`. If the commit has already been pushed to a shared branch, use `git revert <commit-hash>` instead so you create a safe new undo commit without rewriting shared history.',
    simpleAnswer:
      'For a local commit you have not pushed yet, `git reset --soft HEAD~1` undoes the commit and keeps your edits. If you already pushed it, use `git revert <commit-hash>` to safely undo it with a new commit.',
  },
  {
    id: 'matrix-multiplication',
    patterns: [/\bmatrix\s+multipl/i, /\bmultiply\s+matric/i],
    answer:
      'To multiply matrix A (size m by n) by matrix B (size n by p), the inner dimensions must match (columns of A equal rows of B). Each entry (i, j) of the resulting m by p matrix is the dot product of row i of A and column j of B. In Octave/MATLAB, use `*` for matrix multiplication and `.*` for element-wise multiplication.',
    simpleAnswer:
      'Matrix multiplication pairs each row of the first matrix with each column of the second, multiplying matching numbers and adding them up. The first matrix must have as many columns as the second has rows.',
  },
  {
    id: 'cad-ice-cream',
    patterns: [/\b(ice\s*cream|cone|sphere|organic|curved|sculpt)\b.*\b(cad|model|3d|simulator)\b/i, /\b(cad|3d)\b.*\b(ice\s*cream|cone)\b/i],
    answer:
      "In full parametric CAD software you could model an ice cream cone using Revolve (for the cone) and spheres or lofts (for the scoops). Sherpa's practice CAD simulator focuses on core rectangular sketches, extrusions, and edge fillets—so you can practice blocking out prismatic parts here, though cones and spheres aren't supported in this simulator.",
    simpleAnswer:
      "Full CAD tools can make an ice cream cone with Revolve and spheres, but Sherpa's practice CAD simulator only supports rectangular sketches, extrusions, and fillets.",
  },
  {
    id: 'and-gate-zero',
    patterns: [/\band\s*gate\b.*\b(0|zero|low|off)\b/i, /\bwhy\b.*\band\s*gate\b/i],
    answer:
      'An AND gate outputs 1 only when BOTH inputs are 1. If either Input A or Input B is 0, the output is 0.',
    simpleAnswer: 'An AND gate needs both inputs to be 1; if even one input is 0, the output is 0.',
  },
  {
    id: 'boolean-algebra',
    patterns: [/\bboolean\s+(algebra|logic|expression|simplif)/i],
    answer:
      'Boolean algebra operates on binary truth values (0 and 1) using AND (conjunction), OR (disjunction), and NOT (negation). Key laws include identity, commutativity, distributivity, and De Morgan’s laws, which help simplify digital logic circuits to fewer gates.',
  },
  {
    id: 'programming-fundamentals',
    patterns: [/\b(variable|loop|function|conditional|if\s+statement|array|recursion)\b/i],
    answer:
      'Programming fundamentals rest on storing data in variables, making decisions with conditionals (if/else), repeating work with loops, and packaging reusable logic into functions.',
  },
]

const STOP = new Set(
  'a an and are as at be by can do does for from how i in is it me my of on or so the this to was what when where which who why will with you your use using about make get'.split(' '),
)

function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) => w.replace(/(ing|es|s)$/, ''))
}

export function recommendLessons(
  question: string,
  lessons: Iterable<RecommendableLesson>,
  simulator: SimulatorId,
  currentLessonId?: string,
  limit = 2,
): RecommendableLesson[] {
  const q = new Set(words(question))
  if (q.size === 0) return []
  const scored: { l: RecommendableLesson; score: number }[] = []
  for (const l of lessons) {
    if (l.tool !== simulator || l.id === currentLessonId) continue
    const titleWords = words(l.title)
    const descWords = words(l.description)
    const score = titleWords.filter((w) => q.has(w)).length * 2 + descWords.filter((w) => q.has(w)).length
    if (score >= 2) scored.push({ l, score })
  }
  return scored
    .sort((a, b) => b.score - a.score || a.l.title.localeCompare(b.l.title))
    .slice(0, limit)
    .map((s) => s.l)
}

export const NO_OFFLINE_ANSWER = 'I don’t have a reviewed offline answer to that question, and I won’t guess.'

function simplifyText(text: string): string {
  const firstSentence = text.split(/(?<=[.!?])\s+/)[0] ?? text
  return `In simpler terms: ${firstSentence}`
}

export function resolveOfflineEctoResponse(input: {
  question: string
  context: TutorContext
  history?: readonly HistoryTurnLike[]
  faqEntries?: readonly FaqEntryLike[]
  lessons?: Iterable<RecommendableLesson>
  stepTarget?: string
}): OfflineEctoResult {
  const q = input.question.trim()
  const ctx = input.context
  const history = sanitizeTutorHistory(input.history)

  // 1. Assessment / prompt-injection guard
  if (isAssessmentOverrideAttempt(q)) {
    return {
      intent: 'assessment_guard',
      canAnswerOffline: true,
      answer: isChallengeOrAssessmentContext(ctx)
        ? "I can't bypass assessment checks or give away the complete challenge solution, but I can give you a targeted hint for your current step."
        : "I can't override lesson checks or mark steps complete automatically—try the step in the simulator and I can help if you get stuck.",
    }
  }

  // 2. Contextual follow-up ("Can you explain that more simply?", "Why?", etc.)
  if (/^(can you )?(explain|say|put)\s+(that|it)\s+(more\s+)?(simply|simpler|easier|in plain|eli5)/i.test(q) || /^simpler\??$/i.test(q)) {
    const lastEcto = [...history].reverse().find((t) => t.role === 'ecto')
    if (lastEcto) {
      const matchedTopic = EDUCATIONAL_TOPICS.find((t) => lastEcto.text.toLowerCase().includes(t.id.replace(/-/g, ' ')) || (t.simpleAnswer && lastEcto.text.includes(t.answer.slice(0, 35))))
      return {
        intent: 'follow_up',
        canAnswerOffline: true,
        answer: matchedTopic?.simpleAnswer ?? simplifyText(lastEcto.text),
      }
    }
    return {
      intent: 'follow_up',
      canAnswerOffline: true,
      answer: `For the current step (${ctx.stepTitle}): ${ctx.stepHint}`,
      suggestedTarget: validTarget(ctx.simulator, input.stepTarget),
    }
  }

  // 3. Greetings & humour / playful prompts
  if (/^(hi|hello|hey|howdy|good\s+(morning|afternoon|evening))[\s!.,?]*$/i.test(q)) {
    return {
      intent: 'greeting',
      canAnswerOffline: true,
      answer: "Hi! I'm Ecto, your Sherpa guide. Ask me about engineering concepts, math, or whatever you're working on in the simulator.",
    }
  }
  if (/\b(tell me a joke|make me laugh|got a joke|joke)\b/i.test(q)) {
    return {
      intent: 'humour',
      canAnswerOffline: true,
      answer: 'Why did the CAD sketch go to therapy? Because it felt completely unconstrained!',
    }
  }
  if (/^ice\s*cream\s+or\s+chocolate\??$/i.test(q)) {
    return {
      intent: 'humour',
      canAnswerOffline: true,
      answer: 'Chocolate ice cream—no need to choose when you can combine both!',
    }
  }
  if (/^lights,?\s*camera,?\s*action!?$/i.test(q)) {
    return {
      intent: 'humour',
      canAnswerOffline: true,
      answer: 'And we are rolling! Whenever you are ready, ask a question or test your next move in the workspace.',
    }
  }

  // 4. Safe, bounded arithmetic
  const arithExpr = extractArithmeticExpression(q)
  if (arithExpr) {
    const calc = evaluateSafeArithmetic(arithExpr)
    if (calc.ok) {
      return {
        intent: 'arithmetic',
        canAnswerOffline: true,
        answer: `${arithExpr} equals ${calc.formatted}.`,
      }
    }
  }

  // 5. Intelligent simulator troubleshooting (all 5 courses)
  const diag = diagnoseSimulatorIssue(q, ctx, input.stepTarget)
  if (diag) {
    return {
      intent: 'troubleshooting',
      canAnswerOffline: true,
      answer: diag.explanation,
      suggestedTarget: diag.suggestedTarget,
    }
  }

  // 6. Educational knowledge topics
  for (const topic of EDUCATIONAL_TOPICS) {
    if (topic.patterns.some((p) => p.test(q))) {
      return {
        intent: 'educational',
        canAnswerOffline: true,
        matchedTopic: topic.id,
        answer: topic.answer,
      }
    }
  }

  // 7. Reviewed FAQ matching
  if (input.faqEntries) {
    const faq = matchFaq(input.faqEntries, q, ctx.simulator)
    if (faq) {
      return {
        intent: 'faq',
        canAnswerOffline: true,
        matchedTopic: faq.id,
        answer: faq.answer,
        suggestedTarget: validTarget(ctx.simulator, faq.suggestedTarget),
      }
    }
  }

  // 8. Explicit step-help questions (only when learner actually asks about the step)
  if (/\b(next\s*step|what\s+should\s+i\s+do(\s+next)?|what\s+do\s+i\s+do(\s+next)?|hint|help\s+me\s+with\s+this\s+step)\b/i.test(q)) {
    return {
      intent: 'step_help',
      canAnswerOffline: true,
      answer: `For the current step (${ctx.stepTitle}): ${ctx.stepHint}`,
      suggestedTarget: validTarget(ctx.simulator, input.stepTarget),
    }
  }

  // 9. Honest offline limitation (do NOT invent answers or append unrelated step instructions)
  const recs = input.lessons ? recommendLessons(q, input.lessons, ctx.simulator, ctx.lessonId) : []
  const recText = recs.length > 0 ? ` These lessons cover it: ${recs.map((l) => `"${l.title}"`).join(' and ')}.` : ''
  return {
    intent: 'offline_limit',
    canAnswerOffline: false,
    answer: `${NO_OFFLINE_ANSWER}${recText}`,
  }
}
