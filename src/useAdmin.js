import { useEffect, useState } from 'react'
import { isAdminPage, isStage, supabase } from './supabase.js'

// Remembers which account was an admin in this browser. It only decides whether to ask
// the server again; the RLS policies decide what the account may do.
const REMEMBERED = 'admin-user'

// Whether the signed-in user is an admin; undefined while unknown.
// Participants skip the check, so they don't add noise to the traffic panel.
export function useAdmin(userId) {
  const [state, setState] = useState({})

  useEffect(() => {
    let active = true
    setState({})
    if (userId && (isAdminPage || isStage || localStorage.getItem(REMEMBERED) === userId)) {
      supabase
        .from('admins')
        .select('user_id')
        .then(({ data, error }) => {
          if (!active) return
          const isAdmin = Boolean(data?.length)
          if (isAdmin) localStorage.setItem(REMEMBERED, userId)
          setState({ isAdmin, error: error?.message })
        })
    }
    return () => {
      active = false
    }
  }, [userId])

  return state
}
