import { useMutation } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { parseSnackImageResponseSchema, type ParsedSnackItem } from '../types/item'

export interface ParseSnackImageInput {
  imageBase64: string
  mimeType: string
}

export interface ParseSnackImageVariables {
  images: ParseSnackImageInput[]
}

export const MAX_SCAN_IMAGES = 4

async function extractFunctionErrorMessage(error: unknown): Promise<string> {
  if (typeof error === 'object' && error !== null && 'context' in error) {
    const context = (error as { context?: unknown }).context
    if (context instanceof Response) {
      try {
        const body = (await context.clone().json()) as { error?: unknown; message?: unknown }
        if (typeof body.error === 'string' && body.error.trim()) return body.error
        if (typeof body.message === 'string' && body.message.trim()) return body.message
      } catch {
        // 回退使用預設錯誤訊息
      }
    }
  }
  if (error instanceof Error && error.message) {
    return error.message
  }
  return 'AI 辨識失敗，請稍後再試'
}

export function useParseSnackImage() {
  return useMutation({
    mutationFn: async ({ images }: ParseSnackImageVariables): Promise<ParsedSnackItem[]> => {
      if (images.length === 0) throw new Error('請至少選擇一張照片')
      if (images.length > MAX_SCAN_IMAGES) {
        throw new Error(`最多只能辨識 ${MAX_SCAN_IMAGES} 張照片`)
      }

      const { data, error } = await supabase.functions.invoke<unknown>('parse-snack-image', {
        body: { images },
      })

      if (error) {
        const message = await extractFunctionErrorMessage(error)
        throw new Error(message)
      }

      const parsed = parseSnackImageResponseSchema.safeParse(data)
      if (!parsed.success) {
        throw new Error('AI 回傳資料格式異常，請重新辨識或改用手動新增')
      }

      return parsed.data.items
    },
  })
}
