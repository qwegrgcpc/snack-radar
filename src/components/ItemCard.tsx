import { CheckCircle2, PackageOpen, Pencil, Trash2 } from 'lucide-react'
import { getCategoryLabel, type FoodItem } from '../types/item'
import { formatDisplayDate, getExpiryInfo, type UrgencyLevel } from '../utils/expiry'

interface ItemCardProps {
  item: FoodItem
  now: Date
  busy?: boolean
  onOpen: (item: FoodItem) => void
  onConsume: (item: FoodItem) => void
  onDiscard: (item: FoodItem) => void
  onEdit: (item: FoodItem) => void
}

const URGENCY_STYLES: Record<
  UrgencyLevel,
  { card: string; badge: string; accent: string }
> = {
  expired: {
    card: 'border-red-300 bg-red-50/60',
    badge: 'bg-red-800 text-white',
    accent: 'bg-red-800',
  },
  critical: {
    card: 'border-red-200 bg-white',
    badge: 'bg-red-500 text-white',
    accent: 'bg-red-500',
  },
  warning: {
    card: 'border-amber-200 bg-white',
    badge: 'bg-amber-400 text-amber-950',
    accent: 'bg-amber-400',
  },
  safe: {
    card: 'border-slate-200 bg-white',
    badge: 'bg-emerald-500 text-white',
    accent: 'bg-emerald-500',
  },
}

function getDaysBadgeText(daysLeft: number): string {
  if (daysLeft < 0) return `已過期 ${Math.abs(daysLeft)} 天`
  if (daysLeft === 0) return '今天到期'
  return `剩 ${daysLeft} 天`
}

export default function ItemCard({
  item,
  now,
  busy = false,
  onOpen,
  onConsume,
  onDiscard,
  onEdit,
}: ItemCardProps) {
  const info = getExpiryInfo(item, now)
  const styles = URGENCY_STYLES[info.urgency]

  return (
    <article
      className={`relative overflow-hidden rounded-2xl border shadow-xs transition-opacity ${styles.card} ${
        busy ? 'pointer-events-none opacity-60' : ''
      }`}
    >
      <div className={`absolute inset-y-0 left-0 w-1.5 ${styles.accent}`} aria-hidden />

      <div className="py-3.5 pr-3.5 pl-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-semibold text-slate-900">{item.name}</h2>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                {getCategoryLabel(item.category)}
              </span>

              {info.isOpened && (
                <span className="inline-flex items-center gap-1 rounded-md bg-orange-100 px-2 py-0.5 font-medium text-orange-800">
                  <PackageOpen size={12} aria-hidden />
                  已開封
                  {item.opened_shelf_life_days ? `（${item.opened_shelf_life_days}天）` : ''}
                </span>
              )}

              {item.price !== null && (
                <span className="text-slate-500">NT$ {item.price}</span>
              )}
            </div>
          </div>

          <span
            className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tracking-tight ${styles.badge}`}
          >
            {getDaysBadgeText(info.daysLeft)}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
          <span>
            {info.isShortenedByOpening ? '開封後到期：' : '有效日期：'}
            <strong className="font-medium text-slate-700">
              {formatDisplayDate(info.effectiveExpiryDate)}
            </strong>
          </span>
          {info.isShortenedByOpening && (
            <span className="text-slate-400 line-through">
              原 {formatDisplayDate(item.expiry_date)}
            </span>
          )}
        </div>

        {item.notes && (
          <p className="mt-1.5 line-clamp-1 text-xs text-slate-500">{item.notes}</p>
        )}

        <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-slate-100 pt-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpen(item)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors active:scale-95 ${
              info.isOpened
                ? 'bg-orange-50 text-orange-700 hover:bg-orange-100'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <PackageOpen size={16} aria-hidden />
            <span>{info.isOpened ? '重設開封' : '開封'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onConsume(item)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-emerald-50 py-1.5 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-100 active:scale-95"
          >
            <CheckCircle2 size={16} aria-hidden />
            <span>吃完了</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onDiscard(item)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-rose-50 py-1.5 text-[11px] font-medium text-rose-700 transition-colors hover:bg-rose-100 active:scale-95"
          >
            <Trash2 size={16} aria-hidden />
            <span>丟棄</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onEdit(item)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-slate-50 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 active:scale-95"
          >
            <Pencil size={16} aria-hidden />
            <span>編輯</span>
          </button>
        </div>
      </div>
    </article>
  )
}
