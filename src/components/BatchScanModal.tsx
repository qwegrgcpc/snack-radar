import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  AlertCircle,
  Camera,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import { useCreateItemsBatch } from '../hooks/useItems'
import { MAX_SCAN_IMAGES, useParseSnackImage } from '../hooks/useParseSnackImage'
import {
  AI_SNACK_CATEGORIES,
  type AiSnackCategoryValue,
  type ItemFormInput,
  type ParsedSnackItem,
} from '../types/item'
import { addMonthsToLocalDate } from '../utils/expiry'
import { compressImageToJpeg, type CompressedImageResult } from '../utils/image'

interface BatchScanModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: (message: string) => void
}

type ScanPhase = 'pick' | 'queue' | 'parsing' | 'review' | 'error'

interface QueuedImage {
  id: string
  compressed: CompressedImageResult
}

interface DraftBatchItem {
  localId: string
  selected: boolean
  name: string
  category: AiSnackCategoryValue
  quantityText: string
  unit: string
  expiryDate: string
  originallyMissingExpiry: boolean
  suggestedOpenedDays: number
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

const QUICK_MONTH_OPTIONS = [
  { label: '+1 個月', months: 1 },
  { label: '+3 個月', months: 3 },
  { label: '+6 個月', months: 6 },
] as const

function toDraftItems(items: ParsedSnackItem[]): DraftBatchItem[] {
  return items.map((item, idx) => ({
    localId: `${idx}-${item.name}`,
    selected: true,
    name: item.name,
    category: item.category,
    quantityText: String(item.quantity),
    unit: item.unit,
    expiryDate: item.expiry_date ?? '',
    originallyMissingExpiry: item.expiry_date === null,
    suggestedOpenedDays: item.suggested_opened_days,
  }))
}

function BatchScanModalContent({
  onClose,
  onSuccess,
}: {
  onClose: () => void
  onSuccess?: (message: string) => void
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const parseSnackImage = useParseSnackImage()
  const createItemsBatch = useCreateItemsBatch()

  const [today] = useState(() => new Date())
  const [phase, setPhase] = useState<ScanPhase>('pick')
  const [queue, setQueue] = useState<QueuedImage[]>([])
  const [isAdding, setIsAdding] = useState(false)
  const previewUrl = queue[0]?.compressed.previewDataUrl ?? null
  const [draftItems, setDraftItems] = useState<DraftBatchItem[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !createItemsBatch.isPending) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, createItemsBatch.isPending])

  const runParse = async () => {
    setPhase('parsing')
    setErrorMessage(null)
    setSubmitError(null)
    try {
      const items = await parseSnackImage.mutateAsync({
        images: queue.map(({ compressed }) => ({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
        })),
      })
      setDraftItems(toDraftItems(items))
      setPhase('review')
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'AI 辨識失敗，請稍後再試')
      setPhase('error')
    }
  }

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return

    const remaining = MAX_SCAN_IMAGES - queue.length
    const accepted = files.slice(0, Math.max(0, remaining))
    setErrorMessage(null)
    setSubmitError(null)
    setNoticeMessage(
      files.length > accepted.length ? `最多只能選 ${MAX_SCAN_IMAGES} 張，已忽略多餘的照片` : null,
    )
    if (accepted.length === 0) return

    setIsAdding(true)
    try {
      const results = await Promise.all(accepted.map((file) => compressImageToJpeg(file)))
      const newImages: QueuedImage[] = results.map((compressed) => ({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        compressed,
      }))
      setQueue((prev) => [...prev, ...newImages].slice(0, MAX_SCAN_IMAGES))
      setPhase('queue')
    } catch (err) {
      setNoticeMessage(err instanceof Error ? err.message : '圖片處理失敗，請換一張照片再試')
    } finally {
      setIsAdding(false)
    }
  }

  const removeQueuedImage = (id: string) => {
    setNoticeMessage(null)
    setQueue((prev) => {
      const next = prev.filter((img) => img.id !== id)
      if (next.length === 0) setPhase('pick')
      return next
    })
  }

  const triggerFilePicker = () => {
    fileInputRef.current?.click()
  }

  const updateItem = (localId: string, patch: Partial<DraftBatchItem>) => {
    setSubmitError(null)
    setDraftItems((prev) =>
      prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item)),
    )
  }

  const selectedItems = draftItems.filter((item) => item.selected)
  const missingDateCount = selectedItems.filter((item) => !DATE_REGEX.test(item.expiryDate)).length
  const invalidFieldCount = selectedItems.filter((item) => {
    const qty = Number(item.quantityText)
    return !item.name.trim() || !Number.isFinite(qty) || qty <= 0 || !item.unit.trim()
  }).length

  const canSubmit =
    phase === 'review' &&
    selectedItems.length > 0 &&
    missingDateCount === 0 &&
    invalidFieldCount === 0 &&
    !createItemsBatch.isPending

  const handleConfirmImport = async () => {
    if (!canSubmit) return
    setSubmitError(null)

    const inputs: ItemFormInput[] = selectedItems.map((item) => ({
      name: item.name.trim(),
      category: item.category,
      storage_zone: 'snack_cabinet',
      quantity: Number(item.quantityText),
      unit: item.unit.trim(),
      price: null,
      expiry_date: item.expiryDate,
      opened_at: null,
      opened_shelf_life_days: item.suggestedOpenedDays,
      image_url: null,
      notes: null,
    }))

    try {
      await createItemsBatch.mutateAsync(inputs)
      onSuccess?.(`已批次入庫 ${inputs.length} 項零食！`)
      onClose()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '批次入庫失敗，請稍後再試')
    }
  }

  const isBusy = phase === 'parsing' || isAdding || createItemsBatch.isPending

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="batch-scan-title"
      onClick={() => {
        if (!isBusy) onClose()
      }}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />

        {/* 頂部標題列 */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Sparkles size={18} aria-hidden />
            </span>
            <div>
              <h2 id="batch-scan-title" className="text-base font-bold text-slate-900">
                AI 拍照批次入庫
              </h2>
              <p className="text-[11px] text-slate-500">
                自動辨識品名、分類、數量與清晰效期
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="關閉"
            className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
          >
            <X size={20} aria-hidden />
          </button>
        </div>

        {/* 主內容區 */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {phase === 'pick' && (
            <div className="space-y-4 py-4">
              <button
                type="button"
                onClick={triggerFilePicker}
                className="flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 px-6 py-10 text-center transition-colors hover:bg-emerald-50 active:scale-[0.99]"
              >
                <span className="flex size-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm">
                  <Camera size={26} aria-hidden />
                </span>
                <div>
                  <p className="text-base font-semibold text-slate-900">
                    📷 拍照或選擇零食照片
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    支援一次選多張（最多 {MAX_SCAN_IMAGES} 張），例如正面＋效期特寫
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-emerald-700 shadow-xs">
                  <Upload size={14} aria-hidden />
                  選擇圖片 / 開啟相機
                </span>
              </button>

              <div className="rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
                <p className="font-semibold text-slate-700">辨識小提醒：</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  <li>正面拍攝包裝品名最容易辨識。</li>
                  <li>若照片看不到有效日期，AI 不會亂猜，會在確認清單提醒你快速補填。</li>
                </ul>
              </div>
            </div>
          )}

          {phase === 'queue' && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-3 gap-2.5">
                {queue.map((img, idx) => (
                  <div
                    key={img.id}
                    className="relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
                  >
                    <img
                      src={img.compressed.previewDataUrl}
                      alt={`已選照片 ${idx + 1}`}
                      className="size-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeQueuedImage(img.id)}
                      disabled={isAdding}
                      aria-label={`刪除第 ${idx + 1} 張照片`}
                      className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/80"
                    >
                      <X size={14} aria-hidden />
                    </button>
                  </div>
                ))}

                {queue.length < MAX_SCAN_IMAGES && (
                  <button
                    type="button"
                    onClick={triggerFilePicker}
                    disabled={isAdding}
                    className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 px-1 text-center text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60"
                  >
                    {isAdding ? (
                      <Loader2 size={20} className="animate-spin" aria-hidden />
                    ) : (
                      <Plus size={20} aria-hidden />
                    )}
                    <span>＋ 補拍效期／背面</span>
                  </button>
                )}
              </div>

              <p className="text-xs text-slate-500">
                已選 {queue.length} / {MAX_SCAN_IMAGES} 張。同一商品的正面與效期特寫會由 AI 合併為單一筆。
              </p>

              {noticeMessage && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
                  <AlertCircle size={14} className="shrink-0" aria-hidden />
                  <span>{noticeMessage}</span>
                </p>
              )}

              <button
                type="button"
                onClick={() => void runParse()}
                disabled={queue.length === 0 || isAdding}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <Sparkles size={16} aria-hidden />
                開始 AI 辨識（已選 {queue.length} 張）
              </button>
            </div>
          )}

          {phase === 'parsing' && (
            <div className="space-y-4 py-2">
              {queue.length > 0 && (
                <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                  <div className="grid grid-cols-2 gap-0.5">
                    {queue.map((img, idx) => (
                      <img
                        key={img.id}
                        src={img.compressed.previewDataUrl}
                        alt={`上傳的零食預覽圖 ${idx + 1}`}
                        className="h-32 w-full object-cover"
                      />
                    ))}
                  </div>
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/45 text-white backdrop-blur-[1px]">
                    <Loader2 size={32} className="animate-spin" aria-hidden />
                    <p className="mt-2.5 text-sm font-semibold">
                      AI 正在比對 {queue.length} 張照片並辨識零食與效期…
                    </p>
                    <p className="mt-0.5 text-xs text-white/80">約需數秒，請稍候</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {phase === 'error' && (
            <div className="space-y-4 py-2">
              {previewUrl && (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                  <img
                    src={previewUrl}
                    alt="辨識失敗的零食預覽圖"
                    className="max-h-52 w-full object-contain"
                  />
                </div>
              )}

              <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">無法完成辨識</p>
                  <p className="mt-1 text-xs leading-relaxed">{errorMessage}</p>
                </div>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setPhase('queue')}
                  className="flex-1 rounded-xl border border-slate-300 py-2.5 text-sm font-medium text-slate-700"
                >
                  調整照片
                </button>
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void runParse()}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-white"
                  >
                    <RefreshCw size={15} aria-hidden />
                    重新辨識
                  </button>
                )}
              </div>
            </div>
          )}

          {phase === 'review' && (
            <div className="space-y-3.5">
              {/* 預覽圖與重拍按鈕 */}
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-2.5">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="已辨識的零食預覽圖"
                    className="size-14 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-800">
                    共辨識出 {draftItems.length} 項，已勾選 {selectedItems.length} 項
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    可修改品名、分類、數量與補填效期
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPhase('queue')}
                  disabled={createItemsBatch.isPending}
                  className="shrink-0 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  調整照片
                </button>
              </div>

              {draftItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-5 py-10 text-center">
                  <p className="text-sm font-semibold text-slate-800">
                    照片中沒有辨識到零食或飲料
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    請換一張光線充足、包裝清晰的照片再試一次。
                  </p>
                  <button
                    type="button"
                    onClick={() => setPhase('queue')}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Camera size={14} aria-hidden />
                    更換照片
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {draftItems.map((item) => {
                    const isDateMissing = item.selected && !DATE_REGEX.test(item.expiryDate)
                    const showQuickDates = item.originallyMissingExpiry || !item.expiryDate

                    return (
                      <div
                        key={item.localId}
                        className={`rounded-2xl border p-3.5 transition-opacity ${
                          isDateMissing
                            ? 'border-amber-300 bg-amber-50/40'
                            : item.selected
                              ? 'border-slate-200 bg-white'
                              : 'border-slate-200 bg-slate-50/80 opacity-60'
                        }`}
                      >
                        {/* 勾選 + 品名 */}
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={item.selected}
                            aria-label={`勾選匯入 ${item.name || '此品項'}`}
                            onClick={() => updateItem(item.localId, { selected: !item.selected })}
                            className={`flex size-6 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                              item.selected
                                ? 'border-emerald-500 bg-emerald-500 text-white'
                                : 'border-slate-300 bg-white text-transparent'
                            }`}
                          >
                            <Check size={14} strokeWidth={3} aria-hidden />
                          </button>

                          <input
                            type="text"
                            value={item.name}
                            maxLength={50}
                            onChange={(e) => updateItem(item.localId, { name: e.target.value })}
                            placeholder="請輸入零食名稱"
                            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-500"
                          />
                        </div>

                        {/* 分類 + 數量 + 單位 */}
                        <div className="mt-2.5 grid grid-cols-12 gap-2">
                          <label className="col-span-6 block text-[11px] font-medium text-slate-500">
                            分類
                            <select
                              value={item.category}
                              onChange={(e) =>
                                updateItem(item.localId, {
                                  category: e.target.value as AiSnackCategoryValue,
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500"
                            >
                              {AI_SNACK_CATEGORIES.map((cat) => (
                                <option key={cat.value} value={cat.value}>
                                  {cat.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="col-span-3 block text-[11px] font-medium text-slate-500">
                            數量
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0.1}
                              step="any"
                              value={item.quantityText}
                              onChange={(e) =>
                                updateItem(item.localId, { quantityText: e.target.value })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500"
                            />
                          </label>

                          <label className="col-span-3 block text-[11px] font-medium text-slate-500">
                            單位
                            <input
                              type="text"
                              maxLength={10}
                              value={item.unit}
                              onChange={(e) => updateItem(item.localId, { unit: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500"
                            />
                          </label>
                        </div>

                        {/* 有效日期（缺日期高亮提醒 + 快捷按鈕） */}
                        <div
                          className={`mt-2.5 rounded-xl border p-2.5 ${
                            isDateMissing
                              ? 'border-amber-400 bg-amber-50'
                              : 'border-slate-100 bg-slate-50/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[11px] font-semibold ${
                                isDateMissing ? 'text-amber-800' : 'text-slate-600'
                              }`}
                            >
                              有效日期 <span className="text-red-500">*</span>
                            </span>
                            {isDateMissing && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                <AlertCircle size={11} aria-hidden />
                                未拍到效期，請補填
                              </span>
                            )}
                          </div>

                          <input
                            type="date"
                            value={item.expiryDate}
                            onChange={(e) =>
                              updateItem(item.localId, { expiryDate: e.target.value })
                            }
                            className={`mt-1.5 w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none ${
                              isDateMissing
                                ? 'border-amber-400 focus:border-amber-600'
                                : 'border-slate-200 focus:border-emerald-500'
                            }`}
                          />

                          {showQuickDates && (
                            <div className="mt-2 grid grid-cols-3 gap-1.5">
                              {QUICK_MONTH_OPTIONS.map((opt) => {
                                const targetDate = addMonthsToLocalDate(today, opt.months)
                                const active = item.expiryDate === targetDate
                                return (
                                  <button
                                    key={opt.label}
                                    type="button"
                                    onClick={() =>
                                      updateItem(item.localId, { expiryDate: targetDate })
                                    }
                                    className={`rounded-lg border py-1 text-[11px] font-semibold transition-colors ${
                                      active
                                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                                        : 'border-amber-200 bg-white text-slate-700 hover:bg-amber-100/50'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                )
                              })}
                            </div>
                          )}
                        </div>

                        <p className="mt-2 text-[11px] text-slate-400">
                          AI 建議開封後 {item.suggestedOpenedDays} 天內吃完（標記開封時將自動帶入）
                        </p>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 底部確認入庫列 */}
        {phase === 'review' && draftItems.length > 0 && (
          <div className="shrink-0 space-y-2 border-t border-slate-100 bg-white px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            {submitError && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                <AlertCircle size={14} className="shrink-0" aria-hidden />
                <span>{submitError}</span>
              </p>
            )}

            {!submitError && selectedItems.length > 0 && missingDateCount > 0 && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700">
                <AlertCircle size={14} className="shrink-0" aria-hidden />
                <span>尚有 {missingDateCount} 項已勾選零食缺有效日期，請補填後再入庫</span>
              </p>
            )}

            {!submitError &&
              selectedItems.length > 0 &&
              missingDateCount === 0 &&
              invalidFieldCount > 0 && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                  <AlertCircle size={14} className="shrink-0" aria-hidden />
                  <span>請確認已勾選品項的品名、數量（大於 0）與單位皆已填寫</span>
                </p>
              )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={createItemsBatch.isPending}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600"
              >
                取消
              </button>
              <button
                type="button"
                disabled={!canSubmit}
                onClick={() => void handleConfirmImport()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {createItemsBatch.isPending ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden />
                    <span>入庫中…</span>
                  </>
                ) : (
                  <span>確認入庫（{selectedItems.length} 項）</span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function BatchScanModal({ isOpen, onClose, onSuccess }: BatchScanModalProps) {
  if (!isOpen) return null
  return <BatchScanModalContent onClose={onClose} onSuccess={onSuccess} />
}
