/** Small flame mark for the streak. Filled once today's goal is met, outlined while it's still open. */
export function StreakFlame({ active, size = 16 }: { active: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={active ? 'text-[#c46a2b]' : 'text-[var(--ink)]/45'}>
      <path
        d="M12 2.5c.6 3.2-1.6 4.9-3.1 6.7C7.4 11 6.5 12.6 6.5 14.6a5.5 5.5 0 0 0 11 0c0-2.4-1.2-4-2.3-5.2-.2 1.3-.9 2.3-1.9 2.8.4-3.4-.5-7-1.3-9.7Z"
        fill={active ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  )
}
