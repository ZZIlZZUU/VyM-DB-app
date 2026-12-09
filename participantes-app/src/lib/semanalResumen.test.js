import { describe, it, expect } from 'vitest'
import {
  generarResumenTextoSemana,
  agruparGridEnSemanas,
  clasificarEventosAgenda,
} from './semanalResumen'

const CONFIG_BASE = {
  nombreCongregacion: 'Congregación Norte',
  diaReunionEntreSemana: 'Martes',
  horaReunionEntreSemana: '19:30',
  diaReunionFinSemana: 'Sábado',
  horaReunionFinSemana: '18:00',
}

const PERSONAS = [
  { clave: 'A-001', nombre: 'Carlos Pérez', lista: 'Anc/SM', sexo: 'M', activo: true },
  { clave: 'A-002', nombre: 'Luis Gómez', lista: 'Anc/SM', sexo: 'M', activo: true },
  { clave: 'M-001', nombre: 'Ana Ruiz', lista: 'Mat', sexo: 'F', activo: true },
  { clave: 'M-002', nombre: 'Marta Díaz', lista: 'Mat', sexo: 'F', activo: true },
]

const SEMANA = {
  id: 'sem-1',
  fecha_inicio: '2026-11-23',
  fecha_fin: '2026-11-29',
  capitulo_biblico: 'ISAÍAS 1-3',
  cancion_apertura: 12,
  cancion_vc: 45,
  cancion_cierre: 88,
  estado_revision: 'verificada',
}

const PARTES = [
  { id: 'p-1', semana_id: 'sem-1', seccion: 'APERTURA', tipo_asignacion: 'P', numero_parte: 0, titulo: 'Presidente' },
  { id: 'p-2', semana_id: 'sem-1', seccion: 'APERTURA', tipo_asignacion: 'ORACION', numero_parte: 0, titulo: 'Oración' },
  { id: 'p-3', semana_id: 'sem-1', seccion: 'TB', tipo_asignacion: 'TB', numero_parte: 1, titulo: 'Tesoros', duracion_min: 10 },
  { id: 'p-4', semana_id: 'sem-1', seccion: 'SMT', tipo_asignacion: 'SMT_EST', numero_parte: 4, titulo: 'Empiece conversaciones', duracion_min: 3, requiere_ayudante: true },
  { id: 'p-5', semana_id: 'sem-1', seccion: 'VC', tipo_asignacion: 'EBC_CON', numero_parte: 6, titulo: 'Estudio bíblico', duracion_min: 30 },
  { id: 'p-6', semana_id: 'sem-1', seccion: 'VC', tipo_asignacion: 'LEBC', numero_parte: 6, titulo: 'Lector EBC' },
  { id: 'p-7', semana_id: 'sem-1', seccion: 'CIERRE', tipo_asignacion: 'ORACION_C', numero_parte: 7, titulo: 'Oración final' },
]

const ASIGNACIONES = [
  { id: 'a-1', parte_id: 'p-1', rol: 'principal', clave: 'A-001', confirmado: true },
  { id: 'a-2', parte_id: 'p-3', rol: 'principal', clave: 'A-002', confirmado: true },
  { id: 'a-3', parte_id: 'p-4', rol: 'principal', clave: 'M-001', confirmado: true },
  { id: 'a-4', parte_id: 'p-4', rol: 'ayudante', clave: 'M-002', confirmado: true },
  { id: 'a-5', parte_id: 'p-5', rol: 'principal', clave: 'A-001', confirmado: true },
  { id: 'a-6', parte_id: 'p-7', rol: 'principal', clave: 'A-002', confirmado: true },
]

describe('generarResumenTextoSemana', () => {
  it('genera resumen completo con horarios, ayudante y oración propagada del presidente', () => {
    const txt = generarResumenTextoSemana({
      semana: SEMANA,
      partes: PARTES,
      asignaciones: ASIGNACIONES,
      personas: PERSONAS,
      eventos: [],
      config: CONFIG_BASE,
    })

    expect(txt).toContain('*Congregación Norte* — Programa semanal')
    expect(txt).toContain('23 - 29 de Noviembre')
    expect(txt).toContain('ISAÍAS 1-3')
    expect(txt).toContain('Canciones: Apertura 12 · Vida Cristiana 45 · Cierre 88')
    expect(txt).toContain('Empiece conversaciones (3 min): Ana Ruiz / Marta Díaz')
    expect(txt).toContain('Oración: Carlos Pérez')
  })

  it('adapta EBC, omite LEBC y asigna oración final al visitante en Visita SC', () => {
    const eventos = [
      {
        id: 'ev-sc',
        semana_id: 'sem-1',
        tipo_evento: 'visita_sc',
        titulo_evento: 'Visita SC',
        nombre_visitante: 'Hno. Roberto Silva',
        oracion_visitante: true,
        fecha_original: '2026-11-24',
        fecha_efectiva: '2026-11-24',
      },
    ]

    const txt = generarResumenTextoSemana({
      semana: SEMANA,
      partes: PARTES,
      asignaciones: ASIGNACIONES,
      personas: PERSONAS,
      eventos,
      config: CONFIG_BASE,
    })

    expect(txt).toContain('Hno. Roberto Silva (Visitante)')
    expect(txt).toContain('Discurso de servicio (30 min): Hno. Roberto Silva (Visitante)')
    expect(txt).not.toContain('Lector EBC')
  })

  it('muestra aviso de cancelación cuando hay Asamblea Regional', () => {
    const eventos = [
      {
        id: 'ev-ar',
        tipo_evento: 'asamblea_regional',
        titulo_evento: 'Asamblea Regional 2026',
        fecha_original: '2026-11-27',
        fecha_efectiva: '2026-11-27',
        descripcion: 'Estadio Central',
      },
    ]

    const txt = generarResumenTextoSemana({
      semana: SEMANA,
      partes: PARTES,
      asignaciones: ASIGNACIONES,
      personas: PERSONAS,
      eventos,
      config: CONFIG_BASE,
    })

    expect(txt).toContain('*Asamblea Regional 2026*')
    expect(txt).toContain('Estadio Central')
    expect(txt).not.toContain('Empiece conversaciones')
  })

  it('muestra aviso de cancelación cuando hay Asamblea de Circuito en fin de semana', () => {
    const eventos = [
      {
        id: 'ev-ac',
        tipo_evento: 'asamblea_circuito',
        titulo_evento: 'Asamblea de Circuito 2026',
        fecha_original: '2026-11-28', // Sábado
        fecha_efectiva: '2026-11-28',
        afecta_reunion: 'fin_semana',
        descripcion: 'Salón de Asambleas',
      },
    ]

    const txt = generarResumenTextoSemana({
      semana: SEMANA,
      partes: PARTES,
      asignaciones: ASIGNACIONES,
      personas: PERSONAS,
      eventos,
      config: CONFIG_BASE,
    })

    expect(txt).toContain('*Asamblea de Circuito 2026*')
    expect(txt).toContain('Salón de Asambleas')
    expect(txt).not.toContain('Empiece conversaciones')
  })

  it('incluye nota de desplazamiento cuando la reunión se mueve de fecha/hora', () => {
    const eventos = [
      {
        id: 'ev-desp',
        semana_id: 'sem-1',
        tipo_evento: 'reunion_desplazada',
        titulo_evento: 'Cambio por mantenimiento',
        fecha_original: '2026-11-24',
        fecha_efectiva: '2026-11-25',
        hora_efectiva: '20:00',
      },
    ]

    const txt = generarResumenTextoSemana({
      semana: SEMANA,
      partes: PARTES,
      asignaciones: ASIGNACIONES,
      personas: PERSONAS,
      eventos,
      config: CONFIG_BASE,
    })

    expect(txt).toContain('Reunión desplazada al 25 nov 2026 a las 20:00 hrs')
  })
})

describe('agruparGridEnSemanas', () => {
  it('agrupa días en semanas Lunes-Domingo y vincula semanas oficiales y rango cruzado de meses', () => {
    const diasGrid = [
      '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29',
      '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
    ].map(iso => ({ iso, numero: Number(iso.slice(8, 10)), esMesActual: true }))

    const filas = agruparGridEnSemanas({
      diasGrid,
      semanas: [SEMANA],
      semanasUnificadas: [SEMANA],
      eventos: [],
      partes: PARTES,
      asignaciones: ASIGNACIONES,
      historial: [],
      config: CONFIG_BASE,
      personas: PERSONAS,
      hoyIso: '2026-11-25',
    })

    expect(filas).toHaveLength(2)
    expect(filas[0].rangoCorto).toBe('23–29 nov')
    expect(filas[0].tieneEpub).toBe(true)
    expect(filas[0].semanaPrograma?.id).toBe('sem-1')
    expect(filas[0].esSemanaActual).toBe(true)
    expect(filas[0].estado?.estadoRevision).toBe('verificada')

    expect(filas[1].rangoCorto).toBe('30 nov–6 dic')
    expect(filas[1].tieneEpub).toBe(false)
    expect(filas[1].esSemanaActual).toBe(false)
  })
})

describe('clasificarEventosAgenda', () => {
  it('separa próximos, en curso (Asamblea Regional de 3 días) y pasados', () => {
    const eventos = [
      { id: '1', tipo_evento: 'reunion_cancelada', titulo_evento: 'Pasado', fecha_efectiva: '2026-11-10' },
      { id: '2', tipo_evento: 'asamblea_regional', titulo_evento: 'Regional En Curso', fecha_efectiva: '2026-11-27' },
      { id: '3', tipo_evento: 'visita_sc', titulo_evento: 'Visita Próxima', fecha_efectiva: '2026-12-08' },
    ]

    const { proximos, pasados } = clasificarEventosAgenda(eventos, '2026-11-29')
    expect(proximos).toHaveLength(2)
    expect(proximos[0].evt.id).toBe('2')
    expect(proximos[0].etiquetaRelativa).toBe('En curso')
    expect(proximos[1].evt.id).toBe('3')
    expect(proximos[1].etiquetaRelativa).toBe('En 9 días')
    expect(pasados).toHaveLength(1)
    expect(pasados[0].evt.id).toBe('1')
  })
})
