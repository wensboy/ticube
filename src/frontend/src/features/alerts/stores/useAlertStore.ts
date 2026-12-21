import { create } from 'zustand'

/** AlertKind is the severity of one alert; it maps to the colour and icon the viewport draws. */
export type AlertKind = 'info' | 'success' | 'warn' | 'fail'

export type AlertItem = {
  id: number
  kind: AlertKind
  title: string
  content: string
}

type AlertStore = {
  alerts: AlertItem[]
  push: (alert: Omit<AlertItem, 'id'>) => number
  dismiss: (id: number) => void
}

let nextId = 0

// useAlertStore holds the alerts the top-centre viewport renders. It lives at module scope because a form raises an
// alert and then closes its dialog, and the viewport in the root layout is what keeps the message on screen.
export const useAlertStore = create<AlertStore>((set) => ({
  alerts: [],

  push: (alert) => {
    const id = ++nextId
    set((state) => ({ alerts: [...state.alerts, { ...alert, id }] }))
    return id
  },

  dismiss: (id) =>
    set((state) => ({ alerts: state.alerts.filter((alert) => alert.id !== id) })),
}))
