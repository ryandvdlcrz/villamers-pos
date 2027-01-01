import { useMemo } from 'react'

// Derives role access from the authenticated user returned by /api/auth.php
// (which reads the active users row fresh from MySQL on every request).
// status: 'checking' | 'granted' | 'denied' | 'error'
export function useStaffAccess(user) {
  return useMemo(() => {
    if (!user) {
      return { status: 'denied', role: null, fullName: null, errorMessage: '' }
    }
    if (user.role === 'owner' || user.role === 'cashier') {
      return {
        status: 'granted',
        role: user.role,
        fullName: user.full_name ?? null,
        errorMessage: '',
      }
    }
    return { status: 'denied', role: null, fullName: null, errorMessage: '' }
  }, [user])
}
