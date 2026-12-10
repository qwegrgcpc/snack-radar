export const DEFAULT_MAX_DIMENSION = 1280
export const DEFAULT_JPEG_QUALITY = 0.8

export interface CompressedImageResult {
  /** 純 Base64 字串（不含 data:image/jpeg;base64, 前綴） */
  base64: string
  mimeType: 'image/jpeg'
  /** 可直接放入 <img src="..." /> 預覽的 Data URL */
  previewDataUrl: string
  width: number
  height: number
}

/**
 * 計算等比縮放後的目標尺寸，確保長邊不超過 maxDimension，且不放大原本較小的圖片。
 */
export function calculateScaledDimensions(
  width: number,
  height: number,
  maxDimension: number = DEFAULT_MAX_DIMENSION,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    throw new Error('無效的圖片尺寸')
  }
  const longestSide = Math.max(width, height)
  if (longestSide <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) }
  }
  const scale = maxDimension / longestSide
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('無法讀取圖片檔案，請換一張圖片再試'))
    img.src = src
  })
}

/**
 * 使用 HTMLCanvasElement 將圖片等比縮放至長邊不超過 1280px，
 * 並以 image/jpeg（quality 0.8）輸出 Base64 字串。
 */
export async function compressImageToJpeg(
  file: File,
  maxDimension: number = DEFAULT_MAX_DIMENSION,
  quality: number = DEFAULT_JPEG_QUALITY,
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('請選擇圖片檔案（JPG、PNG、WebP 等）')
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await loadImageElement(objectUrl)
    const { width, height } = calculateScaledDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      maxDimension,
    )

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('瀏覽器無法建立 Canvas 繪圖環境')
    }

    // 填入白底，避免透明背景 PNG 轉成 JPEG 後出現黑底
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)

    const previewDataUrl = canvas.toDataURL('image/jpeg', quality)
    const commaIndex = previewDataUrl.indexOf(',')
    if (commaIndex === -1) {
      throw new Error('圖片編碼失敗，請再試一次')
    }
    const base64 = previewDataUrl.slice(commaIndex + 1)

    return {
      base64,
      mimeType: 'image/jpeg',
      previewDataUrl,
      width,
      height,
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
