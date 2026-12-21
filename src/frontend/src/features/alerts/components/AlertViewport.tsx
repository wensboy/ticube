import {
  CircleCheckIcon,
  CircleXIcon,
  InfoIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react'
import { useEffect } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { alertDurationMs } from '@/features/alerts/libs/alert'
import { useAlertStore, type AlertItem, type AlertKind } from '@/features/alerts/stores/useAlertStore'

const alertIcons: Record<AlertKind, LucideIcon> = {
  info: InfoIcon,
  success: CircleCheckIcon,
  warn: TriangleAlertIcon,
  fail: CircleXIcon,
}

function AlertCard({ item, onDismiss }: { item: AlertItem; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(item.id), alertDurationMs)
    return () => window.clearTimeout(timer)
  }, [item.id, onDismiss])

  const Icon = alertIcons[item.kind]

  return (
    <Alert
      variant={item.kind}
      className="pointer-events-auto shadow-lg animate-in fade-in-0 slide-in-from-top-2 duration-200"
    >
      <Icon />
      <AlertTitle>{item.title}</AlertTitle>
      {item.content ? <AlertDescription>{item.content}</AlertDescription> : null}
    </Alert>
  )
}

// AlertViewport hosts every alert at the top centre of the window, above dialogs and the corner notice toasts.
export function AlertViewport() {
  const alerts = useAlertStore((state) => state.alerts)
  const dismiss = useAlertStore((state) => state.dismiss)

  if (alerts.length === 0) {
    return null
  }

  return (
    <div className="pointer-events-none fixed top-4 left-1/2 z-[200] flex w-full max-w-md -translate-x-1/2 flex-col gap-2 px-4">
      {alerts.map((item) => (
        <AlertCard key={item.id} item={item} onDismiss={dismiss} />
      ))}
    </div>
  )
}
