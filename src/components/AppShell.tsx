import { Outlet, useLocation } from 'react-router-dom'
import BottomNav from './BottomNav'
import Fab from './Fab'

export default function AppShell() {
  const { pathname } = useLocation()
  const isLogin = pathname === '/login'

  return (
    <div className="relative mx-auto min-h-dvh max-w-md bg-white shadow-sm">
      <main className={isLogin ? 'min-h-dvh' : 'min-h-dvh pb-24'}>
        <Outlet />
      </main>
      {!isLogin && (
        <>
          <Fab />
          <BottomNav />
        </>
      )}
    </div>
  )
}
