import { useEffect, useRef, type ReactNode } from 'react'

import { IconButton } from './button'

/**
 * Bottom sheet on phones, centred dialog from `sm` up.
 *
 * Native `<dialog>` gives the top layer, focus trap, inert background and
 * Escape-to-close. The dialog element is anchored to the bottom edge on
 * phones (`top-auto` matters: the browser's own dialog style sets `top: 0`,
 * which used to pin the sheet to the top of the screen).
 */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
  size = 'md',
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  size?: 'md' | 'lg'
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog === null) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
      className={`sheet-root fixed inset-x-0 top-auto bottom-0 m-0 max-h-[90dvh] w-full max-w-none rounded-t-[2rem] border-0 bg-transparent p-0 text-ink backdrop:bg-transparent sm:inset-0 sm:m-auto sm:h-fit sm:rounded-[var(--radius-glass)] ${
        size === 'lg' ? 'sm:max-w-xl' : 'sm:max-w-md'
      }`}
    >
      <div className="sheet-surface glass glass-edge glass-grain overflow-hidden rounded-t-[2rem] sm:rounded-[var(--radius-glass)]">
        <div aria-hidden="true" className="flex justify-center pt-3 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </div>

        <header className="flex items-center justify-between gap-4 px-5 pt-3 pb-2 sm:pt-4">
          <h2 className="font-display text-sm font-semibold tracking-tight">{title}</h2>
          <IconButton onClick={onClose} aria-label="Yopish">
            <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
            </svg>
          </IconButton>
        </header>

        <div className="scroll-slim max-h-[calc(88dvh-4rem)] overflow-y-auto overscroll-contain px-5 pt-1 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-5">
          {children}
        </div>
      </div>
    </dialog>
  )
}
