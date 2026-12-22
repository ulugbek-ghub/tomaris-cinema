import { create } from 'zustand'

import { assignAgeCategory, toggleSeat, type SeatToggleOutcome } from '@/domain/booking'
import type { CartTicket } from '@/domain/pricing'
import type { AgeCategory, IsoDate, Seat, SeatId } from '@/domain/types'

interface BookingState {
  selectedDate: IsoDate | null
  /** Set while the seat map is open. Cleared on returning to the schedule. */
  sessionId: string | null
  tickets: CartTicket[]
  checkoutOpen: boolean
  /** Reference shown in the ticket sheet after a successful payment. */
  ticketReference: string | null

  selectDate: (date: IsoDate) => void
  openSession: (sessionId: string) => void
  closeSession: () => void
  toggleSeat: (seat: Seat, isAvailable: boolean) => SeatToggleOutcome
  removeSeat: (seatId: SeatId) => void
  setAgeCategory: (seatId: SeatId, category: AgeCategory) => void
  clearSelection: () => void
  openCheckout: () => void
  closeCheckout: () => void
  finishBooking: () => void
  showTicket: (reference: string | null) => void
}

export const useBookingStore = create<BookingState>()((set, get) => ({
  selectedDate: null,
  sessionId: null,
  tickets: [],
  checkoutOpen: false,
  ticketReference: null,

  selectDate: (date) => set({ selectedDate: date }),

  openSession: (sessionId) => set({ sessionId, tickets: [], checkoutOpen: false }),

  closeSession: () => set({ sessionId: null, tickets: [], checkoutOpen: false }),

  toggleSeat: (seat, isAvailable) => {
    const result = toggleSeat(get().tickets, seat, isAvailable)
    set({ tickets: result.tickets })
    return result.outcome
  },

  removeSeat: (seatId) =>
    set((state) => ({ tickets: state.tickets.filter((ticket) => ticket.seatId !== seatId) })),

  setAgeCategory: (seatId, category) =>
    set((state) => ({ tickets: assignAgeCategory(state.tickets, seatId, category) })),

  clearSelection: () => set({ tickets: [] }),

  openCheckout: () => set({ checkoutOpen: true }),

  closeCheckout: () => set({ checkoutOpen: false }),

  finishBooking: () => set({ sessionId: null, tickets: [], checkoutOpen: false }),

  showTicket: (reference) => set({ ticketReference: reference }),
}))
