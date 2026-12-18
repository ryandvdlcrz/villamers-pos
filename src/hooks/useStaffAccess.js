import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// Checks that the signed-in user has a profile row with role 'owner' or 'cashier'.
// status: 'checking' | 'granted' | 'denied' | 'error'
export function useStaffAccess(userId) {
  const [access, setAccess] = useState({
    status: 'checking',
    role: null,
    fullName: null,
    errorMessage: '',
  })

  useEffect(() => {
    let cancelled = false
    setAccess({ status: 'checking', role: null, fullName: null, errorMessage: '' })

    supabase
      .from('profiles')
      .select('id, role, full_name')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          setAccess({
            status: 'error',
            role: null,
            fullName: null,
            errorMessage: error.message || '',
          })
          return
        }
        const role = data?.role
        if (role === 'owner' || role === 'cashier') {
          setAccess({
            status: 'granted',
            role,
            fullName: data.full_name ?? null,
            errorMessage: '',
          })
        } else {
          setAccess({ status: 'denied', role: null, fullName: null, errorMessage: '' })
        }
      })

    return () => {
      cancelled = true
    }
  }, [userId])

  return access
}
