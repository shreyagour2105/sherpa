import type { BadgeCategory } from './badges'

/** Hand-drawn style badge emblem: a shape per category, filled when earned. */
export function BadgeMark({ category, earned, size = 44 }: { category: BadgeCategory; earned: boolean; size?: number }) {
  const stroke = earned ? 'var(--accent-strong)' : 'color-mix(in oklab, var(--ink) 35%, transparent)'
  const fill = earned ? 'var(--sage)' : 'none'
  const shape: Record<BadgeCategory, React.ReactNode> = {
    Course: <path d="M22 4 38 12v14c0 8-7 13-16 15C13 39 6 34 6 26V12Z" />,
    'Challenge lab': <path d="M16 5h12M18 5v11L8 35a3 3 0 0 0 2.6 4.5h22.8A3 3 0 0 0 36 35L26 16V5" />,
    'Final project': <path d="m22 4 5.2 10.6 11.7 1.7-8.5 8.3 2 11.6L22 30.7l-10.4 5.5 2-11.6-8.5-8.3 11.7-1.7Z" />,
    Assessment: <path d="M10 6h24v32H10ZM15 15h14M15 22h14M15 29h8" />,
    Habit: <path d="M22 4c1 5-2.7 8-5.2 11C14.3 18 13 20.7 13 24a9 9 0 0 0 18 0c0-4-2-6.6-3.8-8.6-.3 2.1-1.5 3.8-3.2 4.6.7-5.6-.8-11.5-2-16Z" />,
    Skill: <path d="M8 22h8l3-8 6 16 3-8h8" />,
  }
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" aria-hidden="true" className="shrink-0">
      <g fill={fill} stroke={stroke} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        {shape[category]}
      </g>
    </svg>
  )
}
