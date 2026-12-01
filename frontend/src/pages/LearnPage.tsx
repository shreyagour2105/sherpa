import { Link, useParams } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { findLesson } from '../features/lessons/lessonRegistry'
import { CadLessonPlayer } from '../features/workspace/CadLessonPlayer'
import { DigitalElectronicsLessonPlayer } from '../features/workspace/DigitalElectronicsLessonPlayer'
import { GithubLessonPlayer } from '../features/workspace/GithubLessonPlayer'
import { PracticeLessonPlayer } from '../features/workspace/PracticeLessonPlayer'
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
  if (found.lesson.tool === 'github-sim') {
    return <GithubLessonPlayer key={found.lesson.id} lesson={found.lesson} />
  }
  if (found.lesson.tool === 'digital-electronics-sim') {
    return (
      <DigitalElectronicsLessonPlayer
        key={found.lesson.id}
        lesson={found.lesson}
        generated={found.kind === 'generated' ? { source: found.source, model: found.model } : undefined}
      />
    )
  }
  const practice = PRACTICE_SIMS[found.lesson.tool as keyof typeof PRACTICE_SIMS]
  if (practice) {
    return <PracticeLessonPlayer key={found.lesson.id} lesson={found.lesson} sim={practice} />
  }
  if (found.lesson.tool !== 'onshape-sim') {
    return <NotPlayable title={found.lesson.title} body="This lesson needs a simulator that isn’t ready yet, so it can’t be played." />
  }
  // key: a fresh engine per lesson
  return (
    <CadLessonPlayer
      key={found.lesson.id}
      lesson={found.lesson}
      generated={found.kind === 'generated' ? { source: found.source, model: found.model } : undefined}
    />
  )
}
