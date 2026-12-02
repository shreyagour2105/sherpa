import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { findCourse } from '../features/catalogue/courses'
import { recordActivity, useActivity } from '../features/learning/activity'
import { PRACTICE_SETS } from '../features/learning/courseContents'
import { BooleanCalculator } from '../features/practice/BooleanCalculator'
import { CircuitBuilder } from '../features/practice/CircuitBuilder'
import { DESIGN_TARGETS, FULL_ADDER } from '../features/practice/circuits'
import { BinaryAdditionSet, ExpressionTableSet, PredictOutputSet } from '../features/practice/ExerciseSets'
import { PracticeSection } from '../features/practice/PracticeKit'

const COURSE_ID = 'digital-electronics'

function useRecorder() {
  const events = useActivity()
  const has = (refId: string) => events.some((e) => e.refId === refId)
  return {
    has,
    /** Records a completion once per visit to the page (repeats still appear in the history). */
    complete: (refId: string, kind: 'practice' | 'lab' | 'project', title: string) => {
      recordActivity({ refId, kind, title, courseId: COURSE_ID })
    },
  }
}

export function PracticePage() {
  const { courseId } = useParams()
  const course = findCourse(courseId)
  const location = useLocation()
  const rec = useRecorder()
  const recorded = useRef(new Set<string>())
  const once = (refId: string, kind: 'practice' | 'lab' | 'project', title: string) => {
    if (recorded.current.has(refId)) return
    recorded.current.add(refId)
    rec.complete(refId, kind, title)
  }
  const [calc, setCalc] = useState({ predict: false, table: false })
  const [labSolved, setLabSolved] = useState<boolean[]>(DESIGN_TARGETS.map(() => false))
  const [labIdx, setLabIdx] = useState(0)
  const [adderBuilt, setAdderBuilt] = useState(false)

  useEffect(() => {
    const id = location.hash.replace('#', '')
    if (!id) return
    const t = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    return () => window.clearTimeout(t)
  }, [location.hash])

  if (!course || course.id !== COURSE_ID || !PRACTICE_SETS[course.id]) {
    return (
      <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
        <SiteHeader />
        <main className="mx-auto max-w-2xl px-6 py-20">
          <h1 className="font-serif text-4xl tracking-tight">No practice sets here yet</h1>
          <p className="mt-3 text-[var(--ink)]/75">Interactive practice is available for Digital Electronics. Other courses have challenge labs and assessments on their course pages.</p>
          <Link to="/courses/digital-electronics" className="mt-6 inline-block rounded-md bg-[var(--ink)] px-4 py-2.5 font-medium text-[var(--paper)]">
            Go to Digital Electronics
          </Link>
        </main>
        <SiteFooter />
      </div>
    )
  }

  const titles = Object.fromEntries((PRACTICE_SETS[course.id] ?? []).map((s) => [s.id, s.title]))

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 pb-20 pt-4">
        <Link to={`/courses/${course.id}`} className="text-sm text-[var(--accent-strong)] hover:underline">
          ← {course.title}
        </Link>
        <h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">Boolean algebra and circuits</h1>
        <p className="mt-3 max-w-3xl text-lg leading-relaxed text-[var(--ink)]/80">
          Short explanations, then you do the working. Nothing is revealed until you commit an answer, and every answer is checked exactly against the truth table.
        </p>
        <nav aria-label="Practice sets" className="mt-6 flex flex-wrap gap-2 text-sm">
          {[...Object.entries(titles), ['circuit-design', 'Challenge lab'], ['full-adder', 'Final project']].map(([id, t]) => (
            <a key={id} href={`#${id}`} onClick={(e) => (e.preventDefault(), document.getElementById(id!)?.scrollIntoView({ behavior: 'smooth' }))} className="rounded-full border border-[var(--ink)]/20 px-3 py-1 hover:bg-[var(--surface)]">
              {t}
            </a>
          ))}
        </nav>

        <div className="mt-8 space-y-8">
          <PracticeSection
            id="boolean-calculator"
            eyebrow="Theory · Boolean algebra"
            title="Expressions are circuits written as text"
            done={rec.has('practice-boolean-calculator')}
            intro={
              <>
                <p>
                  Every logic circuit can be written as a Boolean expression. <strong>·</strong> means AND, <strong>+</strong> means OR, and a prime <strong>′</strong> means NOT. NOT binds tightest, then AND, then OR, the same way multiplication comes before addition.
                </p>
                <p className="mt-2">Type any expression. Predict one output, then complete its whole truth table. Both count toward finishing this set.</p>
              </>
            }
          >
            <BooleanCalculator
              onSolve={(part) => {
                setCalc((c) => {
                  const next = { ...c, [part]: true }
                  if (next.predict && next.table) once('practice-boolean-calculator', 'practice', titles['boolean-calculator']!)
                  return next
                })
              }}
            />
            <p className="mt-4 text-xs text-[var(--ink)]/70">
              Progress this visit: prediction {calc.predict ? 'done' : 'to do'} · truth table {calc.table ? 'done' : 'to do'}
            </p>
          </PracticeSection>

          <PracticeSection
            id="predict-output"
            eyebrow="Practice"
            title="Predict the output"
            done={rec.has('practice-predict-output')}
            intro={<p>Work out each output before you check. Wrong answers explain the gate’s rule and the working for the inputs shown.</p>}
          >
            <PredictOutputSet onComplete={() => once('practice-predict-output', 'practice', titles['predict-output']!)} />
          </PracticeSection>

          <PracticeSection
            id="expression-tables"
            eyebrow="Practice"
            title="Truth tables from expressions"
            done={rec.has('practice-expression-tables')}
            intro={<p>A table with n inputs has 2ⁿ rows, counted in binary from all zeros to all ones. Fill in each output column yourself. Rows you get wrong show their working.</p>}
          >
            <ExpressionTableSet onComplete={() => once('practice-expression-tables', 'practice', titles['expression-tables']!)} />
          </PracticeSection>

          <PracticeSection
            id="binary-math"
            eyebrow="Theory · arithmetic with gates"
            title="Adding binary numbers with logic"
            done={rec.has('practice-binary-math')}
            intro={
              <p>
                A half adder adds two bits: Sum = A ⊕ B and Carry = A·B. Chain full adders and you can add numbers of any length, one column at a time from the right. Do these by hand the way the circuit would.
              </p>
            }
          >
            <BinaryAdditionSet onComplete={() => once('practice-binary-math', 'practice', titles['binary-math']!)} />
          </PracticeSection>

          <PracticeSection
            id="circuit-design"
            eyebrow="Challenge lab · independent"
            title="Design a circuit from its truth table"
            done={rec.has('lab-circuit-design')}
            intro={<p>Four targets, no demonstrations. Choose the gate for each slot, test it, and use the rows that don’t match to reason about what to change. There are no hints in a challenge lab; the table shows only which rows still differ.</p>}
          >
            <div role="tablist" aria-label="Lab targets" className="mb-5 flex flex-wrap gap-2">
              {DESIGN_TARGETS.map((t, i) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={i === labIdx}
                  onClick={() => setLabIdx(i)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${i === labIdx ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]' : 'border-[var(--ink)]/20 hover:bg-[var(--paper)]'}`}
                >
                  {labSolved[i] ? '✓ ' : `${i + 1}. `}
                  {t.title}
                </button>
              ))}
            </div>
            <CircuitBuilder
              key={DESIGN_TARGETS[labIdx]!.id}
              spec={DESIGN_TARGETS[labIdx]!}
              onSolved={() =>
                setLabSolved((s) => {
                  const next = s.map((x, i) => (i === labIdx ? true : x))
                  if (next.every(Boolean)) once('lab-circuit-design', 'lab', 'Challenge lab: design a circuit from a truth table')
                  return next
                })
              }
            />
            <p className="mt-4 text-xs text-[var(--ink)]/70">
              {labSolved.filter(Boolean).length} of {DESIGN_TARGETS.length} targets solved this visit
            </p>
          </PracticeSection>

          <PracticeSection
            id="full-adder"
            eyebrow="Final project"
            title="Build a full adder, then add with it"
            done={rec.has('project-full-adder')}
            intro={<p>Part 1: wire a full adder from five gates so it matches the 8-row table. Part 2: add 3-bit numbers, which is three of your full adders in a row.</p>}
          >
            <h3 className="font-medium">Part 1 · the full adder</h3>
            <div className="mt-3">
              <CircuitBuilder spec={FULL_ADDER} onSolved={() => setAdderBuilt(true)} />
            </div>
            <h3 className="mt-8 font-medium">Part 2 · 3-bit addition {adderBuilt ? '' : '(finish part 1 first)'}</h3>
            <fieldset disabled={!adderBuilt} className={`mt-3 ${adderBuilt ? '' : 'opacity-50'}`}>
              <legend className="sr-only">3-bit addition problems</legend>
              <BinaryAdditionSet
                problems={[
                  ['011', '011'],
                  ['101', '110'],
                  ['111', '001'],
                ]}
                onComplete={() => adderBuilt && once('project-full-adder', 'project', 'Final project: a full adder and binary addition')}
              />
            </fieldset>
          </PracticeSection>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
