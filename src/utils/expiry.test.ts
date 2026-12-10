import { describe, expect, it } from 'vitest'
import {
  addDaysToLocalDate,
  addMonthsToLocalDate,
  formatLocalDate,
  getDaysLeft,
  getEffectiveExpiryDate,
  getExpiryInfo,
  getUrgencyLevel,
  sortItemsByExpiry,
} from './expiry'

describe('getEffectiveExpiryDate（雙軌效期計算）', () => {
  it('未開封時回傳原本的 expiry_date', () => {
    expect(
      getEffectiveExpiryDate({
        expiry_date: '2026-12-20',
        opened_at: null,
        opened_shelf_life_days: null,
      }),
    ).toBe('2026-12-20')
  })

  it('未開封但欄位殘留 opened_shelf_life_days 時仍取 expiry_date', () => {
    expect(
      getEffectiveExpiryDate({
        expiry_date: '2026-12-20',
        opened_at: null,
        opened_shelf_life_days: 3,
      }),
    ).toBe('2026-12-20')
  })

  it('已開封且開封後效期較早時，取 opened_at + opened_shelf_life_days', () => {
    expect(
      getEffectiveExpiryDate({
        expiry_date: '2027-03-01',
        opened_at: '2026-12-08',
        opened_shelf_life_days: 5,
      }),
    ).toBe('2026-12-13')
  })

  it('已開封但原 expiry_date 更早時，不可延長效期，仍取 expiry_date', () => {
    expect(
      getEffectiveExpiryDate({
        expiry_date: '2026-12-10',
        opened_at: '2026-12-08',
        opened_shelf_life_days: 7,
      }),
    ).toBe('2026-12-10')
  })

  it('已開封但未設定 opened_shelf_life_days 時回退取 expiry_date', () => {
    expect(
      getEffectiveExpiryDate({
        expiry_date: '2026-12-20',
        opened_at: '2026-12-08',
        opened_shelf_life_days: null,
      }),
    ).toBe('2026-12-20')
  })

  it('支援完整 ISO timestamp 的 opened_at 與跨月跨年進位', () => {
    const localOpenedAt = new Date(2026, 11, 29, 21, 30, 0).toISOString() // 本地 2026-12-29
    expect(
      getEffectiveExpiryDate({
        expiry_date: '2027-02-01',
        opened_at: localOpenedAt,
        opened_shelf_life_days: 5,
      }),
    ).toBe('2027-01-03')
  })
})

describe('getDaysLeft 與 getUrgencyLevel（剩餘天數與緊急度邊界條件）', () => {
  const now = new Date(2026, 11, 8, 15, 0, 0) // 本地 2026-12-08

  it('已過期：daysLeft = -1 為 expired', () => {
    const days = getDaysLeft(
      { expiry_date: '2026-12-07', opened_at: null, opened_shelf_life_days: null },
      now,
    )
    expect(days).toBe(-1)
    expect(getUrgencyLevel(days)).toBe('expired')
  })

  it('今天到期：daysLeft = 0 為 critical', () => {
    const days = getDaysLeft(
      { expiry_date: '2026-12-08', opened_at: null, opened_shelf_life_days: null },
      now,
    )
    expect(days).toBe(0)
    expect(getUrgencyLevel(days)).toBe('critical')
  })

  it('剩 3 天邊界：daysLeft = 3 為 critical，daysLeft = 4 為 warning', () => {
    expect(getUrgencyLevel(3)).toBe('critical')
    expect(getUrgencyLevel(4)).toBe('warning')
  })

  it('剩 14 天邊界：daysLeft = 14 為 warning，daysLeft = 15 為 safe', () => {
    expect(getUrgencyLevel(14)).toBe('warning')
    expect(getUrgencyLevel(15)).toBe('safe')
  })

  it('已開封縮短效期會反映在 daysLeft、urgency 與 isShortenedByOpening', () => {
    const info = getExpiryInfo(
      {
        expiry_date: '2027-01-30',
        opened_at: '2026-12-08',
        opened_shelf_life_days: 3,
      },
      now,
    )
    expect(info.effectiveExpiryDate).toBe('2026-12-11')
    expect(info.daysLeft).toBe(3)
    expect(info.urgency).toBe('critical')
    expect(info.isOpened).toBe(true)
    expect(info.isShortenedByOpening).toBe(true)
  })
})

describe('sortItemsByExpiry（效期排序）', () => {
  const now = new Date(2026, 11, 8, 10, 0, 0) // 2026-12-08

  it('已過期置頂，依有效到期日由近到遠排序，且不修改原陣列', () => {
    const items = [
      { id: 'safe', name: '海苔', expiry_date: '2027-01-10', opened_at: null, opened_shelf_life_days: null },
      { id: 'opened-urgent', name: '洋芋片', expiry_date: '2027-03-01', opened_at: '2026-12-08', opened_shelf_life_days: 2 },
      { id: 'expired', name: '牛奶餅乾', expiry_date: '2026-12-05', opened_at: null, opened_shelf_life_days: null },
      { id: 'today', name: '布丁', expiry_date: '2026-12-08', opened_at: null, opened_shelf_life_days: null },
      { id: 'warning', name: '巧克力', expiry_date: '2026-12-18', opened_at: null, opened_shelf_life_days: null },
    ]
    const originalOrder = items.map((i) => i.id)

    const sorted = sortItemsByExpiry(items, now)

    expect(sorted.map((i) => i.id)).toEqual([
      'expired', // -3 天
      'today', // 0 天
      'opened-urgent', // +2 天（因開封縮短）
      'warning', // +10 天
      'safe', // +33 天
    ])
    expect(items.map((i) => i.id)).toEqual(originalOrder)
  })

  it('有效到期日相同時，已開封排在未開封前面', () => {
    const items = [
      { id: 'unopened', name: 'A餅乾', expiry_date: '2026-12-11', opened_at: null, opened_shelf_life_days: null },
      { id: 'opened', name: 'Z洋芋片', expiry_date: '2027-02-01', opened_at: '2026-12-08', opened_shelf_life_days: 3 },
    ]
    const sorted = sortItemsByExpiry(items, now)
    expect(sorted.map((i) => i.id)).toEqual(['opened', 'unopened'])
  })
})

describe('快捷日期輔助函式', () => {
  it('正確計算加天數與加月數（含月底截斷與閏年）', () => {
    const base = new Date(2026, 11, 8) // 2026-12-08
    expect(formatLocalDate(base)).toBe('2026-12-08')
    expect(addDaysToLocalDate(base, 3)).toBe('2026-12-11')
    expect(addDaysToLocalDate(base, 7)).toBe('2026-12-15')
    expect(addMonthsToLocalDate(base, 1)).toBe('2027-01-08')
    expect(addMonthsToLocalDate(base, 3)).toBe('2027-03-08')

    // 月底截斷：2026-01-31 + 1 月 -> 2026-02-28
    expect(addMonthsToLocalDate(new Date(2026, 0, 31), 1)).toBe('2026-02-28')
    // 閏年：2028-01-31 + 1 月 -> 2028-02-29
    expect(addMonthsToLocalDate(new Date(2028, 0, 31), 1)).toBe('2028-02-29')
  })
})
