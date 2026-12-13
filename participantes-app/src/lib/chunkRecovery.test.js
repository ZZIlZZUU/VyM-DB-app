import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  isChunkLoadError,
  canReloadForChunkError,
  reloadOnceForChunkError,
  CHUNK_RELOAD_STORAGE_KEY,
  CHUNK_RELOAD_COOLDOWN_MS,
} from './chunkRecovery'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  }
}

describe('chunkRecovery', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('detecta errores de módulos dinámicos de Vite/Chromium/Safari/Firefox', () => {
    expect(
      isChunkLoadError(
        new TypeError(
          'Failed to fetch dynamically imported module: https://vy-m-db-app-flame.vercel.app/assets/Usuarios-Bkcv1WkO.js'
        )
      )
    ).toBe(true)
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true)
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/S140Vista.css'))).toBe(
      true
    )

    const chunkErr = new Error('Loading chunk 42 failed.')
    chunkErr.name = 'ChunkLoadError'
    expect(isChunkLoadError(chunkErr)).toBe(true)
  })

  it('ignora errores regulares de lógica o red ajenos a chunks', () => {
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false)
    expect(isChunkLoadError(new Error('Supabase network error'))).toBe(false)
    expect(isChunkLoadError(null)).toBe(false)
  })

  it('permite una sola recarga dentro de la ventana de enfriamiento y vuelve a permitirla después', () => {
    const storage = createMemoryStorage()
    const reload = vi.fn()
    const t0 = 1_700_000_000_000

    expect(canReloadForChunkError(t0, storage)).toBe(true)
    expect(reloadOnceForChunkError({ now: t0, storage, reload })).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(storage.getItem(CHUNK_RELOAD_STORAGE_KEY)).toBe(String(t0))

    // Segundo intento inmediato bloqueado para evitar bucles infinitos
    expect(reloadOnceForChunkError({ now: t0 + 3000, storage, reload })).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)

    // Tras superar el cooldown, permite recargar ante un nuevo despliegue
    expect(
      reloadOnceForChunkError({ now: t0 + CHUNK_RELOAD_COOLDOWN_MS + 1, storage, reload })
    ).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })
})
