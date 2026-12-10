import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Camera, Cookie, Loader2, LogOut, RefreshCw } from 'lucide-react'
import { useOutletContext } from 'react-router-dom'
import type { AppShellOutletContext } from '../components/AppShell'
import ItemCard from '../components/ItemCard'
import ItemFormModal from '../components/ItemFormModal'
import OpenItemModal from '../components/OpenItemModal'
import { useAuth } from '../hooks/useAuth'
import {
  useActiveItems,
  useMarkItemConsumed,
  useMarkItemDiscarded,
} from '../hooks/useItems'
import type { FoodItem } from '../types/item'
import { formatLocalDate, getDaysLeft, sortItemsByExpiry } from '../utils/expiry'

type FilterTab = 'all' | 'urgent' | 'opened'

export default function HomePage() {
  const { openBatchScan } = useOutletContext<AppShellOutletContext>()
  const { signOut } = useAuth()
  const { data: items = [], isPending, error, refetch } = useActiveItems()
  const markConsumed = useMarkItemConsumed()
  const markDiscarded = useMarkItemDiscarded()

  const [activeTab, setActiveTab] = useState<FilterTab>('all')
  const [openingItem, setOpeningItem] = useState<FoodItem | null>(null)
  const [editingItem, setEditingItem] = useState<FoodItem | null>(null)
  const [busyItemId, setBusyItemId] = useState<string | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    if (!toastMessage) return
    const timer = window.setTimeout(() => setToastMessage(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toastMessage])

  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const refreshDate = () => {
      const current = new Date()
      setNow((prev) => (formatLocalDate(prev) === formatLocalDate(current) ? prev : current))
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshDate()
    }
    window.addEventListener('focus', refreshDate)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('focus', refreshDate)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  const sortedItems = useMemo(() => sortItemsByExpiry(items, now), [items, now])

  const { urgentItems, openedItems } = useMemo(() => {
    const urgent: FoodItem[] = []
    const opened: FoodItem[] = []
    for (const item of sortedItems) {
      if (getDaysLeft(item, now) <= 3) urgent.push(item)
      if (item.opened_at !== null) opened.push(item)
    }
    return { urgentItems: urgent, openedItems: opened }
  }, [sortedItems, now])

  const filteredItems =
    activeTab === 'all' ? sortedItems : activeTab === 'urgent' ? urgentItems : openedItems

  const tabs: { id: FilterTab; label: string; count: number }[] = [
    { id: 'all', label: '全部', count: sortedItems.length },
    { id: 'urgent', label: '3 天內緊急', count: urgentItems.length },
    { id: 'opened', label: '已開封', count: openedItems.length },
  ]

  const handleConsume = async (item: FoodItem) => {
    setActionError(null)
    setBusyItemId(item.id)
    try {
      await markConsumed.mutateAsync(item.id)
      setToastMessage(`已將「${item.name}」標記為吃完了！`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '操作失敗，請稍後再試')
    } finally {
      setBusyItemId(null)
    }
  }

  const handleDiscard = async (item: FoodItem) => {
    setActionError(null)
    setBusyItemId(item.id)
    try {
      await markDiscarded.mutateAsync(item.id)
      setToastMessage(`已將「${item.name}」標記為過期丟棄`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '操作失敗，請稍後再試')
    } finally {
      setBusyItemId(null)
    }
  }

  return (
    <section className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 px-4 pt-4 pb-3 backdrop-blur-xs">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">我的零食櫃</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              {sortedItems.length === 0
                ? '點右下角「+」記錄第一包零食'
                : urgentItems.length > 0
                  ? `共 ${sortedItems.length} 項，其中 ${urgentItems.length} 項 3 天內到期或已過期`
                  : `共 ${sortedItems.length} 項零食，目前都很新鮮`}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={openBatchScan}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 active:scale-95"
            >
              <Camera size={15} aria-hidden />
              <span>AI 拍照入庫</span>
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="登出"
              title="登出"
              className="rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            >
              <LogOut size={18} aria-hidden />
            </button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="零食篩選"
          className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id
            const isUrgentHighlight = tab.id === 'urgent' && tab.count > 0 && !active
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : isUrgentHighlight
                      ? 'text-red-600 hover:text-red-700'
                      : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] ${
                    active
                      ? 'bg-emerald-100 text-emerald-700'
                      : isUrgentHighlight
                        ? 'bg-red-100 text-red-700'
                        : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      </header>

      <div className="space-y-3 p-4">
        {actionError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            <AlertTriangle size={16} className="shrink-0" aria-hidden />
            <span className="flex-1">{actionError}</span>
          </div>
        )}

        {toastMessage && (
          <div
            role="status"
            className="rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-white shadow-sm"
          >
            {toastMessage}
          </div>
        )}

        {isPending ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400">
            <Loader2 size={28} className="animate-spin" aria-label="載入零食清單中" />
            <p className="mt-2 text-xs">正在載入零食櫃…</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 bg-white p-6 text-center">
            <p className="text-sm font-medium text-slate-700">無法載入零食清單</p>
            <p className="mt-1 text-xs text-red-600">{error.message}</p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white"
            >
              <RefreshCw size={14} aria-hidden />
              重新載入
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center">
            <span className="flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-500">
              <Cookie size={24} aria-hidden />
            </span>
            <p className="mt-3 text-sm font-semibold text-slate-800">
              {activeTab === 'all'
                ? '零食櫃目前空空的'
                : activeTab === 'urgent'
                  ? '太棒了！沒有 3 天內到期的零食'
                  : '目前沒有已開封的零食'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {activeTab === 'all'
                ? '點擊右下角「+」按鈕，快速記錄新買的零食與效期。'
                : '點「全部」查看所有零食庫存。'}
            </p>
          </div>
        ) : (
          filteredItems.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              now={now}
              busy={busyItemId === item.id}
              onOpen={setOpeningItem}
              onConsume={(target) => void handleConsume(target)}
              onDiscard={(target) => void handleDiscard(target)}
              onEdit={setEditingItem}
            />
          ))
        )}
      </div>

      <OpenItemModal
        item={openingItem}
        onClose={() => setOpeningItem(null)}
        onSuccess={setToastMessage}
      />

      <ItemFormModal
        isOpen={editingItem !== null}
        editingItem={editingItem}
        onClose={() => setEditingItem(null)}
        onSuccess={setToastMessage}
      />
    </section>
  )
}
