import { useEffect, useState } from 'react'
import { isAdminPage, isStage, supabase } from './supabase.js'

// Whether the signed-in user is an admin; undefined while unknown.
// Participants' pages skip the check, so they don't add noise to the traffic panel.
export function useAdmin(userId) {
  const [state, setState] = useState({})

  useEffect(() => {
    let active = true
    setState({})
    if (userId && (isAdminPage || isStage)) {
      supabase
        .from('admins')
        .select('user_id')
        .then(({ data, error }) => active && setState({ isAdmin: Boolean(data?.length), error: error?.message }))
    }
    return () => {
      active = false
    }
  }, [userId])

  return state
}
