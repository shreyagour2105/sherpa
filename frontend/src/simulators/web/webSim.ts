import type { PracticeSim } from '../practice/types'
import { WebView } from './WebView'
import { initWeb, reduceWeb, webFields, webGuide, type WebState } from './webModel'

export const webSim: PracticeSim<WebState> = {
  id: 'web-sim',
  init: initWeb,
  reduce: reduceWeb,
  fields: webFields,
  View: WebView,
  guide: webGuide,
  summarize: (lesson, s) => (s.count ? `Lesson complete — your Like button counted ${s.count} click${s.count === 1 ? '' : 's'}.` : `Lesson complete — ${lesson.title}.`),
}
