import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase.js'

const COLUMNS = 'id,user_id,author_name,body,image_path,vote_count,created_at'

function apply(rows, change) {
  const id = change.eventType === 'DELETE' ? change.old.id : change.new.id
  const rest = rows.filter((q) => q.id !== id)
  return change.eventType === 'DELETE' ? rest : [...rest, change.new]
}

const byVotes = (a, b) => b.vote_count - a.vote_count || b.created_at.localeCompare(a.created_at)

export function useQuestions(userId) {
  const [rows, setRows] = useState([])
  const [votes, setVotes] = useState(new Set())
  const [live, setLive] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    let missed = null // yükleme sürerken gelen Realtime olayları

    async function load() {
      const buffer = (missed = [])
      const { data, error } = await supabase
        .from('questions')
        .select(COLUMNS)
        .order('vote_count', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(200)
      if (!active || missed !== buffer) return
      missed = null
      setError(error?.message ?? null)
      if (data) setRows(buffer.reduce(apply, data))
    }

    load()
    const channel = supabase
      .channel('questions')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'questions' }, (change) => {
        missed?.push(change)
        setRows((current) => apply(current, change))
      })
      // Tablo değişiklikleri kanala katıldıktan biraz sonra akmaya başlar. Sunucu "hazır"
      // deyince (ilk bağlantı ve her yeniden bağlanma) arada kaçanları almak için listeyi yenile.
      .on('system', {}, (message) => {
        if (message.extension === 'postgres_changes' && message.status === 'ok') load()
      })
      .subscribe((status) => setLive(status === 'SUBSCRIBED'))
    return () => {
      active = false
      supabase.removeChannel(channel)
    }
  }, [])

  useEffect(() => {
    let active = true
    setVotes(new Set())
    if (userId) {
      supabase
        .from('votes')
        .select('question_id')
        .then(({ data }) => active && data && setVotes(new Set(data.map((v) => v.question_id))))
    }
    return () => {
      active = false
    }
  }, [userId])

  // Kişi kendi sorusunu Realtime'ı beklemeden görür.
  const addQuestion = useCallback(async (row) => {
    const { data, error } = await supabase.from('questions').insert(row).select(COLUMNS).single()
    if (error) return error.message
    setRows((current) => (current.some((q) => q.id === data.id) ? current : [...current, data]))
    return null
  }, [])

  const toggleVote = useCallback(
    async (questionId) => {
      const had = votes.has(questionId)
      const { error } = had
        ? await supabase.from('votes').delete().eq('question_id', questionId).eq('user_id', userId)
        : await supabase.from('votes').insert({ question_id: questionId })
      if (error) return error.message
      setVotes((current) => {
        const next = new Set(current)
        had ? next.delete(questionId) : next.add(questionId)
        return next
      })
      return null
    },
    [votes, userId],
  )

  return { questions: [...rows].sort(byVotes), votes, live, error, addQuestion, toggleVote }
}
