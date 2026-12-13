// 產生 PWA / iOS 圖示（純 Node，無外部相依）
// 用法：node scripts/generate-icons.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')

const BG = [16, 185, 129] // emerald-500 #10b981
const FG = [255, 255, 255]

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

/** 判斷 (x, y)（0~1 座標）是否落在白色雷達圖形上 */
function isForeground(x, y) {
  const dx = x - 0.5
  const dy = y - 0.5
  const r = Math.sqrt(dx * dx + dy * dy)
  const ring = r >= 0.2 && r <= 0.27 // 外圈
  const dot = r <= 0.075 // 中心點
  return ring || dot
}

function renderPng(size) {
  const SS = 4 // 超取樣抗鋸齒
  const rowLen = size * 3 + 1
  const raw = Buffer.alloc(rowLen * size)

  for (let py = 0; py < size; py++) {
    raw[py * rowLen] = 0 // filter: none
    for (let px = 0; px < size; px++) {
      let hits = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          if (isForeground((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size)) hits++
        }
      }
      const a = hits / (SS * SS)
      const o = py * rowLen + 1 + px * 3
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(BG[i] * (1 - a) + FG[i] * a)
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // color type: RGB（不透明，iOS 圖示不可透明）
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const targets = [
  ['pwa-192x192.png', 192],
  ['pwa-512x512.png', 512],
  ['apple-touch-icon.png', 180],
]

for (const [name, size] of targets) {
  writeFileSync(join(publicDir, name), renderPng(size))
  console.log(`已產生 public/${name}（${size}x${size}）`)
}
