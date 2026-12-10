import { z } from 'zod'

export type ItemStatus = 'active' | 'consumed' | 'discarded'
export type HouseholdRole = 'owner' | 'member'

export const SNACK_CATEGORIES = [
  { value: 'snack', label: '零食餅乾' },
  { value: 'candy', label: '糖果巧克力' },
  { value: 'beverage', label: '飲料沖泡' },
  { value: 'baked', label: '麵包糕點' },
  { value: 'nuts', label: '堅果果乾' },
  { value: 'instant', label: '泡麵點心' },
  { value: 'other', label: '其他' },
] as const

export type SnackCategoryValue = (typeof SNACK_CATEGORIES)[number]['value']

export function getCategoryLabel(category: string): string {
  const found = SNACK_CATEGORIES.find((c) => c.value === category)
  return found ? found.label : category
}

export interface Household {
  id: string
  name: string
  invite_code: string
  created_by: string
  created_at: string
}

export interface HouseholdMember {
  household_id: string
  user_id: string
  role: HouseholdRole
  joined_at: string
}

export interface FoodItem {
  id: string
  household_id: string
  created_by: string | null
  name: string
  category: string
  storage_zone: string
  quantity: number
  unit: string
  price: number | null
  expiry_date: string // YYYY-MM-DD
  opened_at: string | null // ISO timestamp
  opened_shelf_life_days: number | null
  image_url: string | null
  notes: string | null
  status: ItemStatus
  resolved_at: string | null
  created_at: string
  updated_at: string
}

export const itemStatusSchema = z.enum(['active', 'consumed', 'discarded'])

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '請輸入有效日期')

/** 新增 / 編輯表單共用欄位（Phase 1 UI 僅使用零食櫃流程） */
export const itemFormSchema = z.object({
  name: z.string().trim().min(1, '請輸入零食名稱').max(50, '名稱最多 50 字'),
  category: z.string().trim().min(1).default('snack'),
  storage_zone: z.string().trim().min(1).default('snack_cabinet'),
  quantity: z.number().positive('數量需大於 0').default(1),
  unit: z.string().trim().min(1, '請輸入單位').default('包'),
  price: z.number().int('價格需為整數').nonnegative('價格不可為負').nullable().default(null),
  expiry_date: dateString,
  opened_at: z.string().nullable().default(null),
  opened_shelf_life_days: z
    .number()
    .int('天數需為整數')
    .positive('天數需大於 0')
    .nullable()
    .default(null),
  image_url: z.string().url('圖片網址格式不正確').nullable().default(null),
  notes: z.string().max(500, '備註最多 500 字').nullable().default(null),
})

export const createItemSchema = itemFormSchema

export const updateItemSchema = itemFormSchema.partial().extend({
  status: itemStatusSchema.optional(),
  resolved_at: z.string().nullable().optional(),
})

export type ItemFormInput = z.input<typeof itemFormSchema>
export type CreateItemInput = z.output<typeof createItemSchema>
export type UpdateItemInput = z.output<typeof updateItemSchema>
