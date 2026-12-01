import { Link, useParams } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { findLesson } from '../features/lessons/lessonRegistry'
import { PracticeLessonPlayer } from '../features/workspace/PracticeLessonPlayer'
import { RichLessonPlayer } from '../features/workspace/RichLessonPlayer'
import { PRACTICE_SIMS } from '../simulators/practice/registry'

function NotPlayable({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F4F2EC] text-[#252923]">
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-20">
        <h1 className="font-serif text-4xl tracking-tight">{title}</h1>
        <p className="mt-4 leading-relaxed text-[#252923]/80">{body}</p>
        <div className="mt-8 flex gap-3">
          <Link to="/courses" className="rounded-md bg-[#252923] px-4 py-2.5 font-medium text-[#F4F2EC] hover:bg-[#3a3f37]">
            Explore courses
          </Link>
          <Link to="/generate" className="rounded-md border border-[#252923]/20 px-4 py-2.5 font-medium hover:bg-white">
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

  const { lesson } = found
  const practice = PRACTICE_SIMS[lesson.tool as keyof typeof PRACTICE_SIMS]
  const generated = found.kind === 'generated' ? { source: found.source, model: found.model } : undefined

  // key: a fresh engine per lesson
  if (practice) {
    return <PracticeLessonPlayer key={lesson.id} lesson={lesson} sim={practice} />
  }

  return <RichLessonPlayer key={lesson.id} lesson={lesson} generated={generated} />
}
