import { create } from 'zustand'

import type { ProgrammeData } from '@/lib/api'
import { api } from '@/lib/api'

/**
 * The live programme, fetched from the server.
 *
 * One copy for the whole public site. Reloaded after a booking, when the tab
 * becomes visible again and on an interval while the seat map is open, so a
 * seat somebody else just bought shows up as taken.
 */

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

interface ProgrammeState {
  status: LoadStatus
  data: ProgrammeData | null
  error: string | null
  load: () => Promise<void>
  refresh: () => Promise<void>
  setOccupied: (sessionId: string, seats: string[]) => void
}

export const useProgrammeStore = create<ProgrammeState>()((set, get) => ({
  status: 'idle',
  data: null,
  error: null,

  load: async () => {
    if (get().status === 'loading') return
    set({ status: get().data === null ? 'loading' : 'ready', error: null })
    try {
      const data = await api.programme()
      set({ data, status: 'ready', error: null })
    } catch (error) {
      set({
        status: get().data === null ? 'error' : 'ready',
        error: error instanceof Error ? error.message : 'Maʼlumotni yuklab boʻlmadi',
      })
    }
  },

  refresh: async () => {
    try {
      const data = await api.programme()
      set({ data, status: 'ready', error: null })
    } catch {
      // Keep showing the last good programme; the next refresh will retry.
    }
  },

  setOccupied: (sessionId, seats) => {
    const data = get().data
    if (data === null) return
    set({ data: { ...data, occupied: { ...data.occupied, [sessionId]: seats } } })
  },
}))

export function useProgramme(): ProgrammeData | null {
  return useProgrammeStore((state) => state.data)
}
