import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { z } from 'zod'
import { useAuth } from '../hooks/useAuth'

const credentialsSchema = z.object({
  email: z.string().trim().email('請輸入有效的 Email'),
  password: z.string().min(6, '密碼至少 6 個字元'),
})

type Mode = 'signin' | 'signup'

export default function LoginPage() {
  const { user, authLoading, signInWithPassword, signUp, signInWithGoogle } = useAuth()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  if (!authLoading && user) return <Navigate to="/" replace />

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)

    const parsed = credentialsSchema.safeParse({ email, password })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? '輸入格式不正確')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'signin') {
        await signInWithPassword(parsed.data.email, parsed.data.password)
      } else {
        const signedIn = await signUp(parsed.data.email, parsed.data.password)
        if (!signedIn) setInfo('註冊成功！請至信箱點擊驗證連結後再登入。')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '發生未知錯誤')
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogle = async () => {
    setError(null)
    try {
      await signInWithGoogle()
    } catch (err) {
      setError(err instanceof Error ? err.message : '發生未知錯誤')
    }
  }

  return (
    <section className="flex min-h-dvh flex-col justify-center p-6">
      <h1 className="text-2xl font-bold">{mode === 'signin' ? '登入' : '註冊'}</h1>
      <p className="mt-1 text-sm text-slate-500">零食櫃雷達：買了不再忘記吃</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium text-slate-700">
          Email
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base outline-none focus:border-emerald-500"
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          密碼
          <input
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base outline-none focus:border-emerald-500"
          />
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {info && <p className="text-sm text-emerald-600">{info}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-emerald-500 py-2.5 font-medium text-white disabled:opacity-60"
        >
          {submitting ? '處理中…' : mode === 'signin' ? '登入' : '註冊'}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200" />或<span className="h-px flex-1 bg-slate-200" />
      </div>

      <button
        type="button"
        onClick={() => void handleGoogle()}
        className="w-full rounded-lg border border-slate-300 py-2.5 font-medium text-slate-700"
      >
        使用 Google 登入
      </button>

      <button
        type="button"
        onClick={() => {
          setMode(mode === 'signin' ? 'signup' : 'signin')
          setError(null)
          setInfo(null)
        }}
        className="mt-6 text-center text-sm text-emerald-600"
      >
        {mode === 'signin' ? '還沒有帳號？立即註冊' : '已有帳號？前往登入'}
      </button>
    </section>
  )
}
