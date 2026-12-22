import { useSyncExternalStore } from 'react'

/**
 * Two pages: the public site at `/` and the admin panel at `/admin`.
 * History API + a private event, so React owns the subscription and the back
 * button is just another change to the pathname.
 */

export const PUBLIC_PATH = '/'
export const ADMIN_PATH = '/admin'

const NAVIGATE_EVENT = 'tomaris:navigate'

function subscribe(onStoreChange: () => void): () => void {
  window.addEventListener('popstate', onStoreChange)
  window.addEventListener(NAVIGATE_EVENT, onStoreChange)
  return () => {
    window.removeEventListener('popstate', onStoreChange)
    window.removeEventListener(NAVIGATE_EVENT, onStoreChange)
  }
}

function readPath(): string {
  return window.location.pathname
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, readPath, () => PUBLIC_PATH)
}

export function navigate(to: string, { replace = false }: { replace?: boolean } = {}): void {
  if (readPath() === to) return
  if (replace) window.history.replaceState(null, '', to)
  else window.history.pushState(null, '', to)
  window.dispatchEvent(new Event(NAVIGATE_EVENT))
}

/** Removes a query parameter (e.g. `?paid=…`) without adding a history entry. */
export function clearQueryParam(name: string): void {
  const url = new URL(window.location.href)
  if (!url.searchParams.has(name)) return
  url.searchParams.delete(name)
  window.history.replaceState(null, '', url)
}
