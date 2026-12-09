/* global process, Buffer */
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const publicDir = path.resolve(__dirname, '../public')

async function loadSharp() {
  try {
    const mod = await import('sharp')
    return mod.default || mod
  } catch {
    // Fallback cuando se ejecuta vía `pnpm dlx --package=sharp node scripts/generate-icons.js`
    const pathEntries = (process.env.PATH || '').split(path.delimiter).filter(Boolean)
    for (const entry of pathEntries) {
      const candidate = path.resolve(entry, '..', 'sharp', 'package.json')
      if (fs.existsSync(candidate)) {
        const req = createRequire(candidate)
        const mod = req(path.dirname(candidate))
        return mod.default || mod
      }
    }
    throw new Error(
      'No se encontró "sharp". Ejecuta: pnpm dlx --package=sharp node scripts/generate-icons.js'
    )
  }
}

const EMBLEM_PATHS = `
  <path d="M10 18C10 15.8 11.8 14 14 14H22C26.4 14 30 17.6 30 22V50C30 46.7 27.3 44 24 44H14C11.8 44 10 42.2 10 40V18Z" fill="#34D399" fill-opacity="0.16" stroke="#34D399" stroke-width="3.2" stroke-linejoin="round"/>
  <path d="M54 18C54 15.8 52.2 14 50 14H42C37.6 14 34 17.6 34 22V50C34 46.7 36.7 44 40 44H50C52.2 44 54 42.2 54 40V18Z" fill="#34D399" fill-opacity="0.16" stroke="#34D399" stroke-width="3.2" stroke-linejoin="round"/>
  <rect x="15.3" y="22.3" width="9.5" height="2.6" rx="1.3" fill="#34D399" fill-opacity="0.44"/>
  <rect x="15.3" y="27.7" width="6.8" height="2.6" rx="1.3" fill="#34D399" fill-opacity="0.26"/>
  <rect x="38.5" y="22.3" width="9.5" height="2.6" rx="1.3" fill="#2DD4BF"/>
  <rect x="38.5" y="27.7" width="10.2" height="2.6" rx="1.3" fill="#FBBF24"/>
  <rect x="38.5" y="33.1" width="7.2" height="2.6" rx="1.3" fill="#FB7185"/>
  <path d="M32 7L36.5 13L32 19L27.5 13L32 7Z" fill="#FBBF24"/>
  <path d="M22 54H42" stroke="#34D399" stroke-width="3.2" stroke-linecap="round"/>
`

function buildIconSvg({ rounded = false, scale = 6, translateX = 64, translateY = 68 } = {}) {
  const rx = rounded ? 112 : 0
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" fill="none">
  <defs>
    <radialGradient id="vymBgGlow" cx="50%" cy="28%" r="72%">
      <stop offset="0%" stop-color="#1D4433" />
      <stop offset="65%" stop-color="#142B21" />
      <stop offset="100%" stop-color="#0E1F18" />
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="${rx}" fill="url(#vymBgGlow)" />
  ${
    rounded
      ? '<rect x="6" y="6" width="500" height="500" rx="106" stroke="#34D399" stroke-opacity="0.24" stroke-width="4" />'
      : ''
  }
  <g transform="translate(${translateX}, ${translateY}) scale(${scale})">
    ${EMBLEM_PATHS}
  </g>
</svg>`
}

// Favicon SVG con esquinas redondeadas para pestañas de navegador
const faviconSvg = buildIconSvg({ rounded: true, scale: 6.2, translateX: 57.6, translateY: 62 })

// Íconos PWA estándar y Apple Touch (fondo completo sin transparencia en esquinas)
const fullBleedSvg = buildIconSvg({ rounded: false, scale: 5.9, translateX: 67.2, translateY: 70 })

// Íconos Maskable (emblema centrado dentro de la zona segura del 80%)
const maskableSvg = buildIconSvg({ rounded: false, scale: 4.8, translateX: 102.4, translateY: 106 })

async function generateIcons() {
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true })
  }

  // 1. Write favicon.svg
  fs.writeFileSync(path.join(publicDir, 'favicon.svg'), faviconSvg)
  console.log('✓ favicon.svg saved')

  const sharp = await loadSharp()
  const fullBleedBuffer = Buffer.from(fullBleedSvg)
  const maskableBuffer = Buffer.from(maskableSvg)

  // 2. Generate standard PNG sizes
  await sharp(fullBleedBuffer)
    .resize(192, 192)
    .png()
    .toFile(path.join(publicDir, 'pwa-192x192.png'))
  console.log('✓ pwa-192x192.png generated')

  await sharp(fullBleedBuffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(publicDir, 'pwa-512x512.png'))
  console.log('✓ pwa-512x512.png generated')

  await sharp(fullBleedBuffer)
    .resize(180, 180)
    .png()
    .toFile(path.join(publicDir, 'apple-touch-icon.png'))
  console.log('✓ apple-touch-icon.png generated')

  // 3. Maskable icons (solid background with safe zone padding)
  await sharp(maskableBuffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(publicDir, 'pwa-maskable-512x512.png'))
  console.log('✓ pwa-maskable-512x512.png generated')

  await sharp(maskableBuffer)
    .resize(192, 192)
    .png()
    .toFile(path.join(publicDir, 'pwa-maskable-192x192.png'))
  console.log('✓ pwa-maskable-192x192.png generated')
}

generateIcons().catch((err) => {
  console.error(err)
  process.exit(1)
})
