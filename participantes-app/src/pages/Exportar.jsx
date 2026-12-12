import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  Download,
  Upload,
  Database,
  FileCode,
  FileSpreadsheet,
  Table2,
  Check,
  AlertTriangle,
  Copy,
  RotateCcw,
  X,
  FileText,
  Trash2,
  RefreshCw,
  Cloud,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  fetchPersonasList,
  fetchParticipacionesList,
  useParticipacionesQuery,
} from '../core/queries/useAppQueries'
import { invalidateAppQueries, QUERY_KEYS } from '../core/queryClient'
import { MESES, formatFechaHora } from '../lib/fechas'
import { normalizarTipo } from '../lib/asignacionesSugeridas'
import { PESO_MAP } from '../components/matriz/matrizUtils'
import { getAniosDisponibles } from '../lib/matrizReworkUtils'
import { construirCSVVistaCruzada } from '../lib/exportarVistaCruzada'
import { useConfiguracion } from '../hooks/useConfiguracion'
import { useToast } from '../hooks/useToast'
import { useDragDrop } from '../hooks/useDragDrop'
import { useConfirm } from '../hooks/useConfirm'
import Toast from '../components/Toast'
import ConfirmDialog from '../components/ConfirmDialog'
import {
  guardarBackupEnStorage,
  obtenerBackupsDisponibles,
  descargarBackupStorage,
  eliminarBackupStorage,
} from '../lib/backups'

import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Select } from '../components/ui/Select'
import { Dialog } from '../components/ui/Dialog'
import { EmptyState } from '../components/ui/EmptyState'

function downloadBlob(content, filename, type) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// CSV con BOM UTF-8 para compatibilidad con Excel en español
function downloadCSV(content, filename) {
  downloadBlob('\uFEFF' + content, filename, 'text/csv;charset=utf-8;')
}

function downloadJSON(content, filename) {
  downloadBlob(content, filename, 'application/json;charset=utf-8;')
}

function downloadSQL(content, filename) {
  downloadBlob(content, filename, 'application/sql;charset=utf-8;')
}

async function copyToClipboard(text) {
  if (!navigator?.clipboard?.writeText) return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

function parseCSVLine(line) {
  if (!line && line !== '') return []
  const parts = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"'
        i++ // salta comilla escapada RFC 4180
      } else {
        inQ = !inQ
      }
    } else if (ch === ',' && !inQ) {
      parts.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  parts.push(cur.trim())
  return parts
}

function escapeSql(str) {
  if (str == null) return ''
  return String(str).replace(/'/g, "''")
}

const HEADERS_PART = ['clave', 'lista', 'nombre', 'sexo', 'estatus', 'activo']
const HEADERS_PARTIC = ['clave', 'tipo', 'fecha', 'mes', 'nombre', 'lista']

function HeadersWarning({ type, headers }) {
  const required = type === 'part' ? HEADERS_PART : HEADERS_PARTIC
  const lowerHeaders = (headers || []).map(h => String(h || '').toLowerCase().trim())
  const missing = required.filter(h => !lowerHeaders.includes(h.toLowerCase()))

  if (missing.length === 0) {
    return (
      <div className="flex items-center gap-2 text-xs text-accent bg-accent-bg border border-accent-muted-border p-2.5 rounded-lg">
        <Check className="w-4 h-4 shrink-0" />
        <span>Columnas requeridas detectadas correctamente</span>
      </div>
    )
  }

  return (
    <div className="flex items-start gap-2 text-xs text-danger bg-danger-bg border border-danger/25 rounded-lg p-2.5">
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
      <span>
        Faltan columnas requeridas:{' '}
        <span className="font-mono font-bold">{missing.join(', ')}</span>. Corrige el archivo CSV antes de importar.
      </span>
    </div>
  )
}

export default function Exportar() {
  const { config } = useConfiguracion()
  const { data: participacionesCache = [] } = useParticipacionesQuery()

  const aniosDisponibles = useMemo(
    () => getAniosDisponibles(participacionesCache, config?.anioEnCurso),
    [participacionesCache, config?.anioEnCurso]
  )

  const defaultAnioCruzada =
    config?.anioEnCurso && /^\d{4}$/.test(String(config.anioEnCurso).trim())
      ? String(config.anioEnCurso).trim()
      : String(new Date().getFullYear())

  const [anioCruzadaOverride, setAnioCruzadaOverride] = useState(null)
  const anioCruzada = anioCruzadaOverride ?? defaultAnioCruzada

  const [loading, setLoading] = useState('')
  const [mesInicio, setMesInicio] = useState('')
  const [mesFin, setMesFin] = useState('')
  const [preview, setPreview] = useState(null)
  const { toast, success, warning, error: toastError } = useToast()
  const { confirm, confirmProps } = useConfirm()

  // Backups en Supabase Storage
  const [backups, setBackups] = useState([])
  const [filtroFormato, setFiltroFormato] = useState('todos')
  const [loadingBackups, setLoadingBackups] = useState(false)
  const [errorBackups, setErrorBackups] = useState(null)
  const [backupAction, setBackupAction] = useState(null)

  const cargarBackups = useCallback(async (formato = filtroFormato) => {
    setLoadingBackups(true)
    setErrorBackups(null)
    try {
      const data = await obtenerBackupsDisponibles(formato)
      setBackups(data)
    } catch (err) {
      console.error('Error al cargar backups de Supabase Storage:', err)
      setErrorBackups(err?.message || 'No se pudieron consultar las copias en la nube')
    } finally {
      setLoadingBackups(false)
    }
  }, [filtroFormato])

  useEffect(() => {
    const timer = setTimeout(() => {
      cargarBackups(filtroFormato)
    }, 0)
    return () => clearTimeout(timer)
  }, [filtroFormato, cargarBackups])

  async function handleDescargarBackup(b) {
    setBackupAction({ id: b.id, type: 'download' })
    try {
      await descargarBackupStorage(b)
      success(`Copia "${b.filename}" descargada`)
    } catch (err) {
      console.error('Error al descargar backup:', err)
      toastError('No se pudo descargar la copia de seguridad')
    } finally {
      setBackupAction(null)
    }
  }

  async function handleEliminarBackup(b) {
    const ok = await confirm({
      title: 'Eliminar copia de seguridad',
      message: `¿Estás seguro de que deseas eliminar permanentemente "${b.filename}" de la nube?`,
      danger: true,
    })
    if (!ok) return

    setBackupAction({ id: b.id, type: 'delete' })
    try {
      await eliminarBackupStorage(b)
      success(`Copia "${b.filename}" eliminada`)
      await cargarBackups(filtroFormato)
    } catch (err) {
      console.error('Error al eliminar backup:', err)
      toastError('No se pudo eliminar la copia de seguridad')
    } finally {
      setBackupAction(null)
    }
  }

  const handleRejectFile = useCallback(() => {
    toastError('Solo se admiten archivos con extensión .csv')
  }, [toastError])

  const { isDragging: isDraggingPart, dropProps: dropPropsPart } = useDragDrop(
    file => processFile(file, 'part'),
    '.csv',
    handleRejectFile
  )

  const { isDragging: isDraggingPartic, dropProps: dropPropsPartic } = useDragDrop(
    file => processFile(file, 'partic'),
    '.csv',
    handleRejectFile
  )

  function filtrarPorMeses(rows) {
    if (!mesInicio && !mesFin) return rows
    const idxInicio = mesInicio ? MESES.indexOf(mesInicio) : 0
    const idxFin = mesFin ? MESES.indexOf(mesFin) : MESES.length - 1
    const min = Math.min(idxInicio, idxFin)
    const max = Math.max(idxInicio, idxFin)
    const mesesRango = new Set(MESES.slice(min, max + 1))
    return rows.filter(r => mesesRango.has(r.mes))
  }

  async function fetchPersonas(lista = '') {
    const all = await fetchPersonasList()
    const byLista = lista ? all.filter(p => p.lista === lista) : all
    return [...byLista].sort((a, b) =>
      String(a.clave || '').localeCompare(String(b.clave || ''))
    )
  }

  async function fetchParticipaciones({ lista = '', aplicarFiltroMes = true } = {}) {
    const all = await fetchParticipacionesList()
    const byLista = lista ? all.filter(r => r.lista === lista) : all
    const sorted = [...byLista].sort((a, b) =>
      String(a.fecha || '').localeCompare(String(b.fecha || ''))
    )
    return aplicarFiltroMes ? filtrarPorMeses(sorted) : sorted
  }

  async function exportPartCSV(lista = '') {
    setLoading('part-' + (lista || 'all'))
    try {
      const rows = await fetchPersonas(lista)
      const header = 'clave,lista,nombre,sexo,estatus,activo'
      const body = rows
        .map(
          p =>
            `${p.clave},${p.lista},"${(p.nombre || '').replace(/"/g, '""')}",${p.sexo},${p.estatus},${p.activo}`
        )
        .join('\n')
      const fullCsv = header + '\n' + body
      downloadCSV(
        fullCsv,
        lista ? `participantes_${lista}.csv` : 'participantes.csv'
      )
      success('CSV de participantes descargado')

      // Respaldo en la nube en segundo plano (no bloquea al usuario)
      guardarBackupEnStorage({ contenido: fullCsv, formato: 'csv' })
        .then(() => cargarBackups(filtroFormato))
        .catch(err => {
          console.error('Aviso al guardar backup en segundo plano:', err)
          toastError('No se pudo guardar el backup en la nube')
        })
    } catch (err) {
      console.error(err)
      toastError('Error al exportar: ' + (err?.message || 'Error de red'))
    } finally {
      setLoading('')
    }
  }

  async function exportParticCSV(lista = '') {
    setLoading('partic-' + (lista || 'all'))
    try {
      const rows = await fetchParticipaciones({ lista, aplicarFiltroMes: true })
      const header = 'id,clave,nombre,lista,fecha,mes,tipo,peso,observaciones'
      const body = rows
        .map(
          r =>
            `${r.id},${r.clave},"${(r.nombre || '').replace(/"/g, '""')}",${r.lista},${r.fecha},${r.mes},${r.tipo},${r.peso},"${(r.observaciones || '').replace(/"/g, '""')}"`
        )
        .join('\n')
      const fullCsv = header + '\n' + body
      downloadCSV(
        fullCsv,
        lista ? `participaciones_${lista}.csv` : 'participaciones.csv'
      )
      success('CSV de participaciones descargado')

      // Respaldo en la nube en segundo plano (no bloquea al usuario)
      guardarBackupEnStorage({ contenido: fullCsv, formato: 'csv' })
        .then(() => cargarBackups(filtroFormato))
        .catch(err => {
          console.error('Aviso al guardar backup en segundo plano:', err)
          toastError('No se pudo guardar el backup en la nube')
        })
    } catch (err) {
      console.error(err)
      toastError('Error al exportar: ' + (err?.message || 'Error de red'))
    } finally {
      setLoading('')
    }
  }

  async function exportVistaCruzadaCSV(alcance = 'ambos') {
    setLoading('cruzada-' + alcance)
    try {
      const [personas, participaciones] = await Promise.all([
        fetchPersonasList(),
        fetchParticipacionesList(),
      ])

      const { csv, filename, totalFilasPersonas } = construirCSVVistaCruzada({
        personas,
        participaciones,
        alcance,
        anio: anioCruzada,
      })

      if (totalFilasPersonas === 0) {
        warning('No hay participantes registrados para el grupo seleccionado')
        return
      }

      downloadCSV(csv, filename)
      const etiquetaAlcance =
        alcance === 'Mat'
          ? 'Matriculados'
          : alcance === 'Anc/SM'
            ? 'SM / Ancianos'
            : 'Ambos (separados)'
      success(`Vista cruzada descargada (${etiquetaAlcance} · ${totalFilasPersonas} participantes)`)
    } catch (err) {
      console.error('Error al exportar vista cruzada:', err)
      toastError('Error al exportar vista cruzada: ' + (err?.message || 'Error de red'))
    } finally {
      setLoading('')
    }
  }

  async function exportSQL() {
    setLoading('sql')
    try {
      const [personas, participaciones] = await Promise.all([
        fetchPersonas(),
        fetchParticipaciones({ aplicarFiltroMes: false }),
      ])

      const sqlPersonas = personas
        .map(
          p =>
            `INSERT INTO personas (clave, lista, nombre, sexo, estatus, activo) VALUES ('${escapeSql(p.clave)}', '${escapeSql(p.lista)}', '${escapeSql(p.nombre)}', '${escapeSql(p.sexo)}', '${escapeSql(p.estatus)}', ${p.activo ? 'TRUE' : 'FALSE'}) ON CONFLICT (clave) DO UPDATE SET lista = EXCLUDED.lista, nombre = EXCLUDED.nombre, sexo = EXCLUDED.sexo, estatus = EXCLUDED.estatus, activo = EXCLUDED.activo;`
        )
        .join('\n')

      const sqlParticipaciones = participaciones
        .map(
          r =>
            `INSERT INTO participaciones (clave, nombre, lista, fecha, mes, tipo, peso, observaciones) VALUES ('${escapeSql(r.clave)}', '${escapeSql(r.nombre)}', '${escapeSql(r.lista)}', '${escapeSql(r.fecha)}', '${escapeSql(r.mes)}', '${escapeSql(r.tipo)}', ${r.peso ?? 1}, ${r.observaciones ? `'${escapeSql(r.observaciones)}'` : 'NULL'});`
        )
        .join('\n')

      const fullSql = `-- VyM DB App - Respaldo SQL\n-- Generado: ${new Date().toISOString()}\n\n-- 1. Catálogo de Personas\n${sqlPersonas}\n\n-- 2. Historial de Participaciones\n${sqlParticipaciones}\n`

      downloadSQL(fullSql, 'respaldo.sql')
      const copiedOk = await copyToClipboard(fullSql)
      success(
        copiedOk
          ? 'Respaldo SQL descargado y copiado al portapapeles'
          : 'Respaldo SQL descargado'
      )
    } catch (err) {
      console.error(err)
      toastError('Error al generar SQL: ' + (err?.message || 'Error de red'))
    } finally {
      setLoading('')
    }
  }

  async function exportJSON() {
    setLoading('json')
    try {
      const [personas, participaciones] = await Promise.all([
        fetchPersonas(),
        fetchParticipaciones({ aplicarFiltroMes: false }),
      ])
      const json = JSON.stringify({ personas, participaciones }, null, 2)
      downloadJSON(json, 'respaldo.json')
      success('Respaldo JSON descargado')

      // Respaldo en la nube en segundo plano (no bloquea al usuario)
      guardarBackupEnStorage({ contenido: json, formato: 'json' })
        .then(() => cargarBackups(filtroFormato))
        .catch(err => {
          console.error('Aviso al guardar backup en segundo plano:', err)
          toastError('No se pudo guardar el backup en la nube')
        })
    } catch (err) {
      console.error(err)
      toastError('Error al generar JSON: ' + (err?.message || 'Error de red'))
    } finally {
      setLoading('')
    }
  }

  async function processFile(file, type) {
    if (!file) return
    try {
      const text = await file.text()
      const lines = text
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean)

      if (lines.length < 2) {
        toastError('El archivo CSV está vacío o no contiene suficientes filas')
        return
      }

      const rawHeaders = parseCSVLine(lines[0])
      const headers = rawHeaders.map(h => h.trim().toLowerCase())
      const required = type === 'part' ? HEADERS_PART : HEADERS_PARTIC
      const missingHeaders = required.filter(h => !headers.includes(h.toLowerCase()))
      const rows = lines.slice(1, 6).map(line => {
        const vals = parseCSVLine(line)
        const obj = {}
        headers.forEach(
          (h, i) => (obj[h] = (vals[i] || '').replace(/^"|"$/g, '').trim())
        )
        return obj
      })

      setPreview({
        type,
        headers,
        rows,
        totalRows: lines.length - 1,
        missingHeaders,
        file,
      })
    } catch (err) {
      console.error('Error al procesar archivo:', err)
      toastError('Error al leer el archivo CSV')
    }
  }

  async function handleFileSelect(e, type) {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''
    await processFile(file, type)
  }

  async function confirmImport() {
    if (!preview || preview.missingHeaders?.length > 0) return
    const { type, file } = preview
    try {
      if (type === 'part') await importPartCSV(file)
      if (type === 'partic') await importParticCSV(file)
    } finally {
      setPreview(null)
    }
  }

  async function importPartCSV(file) {
    if (!file) return
    setLoading('import-part')
    try {
      const text = await file.text()
      const lines = text
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean)

      if (lines.length < 2) {
        toastError('El archivo CSV no contiene registros para importar')
        return
      }

      const rawHeaders = parseCSVLine(lines[0])
      const header = rawHeaders.map(h => h.trim().toLowerCase())
      const rows = lines
        .slice(1)
        .map(line => {
          const vals = parseCSVLine(line)
          const obj = {}
          header.forEach(
            (h, i) => (obj[h] = (vals[i] || '').replace(/^"|"$/g, '').trim())
          )
          return obj
        })
        .filter(r => r.clave && r.nombre)

      if (rows.length === 0) {
        warning('No se encontraron filas válidas con clave y nombre')
        return
      }

      let inserted = 0
      let errorsCount = 0
      for (const row of rows) {
        const activoStr = String(row.activo || '').toLowerCase().trim()
        const isActivo = !['false', '0', 'f', 'no'].includes(activoStr)
        const sexoRaw = row.sexo ? row.sexo.trim().toUpperCase().slice(0, 1) : ''
        const sexo = sexoRaw === 'F' || sexoRaw === 'M' ? sexoRaw : 'M'
        const listaRaw = row.lista ? row.lista.trim() : ''
        const lista = listaRaw === 'Anc/SM' || listaRaw === 'Mat' ? listaRaw : 'Mat'
        const estatus = row.estatus ? row.estatus.trim() : 'Matriculado'

        const { error } = await supabase.from('personas').upsert(
          {
            clave: row.clave.trim(),
            lista,
            nombre: row.nombre.trim(),
            sexo,
            estatus,
            activo: isActivo,
          },
          { onConflict: 'clave' }
        )
        if (!error) inserted++
        else errorsCount++
      }

      if (inserted > 0) {
        invalidateAppQueries([QUERY_KEYS.personas])
      }

      if (errorsCount > 0) {
        warning(`${inserted} importados/actualizados · ${errorsCount} fallaron`)
      } else {
        success(`${inserted} personas importadas / actualizadas`)
      }
    } catch (err) {
      console.error('Error al importar personas:', err)
      toastError('Error al importar personas: ' + (err?.message || 'Error desconocido'))
    } finally {
      setLoading('')
    }
  }

  async function importParticCSV(file) {
    if (!file) return
    setLoading('import-partic')
    try {
      const text = await file.text()
      const lines = text
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean)

      if (lines.length < 2) {
        toastError('El archivo CSV no contiene registros para importar')
        return
      }

      const rawHeaders = parseCSVLine(lines[0])
      const header = rawHeaders.map(h => h.trim().toLowerCase())
      const rows = lines
        .slice(1)
        .map(line => {
          const vals = parseCSVLine(line)
          const obj = {}
          header.forEach(
            (h, i) => (obj[h] = (vals[i] || '').replace(/^"|"$/g, '').trim())
          )
          return obj
        })
        .filter(r => r.clave && r.tipo)

      if (rows.length === 0) {
        warning('No se encontraron filas válidas con clave y tipo de asignación')
        return
      }

      let inserted = 0
      let errorsCount = 0
      for (const row of rows) {
        const rawTipo = row.tipo.trim()
        const tipoNorm = normalizarTipo(rawTipo) || rawTipo
        const parsedPeso = parseInt(row.peso, 10)
        const peso = !isNaN(parsedPeso)
          ? parsedPeso
          : (PESO_MAP[tipoNorm] !== undefined ? PESO_MAP[tipoNorm] : (PESO_MAP[rawTipo] ?? 1))

        let mesVal = row.mes
        if (!mesVal && row.fecha) {
          const f = new Date(row.fecha + 'T12:00:00')
          if (!isNaN(f.getTime())) {
            mesVal = MESES[f.getMonth()]
          }
        }

        const { error } = await supabase.from('participaciones').insert({
          clave: row.clave.trim(),
          nombre: row.nombre ? row.nombre.trim() : '',
          lista: row.lista ? row.lista.trim() : 'Mat',
          fecha: row.fecha,
          mes: mesVal || null,
          tipo: tipoNorm,
          peso: peso,
          observaciones: row.observaciones ? row.observaciones.trim() : null,
        })
        if (!error) inserted++
        else errorsCount++
      }

      if (inserted > 0) {
        invalidateAppQueries([QUERY_KEYS.participaciones])
      }

      if (errorsCount > 0) {
        warning(`${inserted} importados · ${errorsCount} fallaron`)
      } else {
        success(`${inserted} registros de participaciones importados`)
      }
    } catch (err) {
      console.error('Error al importar participaciones:', err)
      toastError('Error al importar participaciones: ' + (err?.message || 'Error desconocido'))
    } finally {
      setLoading('')
    }
  }

  const isLoading = key => loading === key

  return (
    <div className="space-y-5">
      {/* ── HEADER ── */}
      <div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="font-display text-xl sm:text-2xl font-medium tracking-tight text-text1">
            Exportar e Importar
          </h1>
          <Badge variant="neutral" size="sm">
            Copias y Respaldo
          </Badge>
        </div>
        <p className="text-xs text-text2 mt-0.5">
          Descarga catálogos en CSV, genera copias de seguridad en SQL o JSON e importa datos masivamente.
        </p>
      </div>

      {/* ── GRID PRINCIPAL: EXPORTAR VS IMPORTAR ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* COLUMNA 1: EXPORTACIÓN Y BACKUPS */}
        <div className="space-y-5">
          {/* Card 1: Participantes CSV */}
          <div className="p-5 rounded-2xl bg-surface border border-border shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border/80">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-accent" />
                <h3 className="font-display text-base font-medium text-text1">
                  Catálogo de Participantes
                </h3>
              </div>
              <Badge variant="neutral" size="xs">
                CSV UTF-8
              </Badge>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-surface-alt/70 border border-border">
                <div>
                  <strong className="text-text1 block">Padrón Completo</strong>
                  <span className="text-[11px] text-text3 font-mono">
                    clave, lista, nombre, sexo, estatus, activo
                  </span>
                </div>
                <Button
                  variant="accent"
                  size="sm"
                  icon={Download}
                  loading={isLoading('part-all')}
                  onClick={() => exportPartCSV()}
                >
                  Descargar todo
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  icon={Download}
                  loading={isLoading('part-Mat')}
                  onClick={() => exportPartCSV('Mat')}
                >
                  Solo Matriculados
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={Download}
                  loading={isLoading('part-Anc/SM')}
                  onClick={() => exportPartCSV('Anc/SM')}
                >
                  Solo Ancianos / SM
                </Button>
              </div>
            </div>
          </div>

          {/* Card 2: Participaciones CSV */}
          <div className="p-5 rounded-2xl bg-surface border border-border shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border/80">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-display text-base font-medium text-text1">
                  Historial de Participaciones
                </h3>
              </div>
              {(mesInicio || mesFin) && (
                <Button
                  variant="ghost"
                  size="xs"
                  icon={X}
                  onClick={() => {
                    setMesInicio('')
                    setMesFin('')
                  }}
                >
                  Limpiar rango
                </Button>
              )}
            </div>

            <div className="space-y-3 text-xs">
              {/* Filtro Rango de Meses */}
              <div className="p-3 rounded-xl bg-surface-alt/70 border border-border space-y-2">
                <span className="font-medium text-text2 block text-xs">
                  Filtrar rango de meses (opcional):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Select
                    value={mesInicio}
                    onChange={e => setMesInicio(e.target.value)}
                    size="sm"
                    aria-label="Mes inicial"
                  >
                    <option value="">Mes inicial (todos)</option>
                    {MESES.map(m => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={mesFin}
                    onChange={e => setMesFin(e.target.value)}
                    size="sm"
                    aria-label="Mes final"
                  >
                    <option value="">Mes final (todos)</option>
                    {MESES.map(m => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-surface-alt/70 border border-border">
                <div>
                  <strong className="text-text1 block">Todas las asignaciones</strong>
                  <span className="text-[11px] text-text3 font-mono">
                    id, clave, nombre, lista, fecha, mes, tipo, peso
                  </span>
                </div>
                <Button
                  variant="accent"
                  size="sm"
                  icon={Download}
                  loading={isLoading('partic-all')}
                  onClick={() => exportParticCSV()}
                >
                  Descargar todo
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  icon={Download}
                  loading={isLoading('partic-Mat')}
                  onClick={() => exportParticCSV('Mat')}
                >
                  Solo Matriculados
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={Download}
                  loading={isLoading('partic-Anc/SM')}
                  onClick={() => exportParticCSV('Anc/SM')}
                >
                  Solo Ancianos / SM
                </Button>
              </div>
            </div>
          </div>

          {/* Card 3: Vista Cruzada (Matriz Anual) */}
          <div className="p-5 rounded-2xl bg-surface border border-border shadow-2xs space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-border/80">
              <div className="flex items-center gap-2">
                <Table2 className="w-4 h-4 text-accent" />
                <h3 className="font-display text-base font-medium text-text1">
                  Vista Cruzada (Matriz Anual)
                </h3>
              </div>
              <Badge variant="neutral" size="xs">
                CSV UTF-8 · Sin colores
              </Badge>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-[11px] text-text2 leading-relaxed">
                Nombres en filas y meses en columnas (Enero–Diciembre + Total), en texto plano sin colores. Incluye participantes activos e inactivos.
              </p>

              {/* Selector de Año */}
              <div className="p-3 rounded-xl bg-surface-alt/70 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-medium text-text2 text-xs">
                  Año de la matriz:
                </span>
                <div className="w-full sm:w-44">
                  <Select
                    value={anioCruzada}
                    onChange={e => setAnioCruzadaOverride(e.target.value)}
                    size="sm"
                    aria-label="Año de la vista cruzada"
                  >
                    {aniosDisponibles.map(y => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                    <option value="ALL">Todos los años</option>
                  </Select>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-surface-alt/70 border border-border">
                <div>
                  <strong className="text-text1 block">Ambos (Separados)</strong>
                  <span className="text-[11px] text-text3">
                    Matriculados, fila en blanco y debajo SM / Ancianos
                  </span>
                </div>
                <Button
                  variant="accent"
                  size="sm"
                  icon={Download}
                  loading={isLoading('cruzada-ambos')}
                  onClick={() => exportVistaCruzadaCSV('ambos')}
                >
                  Descargar ambos
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  icon={Download}
                  loading={isLoading('cruzada-Mat')}
                  onClick={() => exportVistaCruzadaCSV('Mat')}
                >
                  Solo Matriculados
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={Download}
                  loading={isLoading('cruzada-Anc/SM')}
                  onClick={() => exportVistaCruzadaCSV('Anc/SM')}
                >
                  Solo SM / Ancianos
                </Button>
              </div>
            </div>
          </div>

          {/* Card 4: Backups SQL / JSON */}
          <div className="p-5 rounded-2xl bg-surface border border-border shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border/80">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <h3 className="font-display text-base font-medium text-text1">
                  Copia de Seguridad Avanzada
                </h3>
              </div>
              <Badge variant="neutral" size="xs">
                PostgreSQL & JSON
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-surface-alt/70 border border-border flex flex-col justify-between gap-3">
                <div>
                  <strong className="text-text1 block">Sentencias SQL INSERT</strong>
                  <p className="text-[11px] text-text3 mt-0.5">
                    Script completo para restauración en Supabase.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Copy}
                  loading={isLoading('sql')}
                  onClick={exportSQL}
                >
                  Descargar y copiar SQL
                </Button>
              </div>

              <div className="p-3 rounded-xl bg-surface-alt/70 border border-border flex flex-col justify-between gap-3">
                <div>
                  <strong className="text-text1 block">Respaldo JSON</strong>
                  <p className="text-[11px] text-text3 mt-0.5">
                    Array estructurado para scripts y migraciones.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Download}
                  loading={isLoading('json')}
                  onClick={exportJSON}
                >
                  Descargar JSON
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* COLUMNA 2: IMPORTACIÓN Y ESQUEMA */}
        <div className="space-y-5">
          {/* Card 4: Importador Drag & Drop */}
          <div className="p-5 rounded-2xl bg-surface border border-border shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border/80">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-accent" />
                <h3 className="font-display text-base font-medium text-text1">
                  Importar Archivos CSV
                </h3>
              </div>
              <Badge variant="neutral" size="xs">
                Arrastrar y soltar
              </Badge>
            </div>

            <div className="space-y-3">
              {/* Dropzone 1: Participantes */}
              <div
                {...dropPropsPart}
                onClick={() => document.getElementById('importPart')?.click()}
                className={`p-4 rounded-xl border border-dashed transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                  isDraggingPart
                    ? 'border-accent bg-accent-muted-bg ring-2 ring-accent/20'
                    : 'border-border bg-surface-alt/50 hover:bg-surface-alt'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <strong className="text-xs text-text1">
                      participantes.csv
                    </strong>
                    <Badge variant="neutral" size="xs">
                      Upsert
                    </Badge>
                  </div>
                  <p className="text-[11px] text-text3 mt-0.5">
                    {isDraggingPart
                      ? 'Suelta el archivo aquí para previsualizar'
                      : 'Arrastra el archivo o haz clic para seleccionar'}
                  </p>
                </div>
                <input
                  type="file"
                  id="importPart"
                  accept=".csv"
                  className="hidden"
                  onChange={e => handleFileSelect(e, 'part')}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Upload}
                  loading={isLoading('import-part')}
                  onClick={e => {
                    e.stopPropagation()
                    document.getElementById('importPart')?.click()
                  }}
                >
                  Seleccionar
                </Button>
              </div>

              {/* Dropzone 2: Participaciones */}
              <div
                {...dropPropsPartic}
                onClick={() => document.getElementById('importPartic')?.click()}
                className={`p-4 rounded-xl border border-dashed transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                  isDraggingPartic
                    ? 'border-accent bg-accent-muted-bg ring-2 ring-accent/20'
                    : 'border-border bg-surface-alt/50 hover:bg-surface-alt'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <strong className="text-xs text-text1">
                      participaciones.csv
                    </strong>
                    <Badge variant="neutral" size="xs">
                      Insert
                    </Badge>
                  </div>
                  <p className="text-[11px] text-text3 mt-0.5">
                    {isDraggingPartic
                      ? 'Suelta el archivo aquí para previsualizar'
                      : 'Arrastra el archivo o haz clic para seleccionar'}
                  </p>
                </div>
                <input
                  type="file"
                  id="importPartic"
                  accept=".csv"
                  className="hidden"
                  onChange={e => handleFileSelect(e, 'partic')}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Upload}
                  loading={isLoading('import-partic')}
                  onClick={e => {
                    e.stopPropagation()
                    document.getElementById('importPartic')?.click()
                  }}
                >
                  Seleccionar
                </Button>
              </div>
            </div>
          </div>

          {/* Card 5: Esquema SQL de Referencia */}
          <div className="p-5 rounded-2xl bg-surface border border-border shadow-2xs space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-border/80">
              <div className="flex items-center gap-2">
                <FileCode className="w-4 h-4 text-text3" />
                <h3 className="font-display text-base font-medium text-text1">
                  Esquema SQL de la Base de Datos
                </h3>
              </div>
              <Badge variant="neutral" size="xs">
                Postgres Schema
              </Badge>
            </div>
            <pre className="p-3.5 rounded-xl bg-surface-alt border border-border font-mono text-[11px] text-text2 overflow-x-auto leading-relaxed">
{`CREATE TABLE personas (
  clave    VARCHAR(10)  PRIMARY KEY,
  lista    VARCHAR(10)  NOT NULL,
  nombre   VARCHAR(120) NOT NULL,
  sexo     CHAR(1)      NOT NULL,
  estatus  VARCHAR(30)  NOT NULL,
  activo   BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE TABLE participaciones (
  id            SERIAL       PRIMARY KEY,
  clave         VARCHAR(10)  REFERENCES personas(clave),
  nombre        VARCHAR(120),
  lista         VARCHAR(10),
  fecha         DATE         NOT NULL,
  mes           VARCHAR(20),
  tipo          VARCHAR(15),
  peso          SMALLINT     DEFAULT 1,
  observaciones TEXT
);`}
            </pre>
          </div>
        </div>
      </div>

      {/* ── SECCIÓN: BACKUPS EN LA NUBE (STORAGE) ── */}
      <div className="p-5 rounded-2xl bg-surface border border-border shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-border/80 gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-accent" />
              <h3 className="font-display text-base font-medium text-text1">
                Backups en la Nube
              </h3>
              <Badge variant="neutral" size="xs">
                Supabase Storage
              </Badge>
            </div>
            <p className="text-[11px] text-text3 mt-0.5">
              Copias automáticas generadas al exportar. Se conservan hasta 10 copias por formato.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            {/* Tabs de Filtro */}
            <div className="inline-flex p-0.5 bg-surface-alt rounded-lg border border-border text-xs">
              {[
                { id: 'todos', label: 'Todos' },
                { id: 'csv', label: 'CSV' },
                { id: 'json', label: 'JSON' },
                { id: 'pdf', label: 'PDF' },
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFiltroFormato(tab.id)}
                  className={`px-2.5 py-1 font-medium rounded-md transition-all cursor-pointer border ${
                    filtroFormato === tab.id
                      ? 'bg-surface text-text1 border-border shadow-2xs font-semibold'
                      : 'border-transparent text-text3 hover:text-text2'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <Button
              variant="ghost"
              size="iconXs"
              icon={RefreshCw}
              loading={loadingBackups}
              onClick={() => cargarBackups(filtroFormato)}
              title="Actualizar lista de backups"
              aria-label="Actualizar lista de backups"
            />
          </div>
        </div>

        {/* Contenido: Error, Carga, Empty State o Lista */}
        {loadingBackups && backups.length === 0 ? (
          <div className="py-10 text-center text-xs text-text3 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-text3" />
            <span>Consultando copias en la nube...</span>
          </div>
        ) : errorBackups ? (
          <div className="border border-danger/25 bg-danger-bg rounded-2xl p-6 text-center space-y-3">
            <p className="text-xs text-danger font-medium">{errorBackups}</p>
            <Button
              variant="outline"
              size="xs"
              icon={RotateCcw}
              onClick={() => cargarBackups(filtroFormato)}
            >
              Reintentar
            </Button>
          </div>
        ) : backups.length === 0 ? (
          <div className="border border-dashed border-border rounded-2xl py-6 px-4">
            <EmptyState
              icon={Cloud}
              compact
              title={`No hay copias de seguridad ${filtroFormato !== 'todos' ? `en formato ${filtroFormato.toUpperCase()}` : ''} disponibles`}
              description="Cada vez que generes una exportación manual o programada, se creará automáticamente un respaldo en la nube."
            />
          </div>
        ) : (
          <div className="divide-y divide-border/70 rounded-xl border border-border overflow-hidden bg-surface-alt/40">
            {backups.map(b => {
              const isRowBusy = backupAction?.id === b.id
              const isDownloading = isRowBusy && backupAction?.type === 'download'
              const isDeleting = isRowBusy && backupAction?.type === 'delete'
              const formatBadgeVariant =
                b.formato === 'csv'
                  ? 'success'
                  : b.formato === 'json'
                  ? 'purple'
                  : 'info'

              const FormatIcon =
                b.formato === 'csv'
                  ? FileSpreadsheet
                  : b.formato === 'json'
                  ? FileCode
                  : FileText

              return (
                <div
                  key={b.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 hover:bg-surface-alt/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-surface border border-border flex items-center justify-center shrink-0">
                      <FormatIcon className="w-4 h-4 text-text2" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-text1 font-mono truncate">
                          {b.filename}
                        </span>
                        <Badge variant={formatBadgeVariant} size="xs">
                          {b.formato.toUpperCase()}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-text3 mt-0.5">
                        {formatFechaHora(b.generado_en)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <Button
                      variant="outline"
                      size="xs"
                      icon={Download}
                      loading={isDownloading}
                      disabled={isRowBusy}
                      onClick={() => handleDescargarBackup(b)}
                    >
                      Descargar
                    </Button>
                    <Button
                      variant="dangerGhost"
                      size="xs"
                      icon={Trash2}
                      loading={isDeleting}
                      disabled={isRowBusy}
                      onClick={() => handleEliminarBackup(b)}
                    >
                      Eliminar
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ── MODAL DIALOG: PREVISUALIZACIÓN DE IMPORTACIÓN ── */}
      <Dialog
        isOpen={!!preview}
        onClose={() => !loading && setPreview(null)}
        title={`Vista previa — ${preview?.type === 'part' ? 'participantes.csv' : 'participaciones.csv'}`}
        description={`Mostrando ${preview?.rows?.length || 0} de ${preview?.totalRows || 0} filas detectadas (${preview?.headers?.length || 0} columnas)`}
        size="2xl"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={!!loading}
              onClick={() => setPreview(null)}
            >
              Cancelar
            </Button>
            <Button
              variant="accent"
              size="sm"
              loading={!!loading}
              disabled={preview?.missingHeaders?.length > 0 || !!loading}
              onClick={confirmImport}
            >
              Confirmar importación
            </Button>
          </>
        }
      >
        {preview && (
          <div className="space-y-4 py-1">
            {/* Tabla de Preview */}
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs font-mono border-collapse">
                <thead className="bg-surface-alt border-b border-border text-text2">
                  <tr>
                    {preview.headers.map(h => (
                      <th key={h} className="px-3 py-2 text-[10px] uppercase font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {preview.rows.map((row, i) => (
                    <tr key={i} className="hover:bg-surface-alt/50">
                      {preview.headers.map(h => (
                        <td key={h} className="px-3 py-1.5 text-text1 whitespace-nowrap truncate max-w-[160px]">
                          {row[h] || <span className="text-text3 italic">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Alerta de cabeceras */}
            <HeadersWarning type={preview.type} headers={preview.headers} />
          </div>
        )}
      </Dialog>

      <ConfirmDialog {...confirmProps} />
      <Toast toast={toast} />
    </div>
  )
}