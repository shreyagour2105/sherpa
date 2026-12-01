import { WEB_T, type FieldMap, type GhostAction, type LessonStep, type PracticeAction } from '@sherpa/shared'
import { done, pointAtTab, type PracticeBase } from '../practice/types'

export type WebTab = 'html' | 'css' | 'js'
export const FILE: Record<WebTab, string> = { html: 'index.html', css: 'style.css', js: 'script.js' }
export const TAB_TARGET: Record<WebTab, string> = { html: WEB_T.tabHtml, css: WEB_T.tabCss, js: WEB_T.tabJs }

export interface WebState extends PracticeBase {
  tab: WebTab
  html: string
  css: string
  js: string
  likeClicks: number
  count: number
}

const BLANK = `<!DOCTYPE html>
<html lang="en">
  <head>
    <title>My first page</title>
  </head>
  <body>

  </body>
</html>
`
const STYLED = `<!DOCTYPE html>
<html lang="en">
  <head>
    <title>Trail notes</title>
    <link rel="stylesheet" href="style.css">
  </head>
  <body>
    <h1>Trail notes</h1>
    <p>Three walks worth getting up early for.</p>
    <div class="cards">
      <div class="card">Ridge loop</div>
      <div class="card">River path</div>
      <div class="card">Summit trail</div>
    </div>
  </body>
</html>
`
const LIKE_HTML = `<!DOCTYPE html>
<html lang="en">
  <head>
    <title>Like counter</title>
    <link rel="stylesheet" href="style.css">
  </head>
  <body>
    <h1>Sunrise over the ridge</h1>
    <p>Did you enjoy this photo?</p>
    <button id="like">Like</button>
    <span id="count">0</span> likes
    <script src="script.js"></script>
  </body>
</html>
`
const LIKE_CSS = `body { font-family: sans-serif; max-width: 40rem; margin: 0 auto; }
button { padding: 6px 14px; border-radius: 6px; }
`

export function initWeb(lessonId: string): WebState {
  const base: WebState = { revision: 0, lastAction: null, tab: 'html', html: BLANK, css: '/* style.css — rules for how the page looks */\n', js: '// script.js — code that makes the page respond\n', likeClicks: 0, count: 0 }
  if (lessonId === 'web-style') return { ...base, html: STYLED }
  if (lessonId === 'web-interactive') return { ...base, html: LIKE_HTML, css: LIKE_CSS }
  return base
}

// ─── analysis (regex-based so it runs anywhere; never executes code) ───
const textOf = (s: string) => s.replace(/<[^>]*>/g, '').trim()

export function analyseHtml(html: string) {
  const body = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ?? html
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(body)
  const p = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(body)
  const a = /<a\s[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i.exec(body)
  const list = /<(ul|ol)[^>]*>([\s\S]*?)<\/\1>/i.exec(body)
  const items = list ? (list[2].match(/<li[^>]*>[\s\S]*?<\/li>/gi) ?? []).filter((li) => textOf(li)).length : 0
  return {
    hasH1: !!h1 && textOf(h1[1]).length > 0,
    h1Text: h1 ? textOf(h1[1]).slice(0, 80) || null : null,
    hasParagraph: !!p && textOf(p[1]).length > 0,
    hasLink: !!a && textOf(a[2]).length > 0,
    linkHref: a ? a[1].slice(0, 200) : null,
    hasList: items >= 2,
  }
}

export interface CssRule {
  selectors: string[]
  decls: Record<string, string>
}
export function parseCss(css: string): CssRule[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const rules: CssRule[] = []
  for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const decls: Record<string, string> = {}
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':')
      if (i < 0) continue
      const k = d.slice(0, i).trim().toLowerCase()
      const v = d.slice(i + 1).trim()
      if (k && v) decls[k] = v
    }
    rules.push({ selectors: m[1].split(',').map((s) => s.trim()).filter(Boolean), decls })
  }
  return rules
}
const declFor = (rules: CssRule[], sel: string, prop: string) => {
  let v: string | null = null
  for (const r of rules) if (r.selectors.includes(sel) && r.decls[prop]) v = r.decls[prop]
  return v
}

export function analyseCss(css: string) {
  const r = parseCss(css)
  return {
    h1Color: declFor(r, 'h1', 'color'),
    bodyFont: declFor(r, 'body', 'font-family'),
    bodyMaxWidth: declFor(r, 'body', 'max-width') !== null,
    cardFlex: declFor(r, '.cards', 'display') === 'flex',
    cardGap: declFor(r, '.cards', 'gap') !== null,
  }
}

export function analyseJs(js: string) {
  const code = js.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
  const selectsButton = /querySelector\(\s*['"`]#like['"`]\s*\)|getElementById\(\s*['"`]like['"`]\s*\)/.test(code)
  const listensClick = /\.addEventListener\(\s*['"`]click['"`]\s*,/.test(code) || /\.onclick\s*=/.test(code)
  const selectsCount = /querySelector\(\s*['"`]#count['"`]\s*\)|getElementById\(\s*['"`]count['"`]\s*\)/.test(code)
  const writesText = /\.(textContent|innerText|innerHTML)\s*(=|\+=)/.test(code)
  const increments = /\+\s*1\b|\+\+|\+=\s*1\b/.test(code)
  return { selectsButton, listensClick, updatesCount: selectsCount && writesText && increments }
}

export function reduceWeb(s: WebState, a: PracticeAction): WebState {
  switch (a.target) {
    case WEB_T.tabHtml:
      return done(s, a, { tab: 'html' })
    case WEB_T.tabCss:
      return done(s, a, { tab: 'css' })
    case WEB_T.tabJs:
      return done(s, a, { tab: 'js' })
    case WEB_T.editor: {
      if (a.type !== 'set_text') return done(s, a, {})
      const value = (a.value ?? '').slice(0, 8000)
      return done(s, a, { [s.tab]: value } as Partial<WebState>)
    }
    case WEB_T.like: {
      const j = analyseJs(s.js)
      const works = j.selectsButton && j.listensClick && j.updatesCount
      return done(s, a, { likeClicks: s.likeClicks + 1, count: works ? s.count + 1 : s.count })
    }
    case WEB_T.preview:
    case WEB_T.snippet:
      return done(s, a, {})
    default:
      return done(s, a, {}, false, 'That control isn’t part of this simulator.')
  }
}

export function webFields(s: WebState): FieldMap {
  const h = analyseHtml(s.html)
  const c = analyseCss(s.css)
  const j = analyseJs(s.js)
  return {
    tab: s.tab,
    'html.hasH1': h.hasH1,
    'html.h1Text': h.h1Text,
    'html.hasParagraph': h.hasParagraph,
    'html.hasLink': h.hasLink,
    'html.linkHref': h.linkHref,
    'html.hasList': h.hasList,
    'css.h1Color': c.h1Color ? c.h1Color.slice(0, 80) : null,
    'css.bodyFont': c.bodyFont ? c.bodyFont.slice(0, 80) : null,
    'css.bodyMaxWidth': c.bodyMaxWidth,
    'css.cardFlex': c.cardFlex,
    'css.cardGap': c.cardGap,
    'js.selectsButton': j.selectsButton,
    'js.listensClick': j.listensClick,
    'js.updatesCount': j.updatesCount,
    'preview.likeClicks': s.likeClicks,
    'preview.count': s.count,
  }
}

/** Steps carry the file they edit in `path`; point at that file's tab first. */
export function webGuide(step: LessonStep, s: WebState): { target: string; action: GhostAction } | null {
  if (step.target !== WEB_T.editor || !step.path) return null
  const want = (Object.keys(FILE) as WebTab[]).find((t) => FILE[t] === step.path)
  return want && want !== s.tab ? pointAtTab(TAB_TARGET[want]) : null
}
