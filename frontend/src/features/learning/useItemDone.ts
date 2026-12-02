import { loadLessonProgress } from '../../engine/progressStorage'
import { useActivity } from './activity'

/** Whether a course item is done: a completed lesson run, or any recorded completion for labs, practice and assessments. */
export function useItemDone(): (id: string) => boolean {
  const events = useActivity()
  const refs = new Set(events.map((e) => (e.kind === 'assessment' ? (e.score && e.score.correct / e.score.total >= 0.8 ? e.refId : '') : e.refId)))
  return (id: string) => refs.has(id) || loadLessonProgress(id)?.status === 'completed'
}
