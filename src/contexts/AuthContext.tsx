import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Household } from '../types/item'
import { AuthContext, type AuthContextValue } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [authLoading, setAuthLoading] = useState(true)

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setAuthLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthLoading(false)
      if (!nextSession) queryClient.clear()
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [queryClient])

  const userId = session?.user.id ?? null

  const householdsQuery = useQuery({
    queryKey: ['households', userId],
    enabled: userId !== null,
    queryFn: async (): Promise<Household[]> => {
      const { data, error } = await supabase
        .from('households')
        .select('*')
        .order('created_at', { ascending: true })
      if (error) throw new Error(error.message)
      return data as Household[]
    },
  })

  const { refetch } = householdsQuery
  const refetchHouseholds = useCallback(() => {
    void refetch()
  }, [refetch])

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      authLoading,
      householdLoading: userId !== null && householdsQuery.isPending,
      householdError: householdsQuery.error,
      activeHouseholdId: householdsQuery.data?.[0]?.id ?? null,
      signInWithPassword: async (email, password) => {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      },
      signUp: async (email, password) => {
        const { data, error } = await supabase.auth.signUp({ email, password })
        if (error) throw error
        return data.session !== null
      },
      signInWithGoogle: async () => {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: window.location.origin },
        })
        if (error) throw error
      },
      signOut: async () => {
        const { error } = await supabase.auth.signOut()
        if (error) throw error
      },
      refetchHouseholds,
    }),
    [
      session,
      authLoading,
      userId,
      householdsQuery.isPending,
      householdsQuery.error,
      householdsQuery.data,
      refetchHouseholds,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
