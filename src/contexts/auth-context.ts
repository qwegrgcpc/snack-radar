import { createContext } from 'react'
import type { Session, User } from '@supabase/supabase-js'

export interface AuthContextValue {
  session: Session | null
  user: User | null
  /** 正在還原登入狀態 */
  authLoading: boolean
  /** 正在載入使用者所屬群組 */
  householdLoading: boolean
  householdError: Error | null
  activeHouseholdId: string | null
  signInWithPassword: (email: string, password: string) => Promise<void>
  /** 回傳 true 表示已直接登入；false 表示需先至信箱完成驗證 */
  signUp: (email: string, password: string) => Promise<boolean>
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
  refetchHouseholds: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
