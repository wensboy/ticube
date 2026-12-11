import { useCallback } from 'react'
import { useDismissSession } from '@/features/auth/hooks/useDismissSession'
import { readAuth } from '@/features/auth/libs/session'
import { sessionService } from '@/services/session'

// useLogout ends the session: the service call releases any server side state, the stored pair is dropped and the
// router lands on the login page. The guard on the app layout would redirect anyway, but navigating keeps the
// transition immediate.
export function useLogout(): () => Promise<void> {
  const dismiss = useDismissSession()

  return useCallback(async () => {
    const auth = readAuth()
    if (auth) {
      await sessionService.logout(auth)
    }
    await dismiss()
  }, [dismiss])
}
