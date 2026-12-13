import { lazy } from 'react'

export const CHUNK_RELOAD_STORAGE_KEY = 'vym_chunk_reload_at'
export const CHUNK_RELOAD_COOLDOWN_MS = 15_000

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /loading chunk [\w-]+ failed/i,
  /loading css chunk [\w-]+ failed/i,
  /unable to preload css/i,
  /chunkloaderror/i,
]

let suppressPreloadReloadCount = 0

export function isChunkLoadError(error) {
  if (!error) return false
  const name = typeof error?.name === 'string' ? error.name : ''
  const message =
    typeof error === 'string'
      ? error
      : typeof error?.message === 'string'
        ? error.message
        : ''
  const combined = `${name} ${message}`.trim()
  if (!combined) return false
  return CHUNK_ERROR_PATTERNS.some(pattern => pattern.test(combined))
}

export function canReloadForChunkError(now = Date.now(), storage = globalThis.sessionStorage) {
  if (!storage) return true
  try {
    const raw = storage.getItem(CHUNK_RELOAD_STORAGE_KEY)
    if (!raw) return true
    const lastReload = Number(raw)
    if (!Number.isFinite(lastReload)) return true
    return now - lastReload > CHUNK_RELOAD_COOLDOWN_MS
  } catch {
    return true
  }
}

export function reloadOnceForChunkError({
  now = Date.now(),
  storage = globalThis.sessionStorage,
  reload = () => window.location.reload(),
} = {}) {
  if (!canReloadForChunkError(now, storage)) {
    return false
  }
  try {
    storage?.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now))
  } catch {
    // Ignorar errores de almacenamiento (modo privado / cuota)
  }
  reload()
  return true
}

export async function forceCleanReload({
  storage = globalThis.sessionStorage,
  reload = () => window.location.reload(),
} = {}) {
  try {
    storage?.removeItem(CHUNK_RELOAD_STORAGE_KEY)
  } catch {
    // Ignorar errores de almacenamiento
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.getRegistrations) {
      const registrations = await navigator.serviceWorker.getRegistrations()
      await Promise.race([
        Promise.all(registrations.map(reg => reg.update().catch(() => {}))),
        new Promise(resolve => setTimeout(resolve, 600)),
      ])
    }
  } catch {
    // Continuar con la recarga incluso si falla la actualización del SW
  }

  reload()
}

export function runWithoutPreloadReload(fn) {
  suppressPreloadReloadCount += 1
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      suppressPreloadReloadCount = Math.max(0, suppressPreloadReloadCount - 1)
    })
}

export function setupChunkErrorRecovery() {
  if (typeof window === 'undefined') return () => {}

  const handlePreloadError = event => {
    if (suppressPreloadReloadCount > 0) {
      event.preventDefault()
      return
    }
    if (reloadOnceForChunkError()) {
      event.preventDefault()
    }
  }

  window.addEventListener('vite:preloadError', handlePreloadError)
  return () => {
    window.removeEventListener('vite:preloadError', handlePreloadError)
  }
}

export function lazyWithRetry(importer) {
  return lazy(() =>
    importer().catch(error => {
      if (isChunkLoadError(error) && reloadOnceForChunkError()) {
        // Mantener el fallback de Suspense mientras el navegador recarga la nueva versión
        return new Promise(() => {})
      }
      throw error
    })
  )
}
