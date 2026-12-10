import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const VALID_CATEGORIES = new Set(['snack', 'drink', 'instant_food', 'other'])
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])
const MAX_BASE64_LENGTH = 10 * 1024 * 1024 // 單張約 7.5MB 原始圖檔上限
const MAX_IMAGES = 4

interface RequestPayload {
  images?: unknown
  // 向下相容舊版單張格式
  imageBase64?: unknown
  mimeType?: unknown
}

interface ImageInput {
  imageBase64: string
  mimeType: string
}

interface ParsedSnackItem {
  name: string
  category: 'snack' | 'drink' | 'instant_food' | 'other'
  quantity: number
  unit: string
  expiry_date: string | null
  suggested_opened_days: number
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string
      }>
    }
    finishReason?: string
  }>
  error?: {
    code?: number
    message?: string
    status?: string
  }
}

const GEMINI_RESPONSE_SCHEMA = {
  type: 'ARRAY',
  description: '照片中辨識出的零食、飲料或即食食品清單',
  items: {
    type: 'OBJECT',
    properties: {
      name: {
        type: 'STRING',
        description: '繁體中文品名，盡量包含品牌與口味（例如：湖池屋海苔鹽洋芋片）',
      },
      category: {
        type: 'STRING',
        enum: ['snack', 'drink', 'instant_food', 'other'],
        description: '分類：snack、drink、instant_food 或 other',
      },
      quantity: {
        type: 'NUMBER',
        description: '數量，預設為 1，必須大於 0',
      },
      unit: {
        type: 'STRING',
        description: '繁體中文單位，例如：包、瓶、罐、盒、袋、條',
      },
      expiry_date: {
        type: 'STRING',
        nullable: true,
        description:
          '有效日期或賞味期限，格式為 YYYY-MM-DD。嚴禁猜測，只有照片清晰可見明確有效日期時才填入，否則一律回傳 null',
      },
      suggested_opened_days: {
        type: 'INTEGER',
        description: '依品項性質建議的開封後保存天數正整數（如洋芋片 3、餅乾 7、飲料 2）',
      },
    },
    required: [
      'name',
      'category',
      'quantity',
      'unit',
      'expiry_date',
      'suggested_opened_days',
    ],
  },
}

const SYSTEM_PROMPT = `你是專業的零食櫃庫存辨識助手，負責從使用者拍攝的照片中辨識所有零食、飲料與即食食品。

請嚴格遵守以下規則：
1. 品名（name）：一律使用繁體中文（台灣用語），盡量包含品牌與口味（例如「樂事原味洋芋片」、「義美小泡芙巧克力」），控制在 50 字以內。
2. 分類（category）：僅能從 'snack'（零食、餅乾、糖果、巧克力、堅果、糕點）、'drink'（飲料、茶、咖啡、沖泡飲品）、'instant_food'（泡麵、沖泡湯品、即食點心）、'other'（其他）中擇一。
3. 數量與單位（quantity, unit）：若同一品項出現多包可合併計數，否則預設 quantity 為 1；unit 使用台灣常見量詞（如「包」、「瓶」、「罐」、「盒」、「袋」）。
4. 有效日期（expiry_date）：
   - 【極度重要】嚴禁猜測或推估日期！
   - 只有在照片中清晰可見明確標示的「有效日期 / 賞味期限 / EXP / Best Before」且能確定完整年月日 時，才換算為西元 YYYY-MM-DD 格式填入（例如台灣民國 115.12.31 換算為 2026-12-31）。
   - 若看不到日期、字跡模糊、反光被遮擋、或只有製造日期而無有效日期，一律回傳 null。
5. 建議開封後保存天數（suggested_opened_days）：依品項特性給出合理正整數（例如：洋芋片/脆片 3、一般餅乾 7、飲料/鮮奶 2、堅果/巧克力 14、糖果 30）。
6. 若照片中完全沒有食物或零食，回傳空陣列 []。
7. 多張照片整合規則：使用者上傳的多張照片，可能是同一件食品的不同角度（例如包裝正面＋背面成分表或瓶蓋上的有效日期特寫），也可能是多件不同商品。請先跨照片比對並整合資訊：若屬於同一品項，務必合併成單一筆物件（結合正面品名與特寫照片中的有效日期），嚴禁重複列出；若有多件不同商品則分別列出。有效日期僅在任一張照片清晰可見時填入 YYYY-MM-DD，若仍無法辨識則回傳 null。`

function collectImages(payload: RequestPayload): ImageInput[] | string {
  const rawList: unknown[] = Array.isArray(payload.images)
    ? payload.images
    : payload.imageBase64 !== undefined
      ? [{ imageBase64: payload.imageBase64, mimeType: payload.mimeType }]
      : []

  if (rawList.length === 0) return '缺少圖片資料（images）。'
  if (rawList.length > MAX_IMAGES) return `最多只能上傳 ${MAX_IMAGES} 張照片。`

  const images: ImageInput[] = []
  for (const entry of rawList) {
    if (typeof entry !== 'object' || entry === null) return '圖片資料格式不正確。'
    const record = entry as Record<string, unknown>
    const rawBase64 = typeof record.imageBase64 === 'string' ? record.imageBase64.trim() : ''
    const imageBase64 = rawBase64.replace(/^data:[^;]+;base64,/, '')
    const mimeType =
      typeof record.mimeType === 'string' ? record.mimeType.trim().toLowerCase() : ''

    if (!imageBase64) return '缺少圖片資料（imageBase64）。'
    if (imageBase64.length > MAX_BASE64_LENGTH) return '圖片檔案過大，請壓縮後再上傳。'
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return `不支援的圖片格式：${mimeType || '未提供'}`
    }
    images.push({ imageBase64, mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType })
  }
  return images
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  })
}

function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() + 1 === m &&
    date.getUTCDate() === d
  )
}

function normalizeParsedItems(raw: unknown): ParsedSnackItem[] {
  if (!Array.isArray(raw)) return []

  const result: ParsedSnackItem[] = []
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue
    const record = entry as Record<string, unknown>

    const rawName = typeof record.name === 'string' ? record.name.trim() : ''
    if (!rawName) continue

    const rawCategory = typeof record.category === 'string' ? record.category : 'other'
    const category = (
      VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'other'
    ) as ParsedSnackItem['category']

    const rawQuantity = typeof record.quantity === 'number' ? record.quantity : Number(record.quantity)
    const quantity = Number.isFinite(rawQuantity) && rawQuantity > 0 ? Math.round(rawQuantity * 100) / 100 : 1

    const rawUnit = typeof record.unit === 'string' ? record.unit.trim() : ''
    const unit = rawUnit ? rawUnit.slice(0, 10) : '包'

    const rawExpiry = typeof record.expiry_date === 'string' ? record.expiry_date.trim() : null
    const expiry_date = rawExpiry && isValidCalendarDate(rawExpiry) ? rawExpiry : null

    const rawDays =
      typeof record.suggested_opened_days === 'number'
        ? record.suggested_opened_days
        : Number(record.suggested_opened_days)
    const suggested_opened_days =
      Number.isFinite(rawDays) && rawDays >= 1 ? Math.min(365, Math.round(rawDays)) : 7

    result.push({
      name: rawName.slice(0, 50),
      category,
      quantity,
      unit,
      expiry_date,
      suggested_opened_days,
    })
  }

  return result
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: '僅支援 POST 請求。' }, 405)
  }

  // 1. 驗證使用者登入狀態
  const authHeader = req.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: '未提供有效的授權憑證，請先登入後再試。' }, 401)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      { error: '伺服器缺少 Supabase 設定（SUPABASE_URL 或 SUPABASE_ANON_KEY）。' },
      500,
    )
  }

  const token = authHeader.replace(/^Bearer\s+/i, '').trim()
  if (!token) {
    return jsonResponse({ error: '授權憑證格式不正確。' }, 401)
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  })
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(token)

  if (authError || !user) {
    return jsonResponse({ error: '登入憑證無效或已過期，請重新登入。' }, 401)
  }

  // 2. 檢查 Gemini 設定
  const geminiApiKey = Deno.env.get('GEMINI_API_KEY')?.trim()
  if (!geminiApiKey) {
    return jsonResponse(
      { error: '尚未設定 GEMINI_API_KEY 環境變數，請先透過 Supabase Secrets 設定金鑰。' },
      500,
    )
  }
  const geminiModel = Deno.env.get('GEMINI_MODEL')?.trim() || 'gemini-3.5-flash-lite'

  // 3. 解析並驗證請求 JSON
  let payload: RequestPayload
  try {
    payload = (await req.json()) as RequestPayload
  } catch {
    return jsonResponse({ error: '請求內容不是有效的 JSON 格式。' }, 400)
  }

  const images = collectImages(payload)
  if (typeof images === 'string') {
    return jsonResponse({ error: images }, 400)
  }

  // 4. 呼叫 Gemini generateContent REST API（Structured Output）
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    geminiModel,
  )}:generateContent`

  let geminiRes: Response
  try {
    geminiRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': geminiApiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: SYSTEM_PROMPT },
              ...images.map((img) => ({
                inline_data: { mime_type: img.mimeType, data: img.imageBase64 },
              })),
              {
                text: `以上共 ${images.length} 張照片，請跨照片比對整合後輸出品項清單；同一品項務必合併為單一筆，嚴禁重複列出。`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: GEMINI_RESPONSE_SCHEMA,
        },
      }),
    })
  } catch (err) {
    const detail = err instanceof Error ? err.message : '網路連線失敗'
    return jsonResponse({ error: `無法連線至 Gemini API：${detail}` }, 502)
  }

  let geminiJson: GeminiResponse
  try {
    geminiJson = (await geminiRes.json()) as GeminiResponse
  } catch {
    return jsonResponse(
      { error: `Gemini API 回應格式異常（HTTP ${geminiRes.status}）。` },
      502,
    )
  }

  if (!geminiRes.ok) {
    const apiMessage = geminiJson.error?.message ?? `HTTP ${geminiRes.status}`
    return jsonResponse({ error: `Gemini 辨識失敗：${apiMessage}` }, 502)
  }

  const rawText = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text
  if (!rawText) {
    return jsonResponse({ error: 'Gemini 未回傳辨識結果，請更換照片再試。' }, 502)
  }

  let parsedRaw: unknown
  try {
    parsedRaw = JSON.parse(rawText)
  } catch {
    return jsonResponse({ error: 'AI 回傳的 JSON 無法解析，請再試一次。' }, 502)
  }

  const items = normalizeParsedItems(parsedRaw)
  return jsonResponse({ items }, 200)
})
