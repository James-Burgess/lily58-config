// layout.mjs — Corne (crkbd) 3x6_3 key positions, in "u" units (1u = key width).

const STAGGER = [0, 0.15, 0.3, 0.45, 0.4, 0.25] // pinky→index, downward
const GAP = 2.4 // gap between the two halves

// 42 keys in LAYOUT_split_3x6_3 order.
// Main grid = indices 0..35 (3 rows × 6 cols × 2 halves), thumbs = 36..41.
// Each item: { x, y, half } with half 0 = left, 1 = right.
export function positions() {
  const keys = []
  for (let i = 0; i < 36; i++) {
    const row = Math.floor(i / 12)
    const w = i % 12
    const half = w < 6 ? 0 : 1
    const col = w < 6 ? w : w - 6
    const st = half === 0 ? STAGGER[col] : STAGGER[5 - col]
    const x = half === 0 ? col : col + 6 + GAP
    keys.push({ x, y: row + st, half })
  }

  const thumbY = 3.35
  const rightX = 6 + GAP
  const thumbs = [
    // left outer → inner
    { x: 2.4, y: thumbY + 0.15, half: 0 },
    { x: 3.5, y: thumbY + 0.05, half: 0 },
    { x: 4.5, y: thumbY, half: 0 },
    // right inner → outer
    { x: rightX + 0.5, y: thumbY, half: 1 },
    { x: rightX + 1.6, y: thumbY + 0.05, half: 1 },
    { x: rightX + 2.7, y: thumbY + 0.15, half: 1 },
  ]
  for (const t of thumbs) keys.push(t)
  return keys
}

// Pixel rects ({x, y, w, h}) on the same 48px grid the Lily58 board uses, so
// both editors render keycaps through /shared/shell.mjs identically.
export const PITCH = 48
export const KEY = 44
export function pixelPositions() {
  return positions().map((p) => ({ x: p.x * PITCH, y: p.y * PITCH, w: KEY, h: KEY }))
}
