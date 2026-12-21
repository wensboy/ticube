import { useAlertStore, type AlertKind } from '@/features/alerts/stores/useAlertStore'

/** alertDurationMs is how long every alert stays on screen. It is fixed on purpose rather than a setting. */
export const alertDurationMs = 4000

/** showAlert appends one alert to the top-centre viewport. */
export function showAlert(kind: AlertKind, title: string, content = ''): number {
  return useAlertStore.getState().push({ kind, title, content })
}

// alertService groups the four severities so a call site reads as the intent instead of a kind string.
export const alertService = {
  info: (title: string, content = '') => showAlert('info', title, content),
  success: (title: string, content = '') => showAlert('success', title, content),
  warn: (title: string, content = '') => showAlert('warn', title, content),
  fail: (title: string, content = '') => showAlert('fail', title, content),
}
