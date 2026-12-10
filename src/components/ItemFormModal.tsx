import { useEffect, useState, type FormEvent } from 'react'
import { Camera, ChevronRight, Trash2, X } from 'lucide-react'
import { useCreateItem, useDeleteItem, useUpdateItem } from '../hooks/useItems'
import {
  SNACK_CATEGORIES,
  createItemSchema,
  updateItemSchema,
  type FoodItem,
} from '../types/item'
import { addDaysToLocalDate, addMonthsToLocalDate } from '../utils/expiry'

interface ItemFormModalProps {
  isOpen: boolean
  editingItem?: FoodItem | null
  onClose: () => void
  onSuccess?: (message: string) => void
  onSwitchToBatchScan?: () => void
}

const QUICK_EXPIRY_OPTIONS = [
  { label: '+3 天', getDate: (base: Date) => addDaysToLocalDate(base, 3) },
  { label: '+1 週', getDate: (base: Date) => addDaysToLocalDate(base, 7) },
  { label: '+1 個月', getDate: (base: Date) => addMonthsToLocalDate(base, 1) },
  { label: '+3 個月', getDate: (base: Date) => addMonthsToLocalDate(base, 3) },
] as const

function ItemFormModalContent({
  editingItem,
  onClose,
  onSuccess,
  onSwitchToBatchScan,
}: {
  editingItem: FoodItem | null
  onClose: () => void
  onSuccess?: (message: string) => void
  onSwitchToBatchScan?: () => void
}) {
  const createItem = useCreateItem()
  const updateItem = useUpdateItem()
  const deleteItem = useDeleteItem()

  const isEditMode = editingItem !== null

  const [today] = useState(() => new Date())
  const [name, setName] = useState(() => editingItem?.name ?? '')
  const [category, setCategory] = useState<string>(() => editingItem?.category ?? 'snack')
  const [priceText, setPriceText] = useState(() =>
    editingItem && editingItem.price !== null ? String(editingItem.price) : '',
  )
  const [expiryDate, setExpiryDate] = useState(
    () => editingItem?.expiry_date ?? addMonthsToLocalDate(new Date(), 1),
  )
  const [notes, setNotes] = useState(() => editingItem?.notes ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const isSubmitting = createItem.isPending || updateItem.isPending || deleteItem.isPending

  const parsePrice = (): { ok: true; value: number | null } | { ok: false; message: string } => {
    const trimmed = priceText.trim()
    if (trimmed === '') return { ok: true, value: null }
    if (!/^\d+$/.test(trimmed)) {
      return { ok: false, message: '價格請輸入非負整數' }
    }
    return { ok: true, value: Number.parseInt(trimmed, 10) }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const priceResult = parsePrice()
    if (!priceResult.ok) {
      setError(priceResult.message)
      return
    }

    const trimmedNotes = notes.trim()
    const payload = {
      name,
      category,
      price: priceResult.value,
      expiry_date: expiryDate,
      notes: trimmedNotes === '' ? null : trimmedNotes,
    }

    try {
      if (isEditMode && editingItem) {
        const parsed = updateItemSchema.safeParse(payload)
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? '欄位格式不正確')
          return
        }
        await updateItem.mutateAsync({ id: editingItem.id, input: parsed.data })
        onSuccess?.(`已更新「${parsed.data.name ?? editingItem.name}」`)
      } else {
        const parsed = createItemSchema.safeParse(payload)
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? '欄位格式不正確')
          return
        }
        await createItem.mutateAsync(parsed.data)
        onSuccess?.(`已加入「${parsed.data.name}」`)
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗，請稍後再試')
    }
  }

  const handleDelete = async () => {
    if (!editingItem) return
    setError(null)
    try {
      await deleteItem.mutateAsync(editingItem.id)
      onSuccess?.(`已刪除「${editingItem.name}」`)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '刪除失敗，請稍後再試')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-form-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white px-5 pt-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="item-form-title" className="text-lg font-bold text-slate-900">
            {isEditMode ? '編輯零食' : '快速新增零食'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={20} aria-hidden />
          </button>
        </div>

        {!isEditMode && onSwitchToBatchScan && (
          <button
            type="button"
            onClick={onSwitchToBatchScan}
            className="mt-4 flex w-full items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 text-left transition-colors hover:bg-emerald-50 active:scale-[0.99]"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-xs">
              <Camera size={20} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-emerald-950">
                📷 拍照／選圖 AI 批次辨識
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700">
                一次拍多包零食，自動帶入品名與清晰效期
              </p>
            </div>
            <ChevronRight size={18} className="shrink-0 text-emerald-600" aria-hidden />
          </button>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <label className="block text-sm font-medium text-slate-700">
            品名 <span className="text-red-500">*</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：湖池屋海苔洋芋片"
              maxLength={50}
              autoFocus={!isEditMode}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base outline-none focus:border-emerald-500"
            />
          </label>

          <div>
            <span className="block text-sm font-medium text-slate-700">分類</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {SNACK_CATEGORIES.map((option) => {
                const active = category === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setCategory(option.value)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              有效日期 <span className="text-red-500">*</span>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base outline-none focus:border-emerald-500"
              />
            </label>

            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {QUICK_EXPIRY_OPTIONS.map((option) => {
                const targetDate = option.getDate(today)
                const active = expiryDate === targetDate
                return (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => setExpiryDate(targetDate)}
                    className={`rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </div>

          <label className="block text-sm font-medium text-slate-700">
            價格（選填，新台幣）
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={priceText}
              onChange={(e) => setPriceText(e.target.value)}
              placeholder="例如：65"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base outline-none focus:border-emerald-500"
            />
          </label>

          <label className="block text-sm font-medium text-slate-700">
            備註（選填）
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
              placeholder="例如：放客廳零食櫃上層"
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base outline-none focus:border-emerald-500"
            />
          </label>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-medium text-slate-600"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {isSubmitting ? '儲存中…' : isEditMode ? '儲存變更' : '加入零食櫃'}
            </button>
          </div>
        </form>

        {isEditMode && (
          <div className="mt-4 border-t border-slate-100 pt-3">
            {!confirmDelete ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setConfirmDelete(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 size={16} aria-hidden />
                刪除這筆紀錄
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2">
                <span className="text-xs font-medium text-red-700">
                  確定要永久刪除這筆零食嗎？
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-slate-600"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleDelete()}
                    className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    確認刪除
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default function ItemFormModal({
  isOpen,
  editingItem = null,
  onClose,
  onSuccess,
  onSwitchToBatchScan,
}: ItemFormModalProps) {
  if (!isOpen) return null
  return (
    <ItemFormModalContent
      key={editingItem ? `${editingItem.id}-${editingItem.updated_at}` : 'create'}
      editingItem={editingItem}
      onClose={onClose}
      onSuccess={onSuccess}
      onSwitchToBatchScan={onSwitchToBatchScan}
    />
  )
}
