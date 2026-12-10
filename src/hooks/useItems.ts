import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import {
  createItemSchema,
  updateItemSchema,
  type FoodItem,
  type ItemFormInput,
  type UpdateItemInput,
} from '../types/item'
import { useAuth } from './useAuth'

export const itemKeys = {
  all: (householdId: string | null) => ['items', householdId] as const,
  active: (householdId: string | null) => ['items', householdId, 'active'] as const,
}

function normalizeFoodItem(row: FoodItem): FoodItem {
  return {
    ...row,
    quantity: Number(row.quantity),
  }
}

export function useActiveItems() {
  const { activeHouseholdId } = useAuth()

  return useQuery({
    queryKey: itemKeys.active(activeHouseholdId),
    enabled: activeHouseholdId !== null,
    queryFn: async (): Promise<FoodItem[]> => {
      if (!activeHouseholdId) return []
      const { data, error } = await supabase
        .from('items')
        .select('*')
        .eq('household_id', activeHouseholdId)
        .eq('status', 'active')
        .order('expiry_date', { ascending: true })

      if (error) throw new Error(error.message)
      return (data as FoodItem[]).map(normalizeFoodItem)
    },
  })
}

export function useCreateItem() {
  const queryClient = useQueryClient()
  const { activeHouseholdId, user } = useAuth()

  return useMutation({
    mutationFn: async (input: ItemFormInput): Promise<FoodItem> => {
      if (!activeHouseholdId || !user) {
        throw new Error('尚未載入零食櫃群組，請稍後再試')
      }
      const parsed = createItemSchema.parse(input)
      const { data, error } = await supabase
        .from('items')
        .insert({
          ...parsed,
          household_id: activeHouseholdId,
          created_by: user.id,
        })
        .select('*')
        .single()

      if (error) throw new Error(error.message)
      return normalizeFoodItem(data as FoodItem)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: itemKeys.all(activeHouseholdId) })
    },
  })
}

export function useCreateItemsBatch() {
  const queryClient = useQueryClient()
  const { activeHouseholdId, user } = useAuth()

  return useMutation({
    mutationFn: async (inputs: ItemFormInput[]): Promise<FoodItem[]> => {
      if (!activeHouseholdId || !user) {
        throw new Error('尚未載入零食櫃群組，請稍後再試')
      }
      if (inputs.length === 0) {
        throw new Error('請至少勾選一筆要入庫的零食')
      }

      const rows = inputs.map((input) => ({
        ...createItemSchema.parse(input),
        household_id: activeHouseholdId,
        created_by: user.id,
      }))

      const { data, error } = await supabase.from('items').insert(rows).select('*')

      if (error) throw new Error(error.message)
      return (data as FoodItem[]).map(normalizeFoodItem)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: itemKeys.all(activeHouseholdId) })
    },
  })
}

export function useUpdateItem() {
  const queryClient = useQueryClient()
  const { activeHouseholdId } = useAuth()

  return useMutation({
    mutationFn: async ({
      id,
      input,
    }: {
      id: string
      input: UpdateItemInput
    }): Promise<FoodItem> => {
      if (!activeHouseholdId) {
        throw new Error('尚未載入零食櫃群組，請稍後再試')
      }
      const parsed = updateItemSchema.parse(input)
      const { data, error } = await supabase
        .from('items')
        .update(parsed)
        .eq('id', id)
        .eq('household_id', activeHouseholdId)
        .select('*')
        .single()

      if (error) throw new Error(error.message)
      return normalizeFoodItem(data as FoodItem)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: itemKeys.all(activeHouseholdId) })
    },
  })
}

export function useMarkItemOpened() {
  const queryClient = useQueryClient()
  const { activeHouseholdId } = useAuth()

  return useMutation({
    mutationFn: async ({
      id,
      openedShelfLifeDays,
      openedAt,
    }: {
      id: string
      openedShelfLifeDays: number
      openedAt?: string
    }): Promise<FoodItem> => {
      if (!activeHouseholdId) {
        throw new Error('尚未載入零食櫃群組，請稍後再試')
      }
      if (!Number.isInteger(openedShelfLifeDays) || openedShelfLifeDays <= 0) {
        throw new Error('開封後保存天數必須為正整數')
      }
      const { data, error } = await supabase
        .from('items')
        .update({
          opened_at: openedAt ?? new Date().toISOString(),
          opened_shelf_life_days: openedShelfLifeDays,
        })
        .eq('id', id)
        .eq('household_id', activeHouseholdId)
        .select('*')
        .single()

      if (error) throw new Error(error.message)
      return normalizeFoodItem(data as FoodItem)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: itemKeys.all(activeHouseholdId) })
    },
  })
}

export function useMarkItemConsumed() {
  const queryClient = useQueryClient()
  const { activeHouseholdId } = useAuth()

  return useMutation({
    mutationFn: async (id: string): Promise<FoodItem> => {
      if (!activeHouseholdId) {
        throw new Error('尚未載入零食櫃群組，請稍後再試')
      }
      const { data, error } = await supabase
        .from('items')
        .update({
          status: 'consumed',
          resolved_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('household_id', activeHouseholdId)
        .select('*')
        .single()

      if (error) throw new Error(error.message)
      return normalizeFoodItem(data as FoodItem)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: itemKeys.all(activeHouseholdId) })
    },
  })
}

export function useMarkItemDiscarded() {
  const queryClient = useQueryClient()
  const { activeHouseholdId } = useAuth()

  return useMutation({
    mutationFn: async (id: string): Promise<FoodItem> => {
      if (!activeHouseholdId) {
        throw new Error('尚未載入零食櫃群組，請稍後再試')
      }
      const { data, error } = await supabase
        .from('items')
        .update({
          status: 'discarded',
          resolved_at: new Date().toISOString(),
        })
        .eq('id', id)
        .eq('household_id', activeHouseholdId)
        .select('*')
        .single()

      if (error) throw new Error(error.message)
      return normalizeFoodItem(data as FoodItem)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: itemKeys.all(activeHouseholdId) })
    },
  })
}

export function useDeleteItem() {
  const queryClient = useQueryClient()
  const { activeHouseholdId } = useAuth()

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      if (!activeHouseholdId) {
        throw new Error('尚未載入零食櫃群組，請稍後再試')
      }
      const { error } = await supabase
        .from('items')
        .delete()
        .eq('id', id)
        .eq('household_id', activeHouseholdId)

      if (error) throw new Error(error.message)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: itemKeys.all(activeHouseholdId) })
    },
  })
}
