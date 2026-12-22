import { useEffect, useState } from 'react'

const REDUCE_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

function readPreference(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(REDUCE_MOTION_QUERY).matches
}

/**
 * Live `prefers-reduced-motion`. Starts optimistic (motion allowed) so server
 * and first client render agree, then syncs. Subscribes to `change` because
 * the OS setting can be toggled without a reload.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(readPreference)

  useEffect(() => {
    const mq = window.matchMedia(REDUCE_MOTION_QUERY)
    const sync = () => setReduced(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  return reduced
}