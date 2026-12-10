import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import BottomNav from './BottomNav'
import Fab from './Fab'
import ItemFormModal from './ItemFormModal'

export default function AppShell() {
  const { pathname } = useLocation()
  const { activeHouseholdId } = useAuth()
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)

  const isLogin = pathname === '/login'
  const showChrome = !isLogin && activeHouseholdId !== null

  return (
    <div className="relative mx-auto min-h-dvh max-w-md bg-slate-50 shadow-sm">
      <main className={showChrome ? 'min-h-dvh pb-28' : 'min-h-dvh'}>
        <Outlet />
      </main>
      {showChrome && (
        <>
          <Fab onClick={() => setIsCreateModalOpen(true)} />
          <BottomNav />
          <ItemFormModal
            isOpen={isCreateModalOpen}
            onClose={() => setIsCreateModalOpen(false)}
          />
        </>
      )}
    </div>
  )
}
