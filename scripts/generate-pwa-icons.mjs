// Generates PWA icons in public/ from the brand glyph in public/icon.svg.
// The source SVG relies on prefers-color-scheme CSS, which rasterizers ignore,
// so the fills are hardcoded here. Run: node scripts/generate-pwa-icons.mjs
import { fileURLToPath } from "node:url"
import path from "node:path"
import sharp from "sharp"

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public")

const BG = "#0a0a0c"
const FG = "#ffffff"

const GLYPH = `
  <path fill="${FG}" d="M101.141 53H136.632C151.023 53 162.689 64.6662 162.689 79.0573V112.904H148.112V79.0573C148.112 78.7105 148.098 78.3662 148.072 78.0251L112.581 112.898C112.701 112.902 112.821 112.904 112.941 112.904H148.112V126.672H112.941C98.5504 126.672 86.5638 114.891 86.5638 100.5V66.7434H101.141V100.5C101.141 101.15 101.191 101.792 101.289 102.422L137.56 66.7816C137.255 66.7563 136.945 66.7434 136.632 66.7434H101.141V53Z" />
  <path fill="${FG}" d="M65.2926 124.136L14 66.7372H34.6355L64.7495 100.436V66.7372H80.1365V118.47C80.1365 126.278 70.4953 129.958 65.2926 124.136Z" />
`

// Standard icon keeps the rounded tile; maskable is full-bleed with the glyph
// shrunk into the ~80% safe zone so launcher masks do not clip it.
function iconSvg({ maskable }) {
  const scale = maskable ? 0.68 : 0.95
  const corner = maskable ? "" : 'rx="37"'
  return `<svg width="180" height="180" viewBox="0 0 180 180" xmlns="http://www.w3.org/2000/svg">
    <rect width="180" height="180" ${corner} fill="${BG}" />
    <g transform="translate(90 90) scale(${scale}) translate(-90 -90)">${GLYPH}</g>
  </svg>`
}

const targets = [
  { file: "icon-192.png", size: 192, maskable: false },
  { file: "icon-512.png", size: 512, maskable: false },
  { file: "icon-maskable-192.png", size: 192, maskable: true },
  { file: "icon-maskable-512.png", size: 512, maskable: true },
]

for (const { file, size, maskable } of targets) {
  const svg = Buffer.from(iconSvg({ maskable }))
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(path.join(publicDir, file))
  console.log(`wrote public/${file}`)
}
