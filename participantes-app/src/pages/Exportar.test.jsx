import { describe, it, expect, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import Exportar from './Exportar'

vi.mock('../core/queries/useAppQueries', () => ({
  fetchPersonasList: vi.fn().mockResolvedValue([]),
  fetchParticipacionesList: vi.fn().mockResolvedValue([]),
  useParticipacionesQuery: () => ({
    data: [
      { id: 1, clave: 'M-001', fecha: '2025-04-10', mes: 'Abril', tipo: 'T' },
      { id: 2, clave: 'A-001', fecha: '2026-02-05', mes: 'Febrero', tipo: 'P' },
    ],
  }),
}))

vi.mock('../hooks/useConfiguracion', () => ({
  useConfiguracion: () => ({
    config: {
      anioEnCurso: '2026',
    },
  }),
}))

vi.mock('../lib/backups', () => ({
  guardarBackupEnStorage: vi.fn(),
  obtenerBackupsDisponibles: vi.fn().mockResolvedValue([]),
  descargarBackupStorage: vi.fn(),
  eliminarBackupStorage: vi.fn(),
}))

describe('Exportar — sección Vista Cruzada', () => {
  it('renderiza la tarjeta de Vista Cruzada con selector de año y opciones de alcance', () => {
    const html = renderToString(<Exportar />)

    expect(html).toContain('Vista Cruzada (Matriz Anual)')
    expect(html).toContain('CSV UTF-8 · Sin colores')
    expect(html).toContain('Año de la matriz:')
    expect(html).toContain('aria-label="Año de la vista cruzada"')
    expect(html).toContain('2026')
    expect(html).toContain('Ambos (Separados)')
    expect(html).toContain('Matriculados, fila en blanco y debajo SM / Ancianos')
    expect(html).toContain('Descargar ambos')
    expect(html).toContain('Solo Matriculados')
    expect(html).toContain('Solo SM / Ancianos')
  })
})
