import { Link, useParams } from 'react-router-dom'
import { capstoneForLesson, capstoneShortTitle, labLesson } from '../features/learning/courseContents'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { findLesson } from '../features/lessons/lessonRegistry'
import { LessonPlayer } from '../features/workspace/LessonPlayer'

function NotPlayable({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-20">
        <h1 className="font-serif text-4xl tracking-tight">{title}</h1>
        <p className="mt-4 leading-relaxed text-[var(--ink)]/80">{body}</p>
        <div className="mt-8 flex gap-3">
          <Link to="/courses" className="rounded-md bg-[var(--ink)] px-4 py-2.5 font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]">
            Explore courses
          </Link>
          <Link to="/generate" className="rounded-md border border-[var(--ink)]/20 px-4 py-2.5 font-medium hover:bg-[var(--surface)]">
            Generate a lesson
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}

export function LearnPage() {
  const { lessonId } = useParams()
  const found = findLesson(lessonId)

  if (found.kind === 'missing') {
    return (
      <NotPlayable
        title="This lesson isn’t available"
        body="It may have been a generated lesson from another browser tab, or the link is wrong. Generated lessons are kept only in the tab that created them."
      />
    )
  }
  // key: a fresh engine per lesson
  return (
    <LessonPlayer
      key={found.lesson.id}
      lesson={found.lesson}
      generated={found.kind === 'generated' ? { source: found.source, model: found.model } : undefined}
    />
  )
}

/** Challenge labs and final projects: a reviewed lesson replayed in independent mode. */
export function LabPage() {
  const { lessonId } = useParams()
  const found = findLesson(lessonId)
  const cap = lessonId ? capstoneForLesson(lessonId) : null
  if (found.kind !== 'reviewed' || !cap) {
    return <NotPlayable title="This lab isn’t available" body="Challenge labs open from a course’s contents. The link may be out of date." />
  }
  const lab = labLesson(found.lesson)
  return <LessonPlayer key={lab.id} lesson={{ ...lab, title: capstoneShortTitle(cap.capstone.title) }} mode="lab" baseLessonId={found.lesson.id} labKind={cap.capstone.kind} />
}
