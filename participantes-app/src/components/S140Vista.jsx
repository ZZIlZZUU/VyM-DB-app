// src/components/S140Vista.jsx — Vista HTML nativa del formulario S-140 para impresión y PDF
import React from 'react'
import '../styles/s140-print.css'
import { TesorosIcon, SmtIcon, NvcIcon } from './S140SectionIcons'
import { formatearFechaReunionMartes, formatearCapituloBiblico } from '../lib/generarS140'
import { abreviarNombre, formatearParParticipantes } from '../lib/nombres'
import { obtenerHorariosS140, formatHora12 } from '../lib/horarios'
import {
  normalizarPlantillaS140,
  resolverColoresPlantilla,
  resolverSemanasPorPagina,
} from '../lib/s140PlantillaConfig'

/**
 * Obtiene el día exacto de la reunión (Martes por defecto o fecha_efectiva si fue desplazada)
 * junto con los capítulos bíblicos de la semana.
 */
function obtenerEncabezadoSemana(semana) {
  const fechaReunion =
    semana.fecha_reunion ||
    (semana.fecha_inicio
      ? formatearFechaReunionMartes(
          semana.fecha_inicio,
          semana.esDesplazada ? semana.fecha_efectiva : null
        )
      : '')

  const capitulo = formatearCapituloBiblico(semana.capitulo_biblico)

  if (fechaReunion) {
    return { fechaTexto: fechaReunion, capituloTexto: capitulo }
  }

  // Fallback si solo viene semana.fecha
  if (semana.fecha) {
    const partes = String(semana.fecha).split(/—| al | - | – /)
    if (partes.length === 2) {
      const p0 = partes[0].trim().slice(0, 10)
      if (/^\d{4}-\d{2}-\d{2}$/.test(p0)) {
        return {
          fechaTexto: formatearFechaReunionMartes(p0),
          capituloTexto: capitulo,
        }
      }
    }
    return { fechaTexto: String(semana.fecha), capituloTexto: capitulo }
  }

  return { fechaTexto: '', capituloTexto: capitulo }
}

function formatearParticipante(nombre, abreviar = true) {
  if (!nombre) return ''
  return abreviar ? abreviarNombre(nombre, 26) : String(nombre).trim()
}

function formatearPareja(p1, p2, abreviar = true) {
  if (abreviar) {
    return formatearParParticipantes(p1, p2, 28)
  }
  const n1 = String(p1 || '').trim()
  const n2 = String(p2 || '').trim()
  if (n1 && n2) return `${n1} / ${n2}`
  return n1 || n2 || ' / '
}

/**
 * Renderiza la referencia (densidad Media) o descripción completa (densidad Densa) de una parte.
 */
function DetalleParte({ densidad, referencia, descripcion }) {
  if (densidad === 'baja') return null

  if (densidad === 'media') {
    const texto = String(referencia || '').trim()
    if (!texto) return null
    return (
      <div className="s140-detalle-parte text-[10.5px] text-zinc-600 leading-snug mt-0.5 font-normal">
        {texto}
      </div>
    )
  }

  // densidad === 'densa'
  const fuente = String(descripcion || referencia || '').trim()
  if (!fuente) return null
  const lineas = fuente.split('\n').map(l => l.trim()).filter(Boolean)
  if (lineas.length === 0) return null

  return (
    <div className="s140-detalle-parte text-[10.5px] text-zinc-700 leading-snug mt-0.5 space-y-0.5 font-normal">
      {lineas.map((linea, i) => (
        <p key={i} className="m-0">
          {linea}
        </p>
      ))}
    </div>
  )
}

/**
 * Ilustración semanal extraída del EPUB en modo banner o miniatura lateral.
 */
function ImagenSemanaRow({ imagen, estilo = 'banner', colSpan = 4 }) {
  if (!imagen?.dataUrl) return null
  const pie = imagen.caption || imagen.alt || ''

  if (estilo === 'lateral') {
    return (
      <tr>
        <td colSpan={colSpan} className="pt-1 pb-1.5">
          <div className="s140-imagen-lateral flex items-center gap-3 p-1.5 rounded border border-zinc-200 bg-zinc-50/70">
            <img
              src={imagen.dataUrl}
              alt={imagen.alt || 'Ilustración de la semana'}
              className="w-32 h-20 object-cover rounded shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                Ilustración del programa
              </div>
              {pie ? (
                <p className="text-[11px] text-zinc-700 leading-snug mt-0.5 line-clamp-3">
                  {pie}
                </p>
              ) : (
                <p className="text-[10.5px] text-zinc-500 italic mt-0.5">
                  Guía de Actividades
                </p>
              )}
            </div>
          </div>
        </td>
      </tr>
    )
  }

  return (
    <tr>
      <td colSpan={colSpan} className="pt-1 pb-1.5">
        <figure className="s140-imagen-banner m-0">
          <img
            src={imagen.dataUrl}
            alt={imagen.alt || 'Ilustración de la semana'}
            className="w-full max-h-[115px] object-cover rounded border border-zinc-200"
          />
          {pie && (
            <figcaption className="text-[10px] text-zinc-600 italic mt-0.5 text-center leading-tight">
              {pie}
            </figcaption>
          )}
        </figure>
      </td>
    </tr>
  )
}

/**
 * Encabezado de página institucional (con Cambria para la congregación y doble borde inferior)
 */
function PageHeader({ nombreCongregacion }) {
  return (
    <div className="flex items-baseline justify-between s140-header-line pb-1.5 mb-3">
      <div className="text-left">
        <span className="s140-fuente-cuerpo text-[14pt] font-bold tracking-normal text-zinc-900">
          {nombreCongregacion || 'Congregación'}
        </span>
      </div>
      <div className="text-right">
        <span className="s140-fuente-titulo text-[16.5pt] font-bold tracking-normal text-zinc-950 whitespace-nowrap">
          Programa para la reunión de entre semana
        </span>
      </div>
    </div>
  )
}

/**
 * Bloque individual de una semana del formulario S-140 (4 columnas con horario o 3 sin horario)
 */
function SemanaBloque({ semana, config = null, plantilla = null }) {
  if (!semana) return null

  const tpl = normalizarPlantillaS140(plantilla || config?.s140Plantilla)
  const colores = resolverColoresPlantilla(tpl)
  const { mostrarHorarios, mostrarDuraciones, abreviarNombres, mostrarIconosSeccion, densidad } = tpl
  const colSpanTitulo = mostrarHorarios ? 2 : 1
  const colSpanCompleto = mostrarHorarios ? 4 : 3

  const { fechaTexto, capituloTexto } = obtenerEncabezadoSemana(semana)

  const colgroup = mostrarHorarios ? (
    <colgroup>
      <col style={{ width: '6.5%' }} />
      <col style={{ width: '43.5%' }} />
      <col style={{ width: '17%' }} />
      <col style={{ width: '33%' }} />
    </colgroup>
  ) : (
    <colgroup>
      <col style={{ width: '50%' }} />
      <col style={{ width: '17%' }} />
      <col style={{ width: '33%' }} />
    </colgroup>
  )

  // Si la semana es una asamblea o reunión cancelada, renderizar bloque de aviso oficial
  if (semana.esAsamblea || semana.esCancelada) {
    const esAsamb = semana.esAsamblea
    return (
      <div className="s140-semana-bloque text-zinc-950 text-[13px] sm:text-[13.5px] leading-snug select-text">
        <table className="w-full border-collapse table-fixed bg-white">
          {colgroup}
          <tbody>
            <tr>
              <td colSpan={colSpanCompleto} className="s140-fuente-serif py-[3px] font-bold text-[13px] sm:text-[13.5px] text-zinc-950 border-b border-zinc-200 pb-2">
                <span>{fechaTexto}</span>
                {capituloTexto && <span className="ml-5">{capituloTexto}</span>}
              </td>
            </tr>
            <tr>
              <td
                colSpan={colSpanCompleto}
                className={`py-8 px-4 text-center rounded-lg border my-2 ${
                  esAsamb
                    ? 'bg-purple-50/50 border-purple-200 text-purple-950'
                    : 'bg-zinc-50 border-zinc-200 text-zinc-700'
                }`}
              >
                <div className="text-[10.5px] font-bold uppercase tracking-widest text-zinc-500 mb-1">
                  {esAsamb ? 'Evento Especial — Sin reunión ordinaria de entre semana' : 'Aviso Oficial'}
                </div>
                <div className="text-[15px] sm:text-[16px] font-bold tracking-tight">
                  {semana.tb_titulo || (esAsamb ? 'ASAMBLEA DE CIRCUITO' : 'REUNIÓN CANCELADA')}
                </div>
                {semana.evento?.descripcion && (
                  <p className="text-xs text-zinc-600 mt-1 max-w-md mx-auto">
                    {semana.evento.descripcion}
                  </p>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    )
  }

  const horarios = obtenerHorariosS140(semana, config || '19:00')

  // Filtrar partes con contenido real
  const smtPartes = (semana.smt || []).filter(p => p && p.titulo && String(p.titulo).trim() !== '').slice(0, 4)
  const vcPartes = (semana.vc || []).filter(p => p && p.titulo && String(p.titulo).trim() !== '').slice(0, 2)

  // Numeración correlativa continua
  let numeroActual = 4
  const smtNumeradas = smtPartes.map(p => ({
    ...p,
    numero: numeroActual++,
  }))

  const vcNumeradas = vcPartes.map(p => ({
    ...p,
    numero: numeroActual++,
  }))

  const numeroEBC = numeroActual

  return (
    <div className="s140-semana-bloque text-zinc-950 text-[13px] sm:text-[13.5px] leading-snug select-text">
      <table className="w-full border-collapse table-fixed bg-white">
        {colgroup}
        <tbody>
          {/* ── FILA 1: FECHA Y PRESIDENTE ── */}
          <tr>
            <td colSpan={colSpanTitulo} className="s140-fuente-serif py-[2.5px] font-bold text-[13px] sm:text-[13.5px] text-zinc-950">
              <span className="align-middle">{fechaTexto}</span>
              {capituloTexto && (
                <span className="ml-5 align-middle">{capituloTexto}</span>
              )}
              {semana.esDesplazada && semana.fecha_efectiva && (
                <span className="ml-2 inline-block px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-900 border border-amber-300 print:border-zinc-400 print:bg-zinc-100 print:text-zinc-900 align-middle">
                  Reunión desplazada
                </span>
              )}
            </td>
            <td className="py-[2.5px]">
              <div className="text-right font-bold text-[10.5px] text-zinc-600">
                Presidente:
              </div>
            </td>
            <td className="s140-fuente-serif py-[2.5px] text-left font-normal text-[13px] sm:text-[13.5px] text-zinc-950 pl-2">
              {formatearParticipante(semana.presidente, abreviarNombres)}
            </td>
          </tr>

          {/* ── ILUSTRACIÓN SEMANAL EPUB (si está habilitada) ── */}
          {tpl.mostrarImagenesEpub && semana.imagen?.dataUrl && (
            <ImagenSemanaRow
              imagen={semana.imagen}
              estilo={tpl.estiloImagenEpub}
              colSpan={colSpanCompleto}
            />
          )}

          {/* ── APERTURA: CANCIÓN Y PALABRAS DE INTRODUCCIÓN ── */}
          <tr>
            {mostrarHorarios && (
              <td className="py-[2.5px] text-left font-bold text-[11.5px] text-zinc-700">
                {horarios.apertura.cancion}
              </td>
            )}
            <td className="py-[2.5px] text-zinc-950 text-[13px] sm:text-[13.5px]">
              <span className="inline-block mr-1.5 text-[9px] leading-none select-none" style={{ color: colores.tb }}>●</span>
              <span className="font-bold">Canción {semana.can_ap || ''}</span>
            </td>
            <td className="py-[2.5px]">
              <div className="text-right font-bold text-[10.5px] text-zinc-600">
                Oración:
              </div>
            </td>
            <td className="s140-fuente-serif py-[2.5px] text-left font-normal text-[13px] sm:text-[13.5px] text-zinc-950 pl-2">
              {formatearParticipante(semana.oracion_ap, abreviarNombres)}
            </td>
          </tr>

          <tr>
            {mostrarHorarios && (
              <td className="py-[2.5px] text-left font-bold text-[11.5px] text-zinc-700">
                {horarios.apertura.intro}
              </td>
            )}
            <td className="py-[2.5px] text-zinc-950 text-[13px] sm:text-[13.5px]">
              <span className="inline-block mr-1.5 text-[9px] leading-none select-none" style={{ color: colores.tb }}>●</span>
              <span>
                Palabras de introducción{mostrarDuraciones ? ' (1 min.)' : ''}
              </span>
            </td>
            <td className="py-[2.5px]"></td>
            <td className="py-[2.5px]"></td>
          </tr>

          {/* Separador */}
          <tr className="h-[5px]">
            <td colSpan={colSpanCompleto} className="h-[5px] p-0"></td>
          </tr>

          {/* ── SECCIÓN 1: TESOROS DE LA BIBLIA ── */}
          <tr>
            <td
              colSpan={colSpanTitulo}
              style={{ backgroundColor: colores.tb }}
              className="px-2 py-[3px] text-white"
            >
              <div className="flex items-center gap-1.5">
                {mostrarIconosSeccion && (
                  <TesorosIcon className="w-4 h-4 shrink-0 text-white" />
                )}
                <span className="font-bold text-[11.5px] sm:text-[12px] tracking-wider uppercase text-white">
                  TESOROS DE LA BIBLIA
                </span>
              </div>
            </td>
            <td className="py-[3px]"></td>
            <td className="py-[3px] text-left pl-2">
              <span className="text-[10.5px] font-bold text-zinc-600">
                Auditorio principal
              </span>
            </td>
          </tr>

          <tr>
            {mostrarHorarios && (
              <td className="py-[2.5px] text-left font-bold text-[11.5px] text-zinc-700 align-top">
                {horarios.tb.discurso}
              </td>
            )}
            <td className="py-[2.5px] text-zinc-950 text-[13px] sm:text-[13.5px] leading-snug align-top">
              <div>
                1. {semana.tb_titulo || 'Discurso de Tesoros'}{' '}
                {mostrarDuraciones && (
                  <span className="text-[11.5px] text-zinc-600 font-normal">(10 mins.)</span>
                )}
              </div>
              <DetalleParte
                densidad={densidad}
                referencia={semana.tb_ref}
                descripcion={semana.tb_desc}
              />
            </td>
            <td className="py-[2.5px] align-top">
              <div className="text-right font-bold text-[10.5px] text-zinc-600">
                Conductor:
              </div>
            </td>
            <td className="s140-fuente-serif py-[2.5px] text-left font-normal text-[13px] sm:text-[13.5px] text-zinc-950 pl-2 align-top">
              {formatearParticipante(semana.tb_cond, abreviarNombres)}
            </td>
          </tr>

          <tr>
            {mostrarHorarios && (
              <td className="py-[2.5px] text-left font-bold text-[11.5px] text-zinc-700 align-top">
                {horarios.tb.perlas}
              </td>
            )}
            <td className="py-[2.5px] text-zinc-950 text-[13px] sm:text-[13.5px] leading-snug align-top">
              <div>
                2. Busquemos perlas escondidas{' '}
                {mostrarDuraciones && (
                  <span className="text-[11.5px] text-zinc-600 font-normal">(10 mins.)</span>
                )}
              </div>
              <DetalleParte
                densidad={densidad}
                referencia={semana.pe_ref}
                descripcion={semana.pe_desc}
              />
            </td>
            <td className="py-[2.5px] align-top">
              <div className="text-right font-bold text-[10.5px] text-zinc-600">
                Conductor:
              </div>
            </td>
            <td className="s140-fuente-serif py-[2.5px] text-left font-normal text-[13px] sm:text-[13.5px] text-zinc-950 pl-2 align-top">
              {formatearParticipante(semana.pe_cond, abreviarNombres)}
            </td>
          </tr>

          <tr>
            {mostrarHorarios && (
              <td className="py-[2.5px] text-left font-bold text-[11.5px] text-zinc-700 align-top">
                {horarios.tb.lectura}
              </td>
            )}
            <td className="py-[2.5px] text-zinc-950 text-[13px] sm:text-[13.5px] leading-snug align-top">
              <div>
                3. Lectura de la Biblia{' '}
                {mostrarDuraciones && (
                  <span className="text-[11.5px] text-zinc-600 font-normal">(4 mins.)</span>
                )}
              </div>
              <DetalleParte
                densidad={densidad}
                referencia={semana.lb_ref}
                descripcion={semana.lb_desc}
              />
            </td>
            <td className="py-[2.5px] align-top">
              <div className="text-right font-bold text-[10.5px] text-zinc-600">
                Estudiante:
              </div>
            </td>
            <td className="s140-fuente-serif py-[2.5px] text-left font-normal text-[13px] sm:text-[13.5px] text-zinc-950 pl-2 align-top">
              {formatearParticipante(semana.lb_est, abreviarNombres)}
            </td>
          </tr>

          {/* Separador */}
          <tr className="h-[5px]">
            <td colSpan={colSpanCompleto} className="h-[5px] p-0"></td>
          </tr>

          {/* ── SECCIÓN 2: SEAMOS MEJORES MAESTROS ── */}
          <tr>
            <td
              colSpan={colSpanTitulo}
              style={{ backgroundColor: colores.smt }}
              className="px-2 py-[3px] text-white"
            >
              <div className="flex items-center gap-1.5">
                {mostrarIconosSeccion && (
                  <SmtIcon className="w-4 h-4 shrink-0 text-white" />
                )}
                <span className="font-bold text-[11.5px] sm:text-[12px] tracking-wider uppercase text-white">
                  SEAMOS MEJORES MAESTROS
                </span>
              </div>
            </td>
            <td className="py-[3px]"></td>
            <td className="py-[3px] text-left pl-2">
              <span className="text-[10.5px] font-bold text-zinc-600">
                Auditorio principal
              </span>
            </td>
          </tr>

          {/* Filas dinámicas de SMT (máximo 4) */}
          {smtNumeradas.map((p, idx) => {
            const horaLabel = horarios.smtHoras[idx] || (p.hora_inicio ? formatHora12(p.hora_inicio) : '7:XX')
            const duracionLabel = p.duracion_min ? `${p.duracion_min} mins.` : 'X mins.'
            const tieneAyudante = Boolean(p.ayu && String(p.ayu).trim() !== '')

            let participanteTexto
            if (tieneAyudante) {
              participanteTexto = formatearPareja(p.est, p.ayu, abreviarNombres)
            } else if (p.est) {
              participanteTexto = formatearParticipante(p.est, abreviarNombres)
            } else {
              participanteTexto = ' / '
            }

            return (
              <tr key={p.numero}>
                {mostrarHorarios && (
                  <td className="py-[2.5px] text-left font-bold text-[11.5px] text-zinc-700 align-top">
                    {horaLabel}
                  </td>
                )}
                <td className="py-[2.5px] text-zinc-950 text-[13px] sm:text-[13.5px] leading-snug align-top">
                  <div>
                    {p.numero}. {p.titulo}{' '}
                    {mostrarDuraciones && (
                      <span className="text-[11.5px] text-zinc-600 font-normal">({duracionLabel})</span>
                    )}
                  </div>
                  <DetalleParte
                    densidad={densidad}
                    referencia={p.referencia}
                    descripcion={p.descripcion}
                  />
                </td>
                <td className="py-[2.5px] align-top">
                  <div className="text-right font-bold text-[10.5px] text-zinc-600">
                    {tieneAyudante || !p.est ? 'Estudiante/Ayudante:' : 'Estudiante:'}
                  </div>
                </td>
                <td className={`s140-fuente-serif py-[2.5px] text-left font-normal ${tieneAyudante ? 'text-[12px] sm:text-[12.5px]' : 'text-[13px] sm:text-[13.5px]'} text-zinc-950 pl-2 align-top`}>
                  {participanteTexto}
                </td>
              </tr>
            )
          })}

          {/* Separador */}
          <tr className="h-[5px]">
            <td colSpan={colSpanCompleto} className="h-[5px] p-0"></td>
          </tr>

          {/* ── SECCIÓN 3: NUESTRA VIDA CRISTIANA ── */}
          <tr>
            <td
              colSpan={colSpanTitulo}
              style={{ backgroundColor: colores.vc }}
              className="px-2 py-[3px] text-white"
            >
              <div className="flex items-center gap-1.5">
                {mostrarIconosSeccion && (
                  <NvcIcon className="w-4 h-4 shrink-0 text-white" />
                )}
                <span className="font-bold text-[11.5px] sm:text-[12px] tracking-wider uppercase text-white">
                  NUESTRA VIDA CRISTIANA
                </span>
              </div>
            </td>
            <td className="py-[3px]"></td>
            <td className="py-[3px]"></td>
          </tr>

          {/* Canción de Vida Cristiana */}
          <tr>
            {mostrarHorarios && (
              <td className="py-[2.5px] text-left font-bold text-[11.5px] text-zinc-700">
                {horarios.vc.cancion}
              </td>
            )}
            <td className="py-[2.5px] text-zinc-950 text-[13px] sm:text-[13.5px]">
              <span className="inline-block mr-1.5 text-[9px] leading-none select-none" style={{ color: colores.vc }}>●</span>
              <span className="font-bold">Canción {semana.can_vc || ''}</span>
            </td>
            <td className="py-[2.5px]"></td>
            <td className="py-[2.5px]"></td>
          </tr>

          {/* Filas dinámicas de VC (máximo 2) */}
          {vcNumeradas.map((v, idx) => {
            const horaLabel = horarios.vc.partesHoras[idx] || (idx === 0 ? '7:50' : v.hora_inicio ? formatHora12(v.hora_inicio) : '8:XX')
            const duracionLabel = v.duracion_min ? `${v.duracion_min} mins.` : 'XX mins.'

            return (
              <tr key={v.numero}>
                {mostrarHorarios && (
                  <td className="py-[2.5px] text-left font-bold text-[11.5px] text-zinc-700 align-top">
                    {horaLabel}
                  </td>
                )}
                <td className="py-[2.5px] text-zinc-950 text-[13px] sm:text-[13.5px] leading-snug align-top">
                  <div>
                    {v.numero}. {v.titulo}{' '}
                    {mostrarDuraciones && (
                      <span className="text-[11.5px] text-zinc-600 font-normal">({duracionLabel})</span>
                    )}
                  </div>
                  <DetalleParte
                    densidad={densidad}
                    referencia={v.referencia}
                    descripcion={v.descripcion}
                  />
                </td>
                <td className="py-[2.5px] align-top">
                  <div className="text-right font-bold text-[10.5px] text-zinc-600">
                    Conductor:
                  </div>
                </td>
                <td className="s140-fuente-serif py-[2.5px] text-left font-normal text-[13px] sm:text-[13.5px] text-zinc-950 pl-2 align-top">
                  {formatearParticipante(v.cond, abreviarNombres)}
                </td>
              </tr>
            )
          })}

          {/* Estudio Bíblico de la Congregación o Discurso de Servicio (Visita SC) */}
          <tr>
            {mostrarHorarios && (
              <td className="py-[2.5px] text-left font-bold text-[11.5px] text-zinc-700 align-top">
                {horarios.vc.ebcHora || (semana.ebc_hora_inicio ? formatHora12(semana.ebc_hora_inicio) : '8:XX')}
              </td>
            )}
            <td className="py-[2.5px] text-zinc-950 text-[13px] sm:text-[13.5px] leading-snug align-top">
              <div>
                {semana.esVisitaSC ? (
                  <span>
                    {numeroEBC}. Discurso de servicio{' '}
                    {mostrarDuraciones && (
                      <span className="text-[11.5px] text-zinc-600 font-normal">(30 mins.)</span>
                    )}
                  </span>
                ) : (
                  <span>
                    {numeroEBC}. Estudio bíblico de la congregación{' '}
                    {mostrarDuraciones && (
                      <span className="text-[11.5px] text-zinc-600 font-normal">(30 mins.)</span>
                    )}
                  </span>
                )}
              </div>
              {!semana.esVisitaSC && (
                <DetalleParte
                  densidad={densidad}
                  referencia={semana.ebc_ref}
                  descripcion={semana.ebc_desc}
                />
              )}
            </td>
            <td className="py-[2.5px] align-top">
              <div className="text-right font-bold text-[10.5px] text-zinc-600">
                {semana.esVisitaSC ? 'Discursante:' : 'Conductor/Lector:'}
              </div>
            </td>
            <td className={`s140-fuente-serif py-[2.5px] text-left font-normal ${semana.ebc_cond && semana.ebc_lect ? 'text-[12px] sm:text-[12.5px]' : 'text-[13px] sm:text-[13.5px]'} text-zinc-950 pl-2 align-top`}>
              {semana.esVisitaSC ? (
                formatearParticipante(semana.ebc_cond || 'Superintendente de Circuito', abreviarNombres)
              ) : (semana.ebc_cond || semana.ebc_lect ? (
                formatearPareja(semana.ebc_cond, semana.ebc_lect, abreviarNombres)
              ) : (
                ' / '
              ))}
            </td>
          </tr>

          {/* Palabras de conclusión */}
          <tr>
            {mostrarHorarios && (
              <td className="py-[2.5px] text-left font-bold text-[11.5px] text-zinc-700">
                {horarios.cierre.conclu}
              </td>
            )}
            <td className="py-[2.5px] text-zinc-950 text-[13px] sm:text-[13.5px]">
              <span className="inline-block mr-1.5 text-[9px] leading-none select-none" style={{ color: colores.vc }}>●</span>
              <span>
                Palabras de conclusión{mostrarDuraciones ? ' (3 min.)' : ''}
              </span>
            </td>
            <td className="py-[2.5px]"></td>
            <td className="py-[2.5px]"></td>
          </tr>

          {/* Canción y oración final */}
          <tr>
            {mostrarHorarios && (
              <td className="py-[2.5px] text-left font-bold text-[11.5px] text-zinc-700">
                {horarios.cierre.cancion}
              </td>
            )}
            <td className="py-[2.5px] text-zinc-950 text-[13px] sm:text-[13.5px]">
              <span className="inline-block mr-1.5 text-[9px] leading-none select-none" style={{ color: colores.vc }}>●</span>
              <span className="font-bold">Canción {semana.can_ci || ''}</span>
            </td>
            <td className="py-[2.5px]">
              <div className="text-right font-bold text-[10.5px] text-zinc-600">
                Oración:
              </div>
            </td>
            <td className="s140-fuente-serif py-[2.5px] text-left font-normal text-[13px] sm:text-[13.5px] text-zinc-950 pl-2">
              {formatearParticipante(semana.oracion_ci, abreviarNombres)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

/**
 * Componente principal S140Vista:
 * Renderiza todas las semanas organizadas según la configuración de plantilla (1 o 2 por hoja Letter).
 */
export default function S140Vista({
  semanas = [],
  nombreCongregacion = '',
  config = null,
  plantilla = null,
}) {
  if (!semanas || semanas.length === 0) {
    return (
      <div className="p-8 text-center text-zinc-500 bg-white rounded-lg border border-zinc-200">
        <p className="text-sm font-medium">No hay semanas disponibles para generar el formulario S-140.</p>
      </div>
    )
  }

  const tpl = normalizarPlantillaS140(plantilla || config?.s140Plantilla)
  const porPagina = resolverSemanasPorPagina(tpl)

  // Agrupar semanas en páginas físicas (1 o 2 por hoja)
  const paginas = []
  for (let i = 0; i < semanas.length; i += porPagina) {
    paginas.push(semanas.slice(i, i + porPagina))
  }

  return (
    <div id="s140-print-root" className="s140-root s140-fuente-cuerpo">
      {paginas.map((semanasPagina, idx) => {
        const esUltima = idx === paginas.length - 1
        const [semana1, semana2] = semanasPagina

        return (
          <React.Fragment key={idx}>
            <div className="s140-pagina flex flex-col justify-between">
              <div>
                <PageHeader nombreCongregacion={nombreCongregacion} />

                <div className="flex flex-col justify-start gap-6 sm:gap-7">
                  <SemanaBloque semana={semana1} config={config} plantilla={tpl} />

                  {porPagina === 2 &&
                    (semana2 ? (
                      <SemanaBloque semana={semana2} config={config} plantilla={tpl} />
                    ) : (
                      /* Si el total de semanas es impar en 2/pág, la mitad inferior queda vacía sin filas falsas */
                      <div className="flex-1 min-h-[140px] pointer-events-none" />
                    ))}
                </div>
              </div>

              {/* Pie de página oficial S-140 */}
              {tpl.mostrarPieOficial ? (
                <div className="pt-2 text-left select-none">
                  <span className="text-[10px] text-zinc-500 font-normal tracking-tight">S-140-S 11/23</span>
                </div>
              ) : (
                <div className="pt-2" />
              )}
            </div>

            {/* Separador visual entre páginas solo para pantalla */}
            {!esUltima && <div className="s140-separador-pagina" />}
          </React.Fragment>
        )
      })}
    </div>
  )
}
