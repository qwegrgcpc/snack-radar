import { Loader2 } from 'lucide-react'
import { Navigate, Outlet, useOutletContext } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import type { AppShellOutletContext } from './AppShell'

function FullScreenLoading() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-slate-400">
      <Loader2 className="animate-spin" size={28} aria-label="載入中" />
    </div>
  )
}

export default function ProtectedRoute() {
  const outletContext = useOutletContext<AppShellOutletContext>()
  const {
    user,
    authLoading,
    householdLoading,
    householdError,
    activeHouseholdId,
    refetchHouseholds,
    signOut,
  } = useAuth()

  if (authLoading) return <FullScreenLoading />
  if (!user) return <Navigate to="/login" replace />
  if (householdLoading) return <FullScreenLoading />

  if (householdError || !activeHouseholdId) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-sm text-slate-600">
          {householdError
            ? `無法載入你的零食櫃：${householdError.message}`
            : '找不到你的零食櫃，請確認已執行資料庫 SQL 與 backfill。'}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={refetchHouseholds}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-white"
          >
            重試
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600"
          >
            登出
          </button>
        </div>
      </div>
    )
  }

  return <Outlet context={outletContext} />
}
