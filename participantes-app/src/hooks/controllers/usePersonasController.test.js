import { describe, it, expect } from 'vitest'
import {
  canChangeLista,
  resolveListaChange,
  getEstatusOpts,
  getNextClave,
} from './usePersonasController'

describe('usePersonasController — promoción y cambio de lista para varones', () => {
  it('permite cambiar lista al crear cualquier participante y al editar solo a varones', () => {
    expect(canChangeLista({ isEditing: false, sexo: 'F' })).toBe(true)
    expect(canChangeLista({ isEditing: false, sexo: 'M' })).toBe(true)
    expect(canChangeLista({ isEditing: true, sexo: 'M' })).toBe(true)
    expect(canChangeLista({ isEditing: true, sexo: 'F' })).toBe(false)
  })

  it('al promover un varón existente de Mat a Anc/SM selecciona Siervo Ministerial por defecto', () => {
    const prev = {
      lista: 'Mat',
      sexo: 'M',
      nombre: 'Carlos Pérez',
      estatus: 'Matriculado bautizado',
    }
    const next = resolveListaChange(prev, 'Anc/SM', { isEditing: true })
    expect(next).toEqual({
      lista: 'Anc/SM',
      sexo: 'M',
      nombre: 'Carlos Pérez',
      estatus: 'Siervo Ministerial',
    })
  })

  it('al mover un varón existente de Anc/SM a Mat selecciona Matriculado bautizado por defecto', () => {
    const prev = {
      lista: 'Anc/SM',
      sexo: 'M',
      nombre: 'Roberto Gómez',
      estatus: 'Anciano',
    }
    const next = resolveListaChange(prev, 'Mat', { isEditing: true })
    expect(next).toEqual({
      lista: 'Mat',
      sexo: 'M',
      nombre: 'Roberto Gómez',
      estatus: 'Matriculado bautizado',
    })
  })

  it('al crear nuevo participante y elegir Anc/SM fija sexo M y primer estatus válido (Anciano)', () => {
    const prev = { lista: 'Mat', sexo: 'F', nombre: '', estatus: 'Matriculada' }
    const next = resolveListaChange(prev, 'Anc/SM', { isEditing: false })
    expect(next.lista).toBe('Anc/SM')
    expect(next.sexo).toBe('M')
    expect(next.estatus).toBe('Anciano')
  })

  it('mantiene coherentes las opciones de estatus y el generador de claves', () => {
    expect(getEstatusOpts('Mat', 'F')).toEqual(['Matriculada', 'Matriculada bautizada'])
    expect(getEstatusOpts('Mat', 'M')).toEqual(['Matriculado', 'Matriculado bautizado'])
    expect(getEstatusOpts('Anc/SM', 'M')).toEqual(['Anciano', 'Siervo Ministerial'])
    expect(getEstatusOpts('Anc/SM', 'F')).toEqual([])

    const personas = [
      { clave: 'M-001', lista: 'Anc/SM' }, // varón promovido conservando su clave
      { clave: 'M-014', lista: 'Mat' },
      { clave: 'A-007', lista: 'Anc/SM' },
    ]
    expect(getNextClave(personas, 'Mat')).toBe('M-015')
    expect(getNextClave(personas, 'Anc/SM')).toBe('A-008')
  })
})
