import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')

function crc32(buf) {
  if (!crc32.table) {
    const t = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      t[n] = c >>> 0
    }
    crc32.table = t
  }
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) crc = crc32.table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1)
  }
  const idat = deflateSync(raw, { level: 9 })
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))])
}

function createCanvas(w, h) {
  return { w, h, data: new Uint8Array(w * h * 4) }
}

function setPx(cv, x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= cv.w || y >= cv.h) return
  const i = (y * cv.w + x) * 4
  if (a === 255) {
    cv.data[i] = r
    cv.data[i + 1] = g
    cv.data[i + 2] = b
    cv.data[i + 3] = a
    return
  }
  const sa = a / 255
  cv.data[i] = Math.round(r * sa + cv.data[i] * (1 - sa))
  cv.data[i + 1] = Math.round(g * sa + cv.data[i + 1] * (1 - sa))
  cv.data[i + 2] = Math.round(b * sa + cv.data[i + 2] * (1 - sa))
  cv.data[i + 3] = Math.max(cv.data[i + 3], a)
}

const PALETTE = {
  '.': null,
  D: [154, 52, 18], // dark outline
  O: [245, 158, 11], // orange fur
  L: [251, 191, 36], // light fur
  P: [251, 113, 133], // pink
  K: [28, 25, 23], // eyes
  W: [255, 247, 237] // white muzzle
}

const CAT = [
  '................',
  '.DD..........DD.',
  '.DOD........DOD.',
  '.DOPD......DPOD.',
  '.DOOPDDDDDDOOPD.',
  '.DOOOOOOOOOOOOD.',
  '.DOLOOOOOOOOLOD.',
  '.DOLKKOOOOKKLOD.',
  '.DOLKKOOOOKKLOD.',
  '.DOOOOOPPOOOOOD.',
  '.DOOOOOPPOOOOOD.',
  '.DOOOOLOOOLOOOD.',
  '.DOOWWWWWWWWWOD.',
  '..DOWWWWWWWWOD..',
  '...DDDDDDDDDD...',
  '................'
]

for (const row of CAT) {
  if (row.length !== 16) throw new Error(`bad cat row length ${row.length}: ${row}`)
}

function drawCat(cv, cell, offX, offY) {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const col = PALETTE[CAT[y][x]]
      if (!col) continue
      for (let dy = 0; dy < cell; dy++) {
        for (let dx = 0; dx < cell; dx++) {
          setPx(cv, offX + x * cell + dx, offY + y * cell + dy, col[0], col[1], col[2])
        }
      }
    }
  }
}

function roundedRect(cv, x0, y0, w, h, radius, topColor, bottomColor) {
  for (let y = y0; y < y0 + h; y++) {
    const ty = (y - y0) / (h - 1)
    const r = Math.round(topColor[0] + (bottomColor[0] - topColor[0]) * ty)
    const g = Math.round(topColor[1] + (bottomColor[1] - topColor[1]) * ty)
    const b = Math.round(topColor[2] + (bottomColor[2] - topColor[2]) * ty)
    for (let x = x0; x < x0 + w; x++) {
      const cx = Math.min(Math.max(x - x0, radius), w - 1 - radius)
      const cy = Math.min(Math.max(y - y0, radius), h - 1 - radius)
      const dx = x - x0 - cx
      const dy = y - y0 - cy
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d <= radius + 0.5) setPx(cv, x, y, r, g, b)
    }
  }
}

function encodeIco(pngBuf, size) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  const entry = Buffer.alloc(16)
  entry[0] = size >= 256 ? 0 : size
  entry[1] = size >= 256 ? 0 : size
  entry[2] = 0
  entry[3] = 0
  entry.writeUInt16LE(1, 4)
  entry.writeUInt16LE(32, 6)
  entry.writeUInt32LE(pngBuf.length, 8)
  entry.writeUInt32LE(22, 12)
  return Buffer.concat([header, entry, pngBuf])
}

mkdirSync(join(root, 'resources'), { recursive: true })
mkdirSync(join(root, 'build'), { recursive: true })

const tray = createCanvas(32, 32)
drawCat(tray, 2, 0, 0)
writeFileSync(join(root, 'resources', 'tray.png'), encodePng(32, 32, tray.data))

const icon = createCanvas(256, 256)
roundedRect(icon, 8, 8, 240, 240, 52, [251, 146, 60], [217, 119, 6])
drawCat(icon, 12, 32, 38)
const iconPng = encodePng(256, 256, icon.data)
writeFileSync(join(root, 'resources', 'icon.png'), iconPng)
writeFileSync(join(root, 'build', 'icon.png'), iconPng)
writeFileSync(join(root, 'build', 'icon.ico'), encodeIco(iconPng, 256))

console.log('icons written: resources/tray.png, resources/icon.png, build/icon.png, build/icon.ico')
