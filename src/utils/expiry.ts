import type { FoodItem } from '../types/item'

const MS_PER_DAY = 86_400_000
const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/

export type UrgencyLevel = 'expired' | 'critical' | 'warning' | 'safe'

export type ExpiryTrackable = Pick<
  FoodItem,
  'expiry_date' | 'opened_at' | 'opened_shelf_life_days'
>

export interface ExpiryInfo {
  effectiveExpiryDate: string
  daysLeft: number
  urgency: UrgencyLevel
  isOpened: boolean
  isShortenedByOpening: boolean
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatUtcMsToDateString(utcMs: number): string {
  const date = new Date(utcMs)
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

function dateToLocalCalendarUtcMs(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
}

/** 將 YYYY-MM-DD 解析為 UTC 午夜毫秒數，避免時區與日光節約偏移 */
export function parseDateOnlyToUtcMs(dateStr: string): number {
  const match = DATE_ONLY_REGEX.exec(dateStr)
  if (!match) {
    throw new Error(`無效的日期格式：${dateStr}`)
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  return Date.UTC(year, month - 1, day)
}

function parseTimestampToLocalCalendarUtcMs(value: string): number {
  if (DATE_ONLY_REGEX.test(value)) {
    return parseDateOnlyToUtcMs(value)
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return Number.NaN
  }
  return dateToLocalCalendarUtcMs(parsed)
}

/** 將本地 Date 格式化為 YYYY-MM-DD */
export function formatLocalDate(date: Date = new Date()): string {
  return formatUtcMsToDateString(dateToLocalCalendarUtcMs(date))
}

/** 以指定本地日期為基準加上指定天數，回傳 YYYY-MM-DD */
export function addDaysToLocalDate(base: Date, days: number): string {
  return formatUtcMsToDateString(dateToLocalCalendarUtcMs(base) + days * MS_PER_DAY)
}

/** 以指定本地日期為基準加上指定月數（自動處理月底截斷，如 1/31 + 1 月 → 2/28） */
export function addMonthsToLocalDate(base: Date, months: number): string {
  const totalMonths = base.getMonth() + months
  const targetYear = base.getFullYear() + Math.floor(totalMonths / 12)
  const targetMonth = ((totalMonths % 12) + 12) % 12
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate()
  const clampedDay = Math.min(base.getDate(), lastDayOfTargetMonth)
  return formatUtcMsToDateString(Date.UTC(targetYear, targetMonth, clampedDay))
}

/** 將 YYYY-MM-DD 轉為介面顯示用的 YYYY/MM/DD */
export function formatDisplayDate(dateStr: string): string {
  return dateStr.replace(/-/g, '/')
}

/**
 * 計算有效到期日（Single Source of Truth）：
 * - 未開封（opened_at === null）：取 expiry_date
 * - 已開封且有設定 opened_shelf_life_days（> 0）：取 min(expiry_date, opened_at + opened_shelf_life_days)
 */
export function getEffectiveExpiryDate(item: ExpiryTrackable): string {
  const expiryMs = parseDateOnlyToUtcMs(item.expiry_date)

  if (
    item.opened_at !== null &&
    item.opened_shelf_life_days !== null &&
    item.opened_shelf_life_days > 0
  ) {
    const openedBaseMs = parseTimestampToLocalCalendarUtcMs(item.opened_at)
    if (!Number.isNaN(openedBaseMs)) {
      const openedExpiryMs = openedBaseMs + item.opened_shelf_life_days * MS_PER_DAY
      return formatUtcMsToDateString(Math.min(expiryMs, openedExpiryMs))
    }
  }

  return formatUtcMsToDateString(expiryMs)
}

/** 計算距離有效到期日的剩餘天數（負數代表已過期） */
export function getDaysLeft(item: ExpiryTrackable, now: Date = new Date()): number {
  const effectiveMs = parseDateOnlyToUtcMs(getEffectiveExpiryDate(item))
  const todayMs = dateToLocalCalendarUtcMs(now)
  return Math.round((effectiveMs - todayMs) / MS_PER_DAY)
}

/**
 * 依剩餘天數決定緊急度：
 * - expired: daysLeft < 0
 * - critical: 0 <= daysLeft <= 3
 * - warning: 4 <= daysLeft <= 14
 * - safe: daysLeft > 14
 */
export function getUrgencyLevel(daysLeft: number): UrgencyLevel {
  if (daysLeft < 0) return 'expired'
  if (daysLeft <= 3) return 'critical'
  if (daysLeft <= 14) return 'warning'
  return 'safe'
}

/** 一次取得完整的效期計算結果 */
export function getExpiryInfo(item: ExpiryTrackable, now: Date = new Date()): ExpiryInfo {
  const effectiveExpiryDate = getEffectiveExpiryDate(item)
  const effectiveMs = parseDateOnlyToUtcMs(effectiveExpiryDate)
  const todayMs = dateToLocalCalendarUtcMs(now)
  const daysLeft = Math.round((effectiveMs - todayMs) / MS_PER_DAY)
  const isOpened = item.opened_at !== null

  return {
    effectiveExpiryDate,
    daysLeft,
    urgency: getUrgencyLevel(daysLeft),
    isOpened,
    isShortenedByOpening: isOpened && effectiveExpiryDate !== item.expiry_date,
  }
}

/**
 * 依有效到期日由近到遠排序（已過期置頂），回傳新陣列不修改原陣列。
 * 同天到期時，已開封者排在未開封之前，再依原有效日期與品名排序。
 */
export function sortItemsByExpiry<T extends ExpiryTrackable & { name?: string }>(
  items: readonly T[],
  now: Date = new Date(),
): T[] {
  const decorated = items.map((item) => ({
    item,
    daysLeft: getDaysLeft(item, now),
    isOpened: item.opened_at !== null,
  }))

  decorated.sort((a, b) => {
    if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft
    if (a.isOpened !== b.isOpened) return a.isOpened ? -1 : 1
    if (a.item.expiry_date !== b.item.expiry_date) {
      return a.item.expiry_date.localeCompare(b.item.expiry_date)
    }
    return (a.item.name ?? '').localeCompare(b.item.name ?? '', 'zh-Hant')
  })

  return decorated.map((entry) => entry.item)
}
