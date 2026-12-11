import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { clearAuth } from '@/features/auth/libs/session'

// useDismissSession drops the stored pair and lands on the login page without telling the backend anything.
//
// It is what a flow that already ended the session on the server needs: recording a sign out after an account was
// removed would only add a row describing an account that no longer exists.
export function useDismissSession(): () => Promise<void> {
  const navigate = useNavigate()

  return useCallback(async () => {
    clearAuth()
    await navigate({ to: '/login' })
  }, [navigate])
}
