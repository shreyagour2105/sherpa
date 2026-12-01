import { WEB_T, type PracticeAction } from '@sherpa/shared'
import type { CSSProperties, ReactNode } from 'react'
import { ring } from '../practice/styles'
import { parseCss, type CssRule } from './webModel'

const TAGS = new Set(['h1', 'h2', 'h3', 'p', 'a', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'button', 'span', 'div', 'section', 'header', 'footer', 'main', 'nav', 'article', 'small', 'br', 'hr', 'code'])
const PROPS = new Set(['color', 'background', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style', 'max-width', 'width', 'margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right', 'padding', 'display', 'gap', 'border', 'border-radius', 'text-align', 'line-height', 'flex', 'flex-direction', 'justify-content', 'align-items', 'text-decoration', 'letter-spacing'])
const DEFAULTS: Record<string, CSSProperties> = {
  h1: { fontSize: '2em', fontWeight: 700, margin: '0.67em 0' },
  h2: { fontSize: '1.5em', fontWeight: 700, margin: '0.8em 0' },
  h3: { fontSize: '1.17em', fontWeight: 700, margin: '1em 0' },
  p: { margin: '1em 0' },
  ul: { listStyle: 'disc', paddingLeft: 40, margin: '1em 0' },
  ol: { listStyle: 'decimal', paddingLeft: 40, margin: '1em 0' },
  a: { color: '#0b57d0', textDecoration: 'underline' },
  button: { border: '1px solid #767676', background: '#efefef', padding: '1px 6px', borderRadius: 2, cursor: 'pointer' },
  strong: { fontWeight: 700 },
  b: { fontWeight: 700 },
  em: { fontStyle: 'italic' },
  i: { fontStyle: 'italic' },
  code: { fontFamily: 'monospace' },
}

const camel = (k: string) => k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())

function matches(el: Element, sel: string): boolean {
  if (!/^[a-z0-9]*([.#][\w-]+)*$/i.test(sel)) return false // simple selectors only
  const tag = /^[a-z0-9]+/i.exec(sel)?.[0]
  if (tag && tag.toLowerCase() !== el.tagName.toLowerCase()) return false
  for (const m of sel.matchAll(/([.#])([\w-]+)/g)) {
    if (m[1] === '.' && !el.classList.contains(m[2])) return false
    if (m[1] === '#' && el.id !== m[2]) return false
  }
  return true
}

function styleFor(el: Element, rules: CssRule[]): CSSProperties {
  const out: Record<string, string> = {}
  for (const r of rules) {
    if (!r.selectors.some((s) => matches(el, s))) continue
    for (const [k, v] of Object.entries(r.decls)) {
      if (!PROPS.has(k) || /url\(|expression|javascript:/i.test(v)) continue
      out[camel(k)] = v
    }
  }
  return { ...DEFAULTS[el.tagName.toLowerCase()], ...out } as CSSProperties
}

const safeHref = (h: string | null) => (h && /^(https?:\/\/|#|\/|[\w-]+\.html?$)/i.test(h) ? h : undefined)

interface Ctx {
  rules: CssRule[]
  count: number
  onAction: (a: PracticeAction) => void
  highlighted: string | null
}

function render(node: ChildNode, ctx: Ctx, key: string): ReactNode {
  if (node.nodeType === 3) return node.textContent
  if (node.nodeType !== 1) return null
  const el = node as Element
  const tag = el.tagName.toLowerCase()
  if (!TAGS.has(tag)) return Array.from(el.childNodes).map((c, i) => render(c, ctx, `${key}.${i}`))
  const style = styleFor(el, ctx.rules)
  const kids = Array.from(el.childNodes).map((c, i) => render(c, ctx, `${key}.${i}`))
  if (tag === 'br' || tag === 'hr') return tag === 'br' ? <br key={key} /> : <hr key={key} />
  if (tag === 'a') {
    const href = safeHref(el.getAttribute('href'))
    return (
      <a key={key} href={href} style={style} title={href ? `${href} (links don’t open in the practice preview)` : undefined} onClick={(e) => e.preventDefault()}>
        {kids}
      </a>
    )
  }
  if (tag === 'button') {
    const isLike = el.id === 'like'
    return (
      <button
        key={key}
        type="button"
        style={style}
        className={isLike ? ring(ctx.highlighted === WEB_T.like) : undefined}
        data-sherpa-target={isLike ? WEB_T.like : undefined}
        onClick={isLike ? () => ctx.onAction({ type: 'click', target: WEB_T.like }) : undefined}
      >
        {kids}
      </button>
    )
  }
  if (el.id === 'count') {
    return (
      <span key={key} style={style} aria-live="polite">
        {ctx.count}
      </span>
    )
  }
  const Tag = tag as 'div'
  return (
    <Tag key={key} style={style} className={el.getAttribute('class') ?? undefined}>
      {kids}
    </Tag>
  )
}

/** Renders the learner's HTML and CSS safely: allowlisted tags and properties, no scripts, no navigation. */
export function Preview({ html, css, count, onAction, highlighted }: { html: string; css: string; count: number; onAction: (a: PracticeAction) => void; highlighted: string | null }) {
  const doc = typeof DOMParser !== 'undefined' ? new DOMParser().parseFromString(html, 'text/html') : null
  const rules = parseCss(css)
  const bodyRule = doc ? styleFor(doc.body, rules) : {}
  const ctx: Ctx = { rules, count, onAction, highlighted }
  return (
    <div style={{ fontFamily: 'Times New Roman, serif', fontSize: 16, color: '#000', background: '#fff', padding: 8, lineHeight: 1.2, ...bodyRule }}>
      {doc ? Array.from(doc.body.childNodes).map((c, i) => render(c, ctx, String(i))) : null}
    </div>
  )
}
