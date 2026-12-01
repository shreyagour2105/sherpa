import { useEffect, useRef } from 'react'

interface ConfirmDialogProps {
  open: boolean
  title: string
  body: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

/** Native <dialog>: focus trap, Escape and backdrop come from the browser. */
export function ConfirmDialog({ open, title, body, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
      className="m-auto w-[min(420px,calc(100vw-2rem))] rounded-xl border border-[var(--ink)]/15 bg-[var(--surface)] p-5 text-[var(--ink)] shadow-xl backdrop:bg-[var(--ink)]/40"
    >
      <h2 id="confirm-title" className="text-base font-semibold">
        {title}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]/80">{body}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          autoFocus
          onClick={onCancel}
          className="cursor-pointer rounded-md border border-[var(--ink)]/20 px-3.5 py-2 text-sm font-medium hover:bg-[var(--paper)]"
        >
          Keep going
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="cursor-pointer rounded-md bg-[var(--ink)] px-3.5 py-2 text-sm font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]"
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
