import { describe, expect, it } from 'vitest'
import { parseSnackImageResponseSchema } from '../types/item'
import { calculateScaledDimensions } from './image'

describe('calculateScaledDimensions（圖片等比縮放計算）', () => {
  it('長邊小於等於 1280px 時維持原尺寸不放大', () => {
    expect(calculateScaledDimensions(800, 600)).toEqual({ width: 800, height: 600 })
    expect(calculateScaledDimensions(1280, 960)).toEqual({ width: 1280, height: 960 })
  })

  it('橫圖超過 1280px 時依比例縮小至寬度 1280px', () => {
    expect(calculateScaledDimensions(4000, 3000)).toEqual({ width: 1280, height: 960 })
  })

  it('直圖超過 1280px 時依比例縮小至高度 1280px', () => {
    expect(calculateScaledDimensions(2000, 4000)).toEqual({ width: 640, height: 1280 })
  })

  it('無效尺寸時拋出錯誤', () => {
    expect(() => calculateScaledDimensions(0, 500)).toThrow()
    expect(() => calculateScaledDimensions(-10, 500)).toThrow()
  })
})

describe('parseSnackImageResponseSchema（AI 回傳資料驗證）', () => {
  it('通過合法的辨識結果（含 expiry_date 為 null）', () => {
    const parsed = parseSnackImageResponseSchema.safeParse({
      items: [
        {
          name: '湖池屋海苔鹽洋芋片',
          category: 'snack',
          quantity: 2,
          unit: '包',
          expiry_date: '2027-03-15',
          suggested_opened_days: 3,
        },
        {
          name: '麥香紅茶',
          category: 'drink',
          quantity: 1,
          unit: '瓶',
          expiry_date: null,
          suggested_opened_days: 2,
        },
      ],
    })
    expect(parsed.success).toBe(true)
  })

  it('拒絕非法日期格式與不支援的分類', () => {
    const badDate = parseSnackImageResponseSchema.safeParse({
      items: [
        {
          name: '餅乾',
          category: 'snack',
          quantity: 1,
          unit: '包',
          expiry_date: '2027/03/15',
          suggested_opened_days: 7,
        },
      ],
    })
    expect(badDate.success).toBe(false)

    const badCategory = parseSnackImageResponseSchema.safeParse({
      items: [
        {
          name: '餅乾',
          category: 'frozen',
          quantity: 1,
          unit: '包',
          expiry_date: null,
          suggested_opened_days: 7,
        },
      ],
    })
    expect(badCategory.success).toBe(false)
  })
})
