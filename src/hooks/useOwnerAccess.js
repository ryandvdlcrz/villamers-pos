import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// Checks that the signed-in user has a row in public.profiles.
// status: 'checking' | 'granted' | 'denied' | 'error'
export function useOwnerAccess(userId) {
  const [status, setStatus] = useState('checking')

  useEffect(() => {
    let cancelled = false
    setStatus('checking')
    supabase
      .from('profiles')
      .select('id')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) setStatus('error')
        else setStatus(data ? 'granted' : 'denied')
      })
    return () => { cancelled = true }
  }, [userId])

  return status
}
