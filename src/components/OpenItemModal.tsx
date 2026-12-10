import { useEffect, useState, type FormEvent } from 'react'
import { PackageOpen, X } from 'lucide-react'
import { useMarkItemOpened } from '../hooks/useItems'
import type { FoodItem } from '../types/item'
import { formatDisplayDate, formatLocalDate, getEffectiveExpiryDate } from '../utils/expiry'

interface OpenItemModalProps {
  item: FoodItem | null
  onClose: () => void
  onSuccess?: (message: string) => void
}

const PRESET_DAYS = [3, 5, 7] as const

function getInitialPreset(existingDays: number | null): number | 'custom' {
  if (existingDays === 3 || existingDays === 5 || existingDays === 7) return existingDays
  if (existingDays !== null && existingDays > 0) return 'custom'
  return 3
}

function getInitialCustomDays(existingDays: number | null): string {
  if (
    existingDays !== null &&
    existingDays > 0 &&
    existingDays !== 3 &&
    existingDays !== 5 &&
    existingDays !== 7
  ) {
    return String(existingDays)
  }
  return '10'
}

function OpenItemModalContent({
  item,
  onClose,
  onSuccess,
}: {
  item: FoodItem
  onClose: () => void
  onSuccess?: (message: string) => void
}) {
  const markOpened = useMarkItemOpened()
  const [todayStr] = useState(() => formatLocalDate(new Date()))
  const [selectedPreset, setSelectedPreset] = useState<number | 'custom'>(() =>
    getInitialPreset(item.opened_shelf_life_days),
  )
  const [customDays, setCustomDays] = useState(() =>
    getInitialCustomDays(item.opened_shelf_life_days),
  )
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const resolvedDays =
    selectedPreset === 'custom' ? Number.parseInt(customDays.trim(), 10) : selectedPreset
  const isDaysValid = Number.isInteger(resolvedDays) && resolvedDays > 0 && resolvedDays <= 365

  const previewEffectiveDate = isDaysValid
    ? getEffectiveExpiryDate({
        expiry_date: item.expiry_date,
        opened_at: todayStr,
        opened_shelf_life_days: resolvedDays,
      })
    : null
  const keptOriginalDate =
    previewEffectiveDate !== null && previewEffectiveDate === item.expiry_date

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!isDaysValid) {
      setError('請輸入 1 到 365 之間的正整數天數')
      return
    }

    try {
      await markOpened.mutateAsync({
        id: item.id,
        openedShelfLifeDays: resolvedDays,
      })
      onSuccess?.(`已標記「${item.name}」為開封狀態（${resolvedDays} 天內建議吃完）`)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '更新失敗，請稍後再試')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="open-item-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-white px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-full bg-orange-100 text-orange-600">
              <PackageOpen size={18} aria-hidden />
            </span>
            <h2 id="open-item-title" className="text-lg font-bold text-slate-900">
              標記已開封
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={20} aria-hidden />
          </button>
        </div>

        <p className="mt-2 text-sm text-slate-600">
          <strong className="font-semibold text-slate-900">{item.name}</strong>
          <span className="ml-2 text-xs text-slate-400">
            原效期 {formatDisplayDate(item.expiry_date)}
          </span>
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <p className="text-xs font-medium text-slate-500">開封後建議幾天內吃完？</p>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {PRESET_DAYS.map((days) => {
                const active = selectedPreset === days
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(days)
                      setError(null)
                    }}
                    className={`rounded-xl border py-2.5 text-sm font-semibold transition-colors ${
                      active
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {days} 天
                  </button>
                )
              })}

              <button
                type="button"
                onClick={() => {
                  setSelectedPreset('custom')
                  setError(null)
                }}
                className={`rounded-xl border py-2.5 text-sm font-semibold transition-colors ${
                  selectedPreset === 'custom'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                自訂
              </button>
            </div>
          </div>

          {selectedPreset === 'custom' && (
            <label className="block text-sm font-medium text-slate-700">
              自訂開封後保存天數
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={365}
                  value={customDays}
                  onChange={(e) => setCustomDays(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base outline-none focus:border-emerald-500"
                  placeholder="輸入天數"
                  autoFocus
                />
                <span className="shrink-0 text-sm text-slate-500">天</span>
              </div>
            </label>
          )}

          {previewEffectiveDate && (
            <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              有效到期日將更新為{' '}
              <strong className="font-semibold text-slate-900">
                {formatDisplayDate(previewEffectiveDate)}
              </strong>
              {keptOriginalDate && (
                <span className="block pt-0.5 text-slate-500">
                  （原本的效期較早，會自動維持原到期日）
                </span>
              )}
            </div>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-medium text-slate-600"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={markOpened.isPending}
              className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {markOpened.isPending ? '儲存中…' : '確認已開封'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function OpenItemModal({ item, onClose, onSuccess }: OpenItemModalProps) {
  if (!item) return null
  return (
    <OpenItemModalContent
      key={`${item.id}-${item.updated_at}`}
      item={item}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  )
}
