import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import BatchScanModal from './BatchScanModal'
import BottomNav from './BottomNav'
import Fab from './Fab'
import ItemFormModal from './ItemFormModal'

export interface AppShellOutletContext {
  openBatchScan: () => void
  openCreateModal: () => void
}

type ActiveModal = 'none' | 'create' | 'scan'

export default function AppShell() {
  const { pathname } = useLocation()
  const { activeHouseholdId } = useAuth()
  const [activeModal, setActiveModal] = useState<ActiveModal>('none')
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!toastMessage) return
    const timer = window.setTimeout(() => setToastMessage(null), 2800)
    return () => window.clearTimeout(timer)
  }, [toastMessage])

  const isLogin = pathname === '/login'
  const showChrome = !isLogin && activeHouseholdId !== null

  const outletContext: AppShellOutletContext = {
    openBatchScan: () => setActiveModal('scan'),
    openCreateModal: () => setActiveModal('create'),
  }

  return (
    <div className="relative mx-auto min-h-dvh max-w-md bg-slate-50 shadow-sm">
      <main className={showChrome ? 'min-h-dvh pb-28' : 'min-h-dvh'}>
        <Outlet context={outletContext} />
      </main>

      {toastMessage && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md px-4">
          <div
            role="status"
            className="rounded-xl bg-slate-900/95 px-4 py-2.5 text-center text-xs font-medium text-white shadow-lg"
          >
            {toastMessage}
          </div>
        </div>
      )}

      {showChrome && (
        <>
          <Fab onClick={() => setActiveModal('create')} />
          <BottomNav />
          <ItemFormModal
            isOpen={activeModal === 'create'}
            onClose={() => setActiveModal('none')}
            onSuccess={setToastMessage}
            onSwitchToBatchScan={() => setActiveModal('scan')}
          />
          <BatchScanModal
            isOpen={activeModal === 'scan'}
            onClose={() => setActiveModal('none')}
            onSuccess={setToastMessage}
          />
        </>
      )}
    </div>
  )
}
