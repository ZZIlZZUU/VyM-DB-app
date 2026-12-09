import { useState, useMemo } from 'react'
import {
  Building2,
  Calendar,
  Clock,
  Save,
  RotateCcw,
  Shield,
  Info,
  ArrowRight,
  CalendarDays,
} from 'lucide-react'
import tesorosIcon from '../assets/icons/tesoros.svg'
import smtIcon from '../assets/icons/smt.svg'
import nvcIcon from '../assets/icons/nvc.svg'
import { useConfiguracion } from '../hooks/useConfiguracion'
import { useToast } from '../hooks/useToast'
import { useConfirm } from '../hooks/useConfirm'
import Toast from '../components/Toast'
import ConfirmDialog from '../components/ConfirmDialog'
import { SkeletonList } from '../components/Skeleton'
import {
  formatHora12,
  simularCronogramaReunion,
  parseHoraFlexible,
  minutesToTime,
} from '../lib/horarios'
import { Button } from '../components/ui/Button'
import { Badge } from '../components/ui/Badge'
import { Input } from '../components/ui/Input'
import { Select } from '../components/ui/Select'
import { TimePickerModal } from '../components/ui/TimePickerModal'
import { ErrorBoundary } from '../components/ui/ErrorBoundary'

const DIAS_ENTRE_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']
const DIAS_FIN_SEMANA = ['Sábado', 'Domingo']
const VALID_TABS = ['general', 'horarios']

function resolveValidTab(tab) {
  return VALID_TABS.includes(tab) ? tab : 'general'
}

function buildFormFromConfig(config) {
  return {
    nombreCongregacion: config?.nombreCongregacion || '',
    diaReunionEntreSemana: config?.diaReunionEntreSemana || 'Martes',
    horaReunionEntreSemana: config?.horaReunionEntreSemana || '19:30',
    diaReunionFinSemana: config?.diaReunionFinSemana || 'Sábado',
    horaReunionFinSemana: config?.horaReunionFinSemana || '18:00',
    anioEnCurso: config?.anioEnCurso || new Date().getFullYear().toString(),
    // Campos heredados preservados al guardar para mantener compatibilidad con BD
    circuito: config?.circuito || '',
    nombreSuperintendenteCircuito: config?.nombreSuperintendenteCircuito || '',
    salaAuxiliarHabilitada: !!config?.salaAuxiliarHabilitada,
    direccionSalon: config?.direccionSalon || '',
    horarioModoTb: config?.horarioModoTb || 'estatico',
    horarioOffsetSmt: config?.horarioOffsetSmt != null ? config.horarioOffsetSmt : 30,
    horarioModoSmt: config?.horarioModoSmt || 'dinamico',
    horarioOffsetCancionVc:
      config?.horarioOffsetCancionVc != null ? config.horarioOffsetCancionVc : 45,
    horarioOffsetVc: config?.horarioOffsetVc != null ? config.horarioOffsetVc : 50,
    horarioModoVc: config?.horarioModoVc || 'estatico',
    margenTransicionMin:
      config?.margenTransicionMin != null ? config.margenTransicionMin : 1,
    duracionCierreMin: config?.duracionCierreMin != null ? config.duracionCierreMin : 8,
    horarioPersonalizadoFilas: config?.horarioPersonalizadoFilas || null,
  }
}

/**
 * Fila interactiva del lienzo S-140 compacto con selector de badge [ESTÁTICO]/[DINÁMICO]
 * y botón de hora que abre el TimePickerModal.
 */
function FilaHorarioS140({ fila, onToggleModo, onOpenTimePicker, dotColor = null }) {
  const esEstatico = fila.modo === 'estatico'
  const esAperturaCancion = fila.id === 'apertura_cancion'

  return (
    <div className="flex items-center gap-2.5 py-1 px-1.5 rounded-lg hover:bg-surface-alt/70 transition-colors group">
      {esAperturaCancion ? (
        <span
          className="px-1.5 py-0.5 text-[9px] font-mono font-medium rounded select-none shrink-0 bg-surface-alt text-text3 border border-border tracking-wider uppercase"
          title="La canción de apertura marca el inicio oficial de la reunión"
        >
          FIJO
        </span>
      ) : (
        <button
          type="button"
          onClick={() => onToggleModo(fila.id)}
          className={`px-1.5 py-0.5 text-[9px] font-mono font-medium rounded cursor-pointer select-none transition-colors shrink-0 tracking-wider uppercase border ${
            esEstatico
              ? 'bg-blue-bg text-blue border-blue/30 hover:opacity-85'
              : 'bg-accent-muted-bg text-accent border-accent-muted-border hover:opacity-85'
          }`}
          title={`Modo: ${
            esEstatico ? 'ESTÁTICO (hora fija en reloj)' : 'DINÁMICO (cálculo en cascada)'
          }. Haz clic para alternar.`}
        >
          {esEstatico ? 'ESTÁTICO' : 'DINÁMICO'}
        </button>
      )}

      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => onOpenTimePicker?.(fila)}
          className={`w-15 sm:w-16 font-mono text-xs text-center rounded-md px-1 py-0.5 border transition-colors cursor-pointer flex items-center justify-center gap-1 group/btn ${
            esEstatico
              ? 'font-semibold bg-surface text-text1 border-border2 hover:border-accent shadow-2xs'
              : 'font-normal bg-surface-alt/60 text-text3 border-dashed border-border2 hover:border-text3 hover:text-text1'
          }`}
          title={
            esEstatico
              ? 'Hora estática fija. Haz clic para cambiar la hora con el reloj.'
              : 'Hora dinámica calculada. Haz clic para fijar una hora con el reloj.'
          }
        >
          <span>{fila.hora12}</span>
          <Clock className="w-2.5 h-2.5 opacity-35 group-hover/btn:opacity-100 transition-opacity text-accent shrink-0" />
        </button>
      </div>

      <span className="text-text1 flex items-center gap-2 min-w-0 flex-1 truncate text-xs">
        {dotColor && (
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: dotColor }}
          />
        )}
        <span className="truncate">{fila.titulo}</span>
      </span>
    </div>
  )
}

export default function Configuracion({ onNavigate, initialTab, onClearInitialTab }) {
  const { config, loading, saving, guardarConfiguracion } = useConfiguracion()
  const { toast, success, error: toastError } = useToast()
  const { confirm, confirmProps } = useConfirm()

  const [tabOverride, setTabOverride] = useState(null)
  const activeTab = tabOverride ?? resolveValidTab(initialTab)

  const [draftForm, setDraftForm] = useState(null)
  const form = useMemo(() => draftForm ?? buildFormFromConfig(config), [draftForm, config])
  const hasChanges = draftForm !== null
  const [timePickerTarget, setTimePickerTarget] = useState(null)

  function handleSelectTab(nextTab) {
    setTabOverride(nextTab)
    onClearInitialTab?.()
  }

  function updateForm(updater) {
    setDraftForm(prev => {
      const base = prev ?? buildFormFromConfig(config)
      return typeof updater === 'function' ? updater(base) : updater
    })
  }

  const aniosDisponibles = useMemo(() => {
    const currentYear = new Date().getFullYear()
    const set = new Set()
    for (let y = currentYear - 1; y <= currentYear + 3; y++) {
      set.add(String(y))
    }
    if (form.anioEnCurso && /^\d{4}$/.test(String(form.anioEnCurso).trim())) {
      set.add(String(form.anioEnCurso).trim())
    }
    return Array.from(set).sort((a, b) => Number(a) - Number(b))
  }, [form.anioEnCurso])

  function handleChange(campo, valor) {
    updateForm(prev => ({ ...prev, [campo]: valor }))
  }

  async function handleRestablecerEstandar() {
    const ok = await confirm({
      title: '¿Restablecer horarios estándar S-140?',
      message:
        'Se restaurarán los bloques estándar (Tesoros, SMT y Vida Cristiana) conservando la hora de inicio actual de la congregación.',
    })
    if (!ok) return

    updateForm(prev => ({
      ...prev,
      horaReunionEntreSemana: prev.horaReunionEntreSemana || '19:30',
      horarioModoTb: 'estatico',
      horarioOffsetSmt: 30,
      horarioModoSmt: 'dinamico',
      horarioOffsetCancionVc: 45,
      horarioOffsetVc: 50,
      horarioModoVc: 'estatico',
      margenTransicionMin: 1,
      duracionCierreMin: 8,
      horarioPersonalizadoFilas: null,
    }))
    success('Horarios estándar S-140 aplicados al simulador.')
  }

  async function handleSubmit(e) {
    e?.preventDefault?.()
    if (!hasChanges || saving) return

    const trimmedNombre = form.nombreCongregacion.trim()
    if (!trimmedNombre) {
      toastError('El nombre de la congregación no puede estar vacío.')
      return
    }

    const res = await guardarConfiguracion({
      ...form,
      nombreCongregacion: trimmedNombre,
    })

    if (res.ok) {
      setDraftForm(null)
      success('Ajustes guardados exitosamente.')
    } else {
      const isRls = res.error?.message?.toLowerCase().includes('row-level security')
      const msg = isRls
        ? 'Error de permisos RLS en Supabase: la tabla "configuracion" requiere la política de escritura para administradores.'
        : res.error?.message || 'Error desconocido'
      toastError('No se pudo guardar la configuración: ' + msg)
    }
  }

  function handleReset() {
    setDraftForm(null)
  }

  const simulacion = useMemo(() => simularCronogramaReunion(form), [form])

  const horaBaseLabel = useMemo(() => {
    const raw = form.horaReunionEntreSemana || '19:30'
    const h = parseInt(raw.split(':')[0] || '19', 10)
    const ampm = h >= 12 ? 'PM' : 'AM'
    return `${raw} (${formatHora12(raw)} ${ampm})`
  }, [form.horaReunionEntreSemana])

  const horaFinSemanaLabel = useMemo(() => {
    const raw = form.horaReunionFinSemana || '18:00'
    const h = parseInt(raw.split(':')[0] || '18', 10)
    const ampm = h >= 12 ? 'PM' : 'AM'
    return `${raw} (${formatHora12(raw)} ${ampm})`
  }, [form.horaReunionFinSemana])

  function handleToggleModoFila(filaId) {
    if (filaId === 'apertura_cancion') return
    const fila = simulacion?.filasDetalladas?.find(f => f.id === filaId)
    if (!fila) return

    const nuevoModo = fila.modo === 'estatico' ? 'dinamico' : 'estatico'

    updateForm(prev => {
      const prevCustom = { ...(prev.horarioPersonalizadoFilas || {}) }
      if (nuevoModo === 'dinamico') {
        prevCustom[filaId] = { modo: 'dinamico' }
      } else {
        prevCustom[filaId] = { modo: 'estatico', hora: fila.hora12 }
      }
      return {
        ...prev,
        horarioPersonalizadoFilas: prevCustom,
      }
    })
  }

  function handleHoraFilaChange(filaId, nuevaHoraStr) {
    if (!nuevaHoraStr || !nuevaHoraStr.trim()) return

    if (filaId === 'apertura_cancion') {
      const mins = parseHoraFlexible(nuevaHoraStr, form.horaReunionEntreSemana)
      const h24 = minutesToTime(mins)
      updateForm(prev => {
        const prevCustom = { ...(prev.horarioPersonalizadoFilas || {}) }
        delete prevCustom.apertura_cancion
        return {
          ...prev,
          horaReunionEntreSemana: h24,
          horarioPersonalizadoFilas: Object.keys(prevCustom).length > 0 ? prevCustom : null,
        }
      })
      return
    }

    updateForm(prev => {
      const prevCustom = { ...(prev.horarioPersonalizadoFilas || {}) }
      prevCustom[filaId] = {
        modo: 'estatico',
        hora: nuevaHoraStr.trim(),
      }
      return {
        ...prev,
        horarioPersonalizadoFilas: prevCustom,
      }
    })
  }

  function handleToggleSeccionModo(seccion) {
    const esEstaticoActual =
      seccion === 'TB'
        ? form.horarioModoTb === 'estatico'
        : seccion === 'SMT'
          ? form.horarioModoSmt === 'estatico'
          : form.horarioModoVc === 'estatico'

    const nuevoModo = esEstaticoActual ? 'dinamico' : 'estatico'
    const campoSeccion =
      seccion === 'TB'
        ? 'horarioModoTb'
        : seccion === 'SMT'
          ? 'horarioModoSmt'
          : 'horarioModoVc'

    updateForm(prev => {
      const prevCustom = { ...(prev.horarioPersonalizadoFilas || {}) }
      const filasDeSeccion =
        simulacion?.filasDetalladas?.filter(f => f.seccion === seccion) || []

      filasDeSeccion.forEach(f => {
        if (nuevoModo === 'estatico') {
          prevCustom[f.id] = { modo: 'estatico', hora: f.hora12 }
        } else {
          prevCustom[f.id] = { modo: 'dinamico' }
        }
      })

      return {
        ...prev,
        [campoSeccion]: nuevoModo,
        horarioPersonalizadoFilas: prevCustom,
      }
    })
  }

  function handleResetFilasCustom() {
    updateForm(prev => ({
      ...prev,
      horarioPersonalizadoFilas: null,
    }))
    success('Marcas de tiempo restablecidas al cálculo automático estándar.')
  }

  const cleanCongNombre = form.nombreCongregacion.trim() || 'Congregación'
  const cleanNombreArchivo = cleanCongNombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .replace(/_+/g, '_')

  const mesActualNum = String(new Date().getMonth() + 1).padStart(2, '0')

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-14">
      <Toast toast={toast} />
      <ConfirmDialog {...confirmProps} />

      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-2xl font-medium tracking-tight text-text1">
              Configuración
            </h1>
            <Badge variant="purple" size="sm">
              <Shield className="w-3 h-3" />
              <span>Administrador</span>
            </Badge>
            {hasChanges && (
              <Badge variant="warning" size="xs" dot>
                Cambios sin guardar
              </Badge>
            )}
          </div>
          <p className="text-xs text-text2 mt-1">
            Parámetros globales de la congregación, días de reunión base y cronograma oficial S-140.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {hasChanges && (
            <Button
              variant="outline"
              size="sm"
              icon={RotateCcw}
              onClick={handleReset}
              disabled={saving}
            >
              Descartar
            </Button>
          )}
          <Button
            variant="accent"
            size="sm"
            icon={Save}
            loading={saving}
            disabled={!hasChanges || saving}
            onClick={handleSubmit}
          >
            Guardar cambios
          </Button>
        </div>
      </div>

      {/* ── NAVEGACIÓN POR PESTAÑAS ── */}
      <div
        role="tablist"
        aria-label="Secciones de configuración"
        className="flex items-center gap-2 border-b border-border pb-1 overflow-x-auto whitespace-nowrap"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'general'}
          onClick={() => handleSelectTab('general')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer shrink-0 ${
            activeTab === 'general'
              ? 'bg-accent-muted-bg text-accent font-semibold'
              : 'text-text3 hover:text-text1 hover:bg-surface-alt'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Congregación y Reuniones</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'horarios'}
          onClick={() => handleSelectTab('horarios')}
          className={`flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer shrink-0 ${
            activeTab === 'horarios'
              ? 'bg-accent-muted-bg text-accent font-semibold'
              : 'text-text3 hover:text-text1 hover:bg-surface-alt'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Horarios y Tiempos S-140</span>
          {simulacion?.meta?.esExceso105Min && (
            <span
              className="w-2 h-2 rounded-full bg-amber-500"
              title="El cronograma supera 105 minutos"
            />
          )}
        </button>
      </div>

      {loading && !config ? (
        <SkeletonList rows={5} cols={2} />
      ) : activeTab === 'general' ? (
        /* ── PESTAÑA 1: CONGREGACIÓN Y REUNIONES ── */
        <ErrorBoundary title="Error al cargar la sección Congregación y Reuniones">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Identidad */}
              <div className="p-5 rounded-2xl bg-surface border border-border shadow-2xs space-y-4">
                <div className="flex items-center gap-2.5 pb-3 border-b border-border/80">
                  <div className="w-8 h-8 rounded-lg bg-accent-muted-bg text-accent flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-medium text-text1">
                      Identidad de la Congregación
                    </h2>
                    <p className="text-[11px] text-text3">
                      Datos oficiales impresos en el S-140 y reportes
                    </p>
                  </div>
                </div>

                <div className="space-y-3.5 text-xs">
                  <div>
                    <label
                      htmlFor="cfg-nombre-cong"
                      className="block text-xs font-medium text-text1 mb-1"
                    >
                      Nombre oficial de la congregación <span className="text-danger">*</span>
                    </label>
                    <Input
                      id="cfg-nombre-cong"
                      value={form.nombreCongregacion}
                      onChange={e => handleChange('nombreCongregacion', e.target.value)}
                      placeholder="Ej. Congregación del Recreo"
                      required
                    />
                    <span className="text-[11px] text-text3 mt-1 block">
                      Aparecerá en el encabezado de los programas y documentos descargados.
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-anio-curso"
                      className="block text-xs font-medium text-text1 mb-1"
                    >
                      Año de servicio activo
                    </label>
                    <Select
                      id="cfg-anio-curso"
                      value={form.anioEnCurso}
                      onChange={e => handleChange('anioEnCurso', e.target.value)}
                    >
                      {aniosDisponibles.map(a => (
                        <option key={a} value={a}>
                          Año {a}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <label
                      htmlFor="cfg-nombre-sc"
                      className="block text-xs font-medium text-text1 mb-1"
                    >
                      Superintendente de Circuito actual{' '}
                      <span className="text-text3 font-normal">(opcional)</span>
                    </label>
                    <Input
                      id="cfg-nombre-sc"
                      value={form.nombreSuperintendenteCircuito}
                      onChange={e =>
                        handleChange('nombreSuperintendenteCircuito', e.target.value)
                      }
                      placeholder="Ej. Alejandro Guanaco Giordani"
                    />
                    <span className="text-[11px] text-text3 mt-1 block">
                      Se autocompletará en las semanas agendadas como Visita del SC en el Calendario.
                    </span>
                  </div>
                </div>
              </div>

              {/* Días de reunión base + acceso a Calendario */}
              <div className="space-y-5">
                <div className="p-5 rounded-2xl bg-surface border border-border shadow-2xs space-y-4">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-border/80">
                    <div className="w-8 h-8 rounded-lg bg-blue-bg text-blue flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="font-display text-base font-medium text-text1">
                        Días de Reunión Base
                      </h2>
                      <p className="text-[11px] text-text3">
                        Agenda semanal ordinaria de la congregación
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-2">
                      <label
                        htmlFor="cfg-dia-entre"
                        className="block text-xs font-medium text-text1"
                      >
                        Entre semana (Vida y Ministerio)
                      </label>
                      <Select
                        id="cfg-dia-entre"
                        value={form.diaReunionEntreSemana}
                        onChange={e => handleChange('diaReunionEntreSemana', e.target.value)}
                      >
                        {DIAS_ENTRE_SEMANA.map(d => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </Select>
                      <button
                        type="button"
                        onClick={() => {
                          const raw = form.horaReunionEntreSemana || '19:30'
                          const h = parseInt(raw.split(':')[0] || '19', 10)
                          const ampm = h >= 12 ? 'PM' : 'AM'
                          setTimePickerTarget({
                            id: '__base_hora__',
                            titulo: 'Hora de inicio (Entre semana)',
                            hora12: formatHora12(raw),
                            hora24: raw,
                            horaCompleta: `${formatHora12(raw)} ${ampm}`,
                          })
                        }}
                        className="w-full h-8 px-2.5 rounded-lg border border-border2 bg-surface hover:bg-surface-alt/70 hover:border-accent text-text1 transition-colors flex items-center justify-between text-xs cursor-pointer shadow-2xs group"
                        title="Modificar la hora de entre semana"
                      >
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-blue shrink-0" />
                          <span className="font-mono font-medium text-text1 text-xs">
                            {horaBaseLabel}
                          </span>
                        </div>
                        <span className="text-[10px] text-text3 font-sans">Cambiar</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="cfg-dia-fin"
                        className="block text-xs font-medium text-text1"
                      >
                        Fin de semana (Pública y Atalaya)
                      </label>
                      <Select
                        id="cfg-dia-fin"
                        value={form.diaReunionFinSemana}
                        onChange={e => handleChange('diaReunionFinSemana', e.target.value)}
                      >
                        {DIAS_FIN_SEMANA.map(d => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </Select>
                      <button
                        type="button"
                        onClick={() => {
                          const raw = form.horaReunionFinSemana || '18:00'
                          const h = parseInt(raw.split(':')[0] || '18', 10)
                          const ampm = h >= 12 ? 'PM' : 'AM'
                          setTimePickerTarget({
                            id: '__base_hora_fin_semana__',
                            titulo: 'Hora de inicio (Fin de semana)',
                            hora12: formatHora12(raw),
                            hora24: raw,
                            horaCompleta: `${formatHora12(raw)} ${ampm}`,
                          })
                        }}
                        className="w-full h-8 px-2.5 rounded-lg border border-border2 bg-surface hover:bg-surface-alt/70 hover:border-accent text-text1 transition-colors flex items-center justify-between text-xs cursor-pointer shadow-2xs group"
                        title="Modificar la hora de fin de semana"
                      >
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-purple shrink-0" />
                          <span className="font-mono font-medium text-text1 text-xs">
                            {horaFinSemanaLabel}
                          </span>
                        </div>
                        <span className="text-[10px] text-text3 font-sans">Cambiar</span>
                      </button>
                    </div>
                  </div>

                  {/* Acceso contextual a Calendario de Eventos (reemplaza la pestaña duplicada) */}
                  <div className="pt-3 border-t border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2 text-[11px] text-text2">
                      <CalendarDays className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                      <span>
                        ¿Asambleas, visitas del SC o traslados de reunión? Gestionalos desde{' '}
                        <strong className="font-medium text-text1">Calendario de Eventos</strong>.
                      </span>
                    </div>
                    <Button
                      variant="outline"
                      size="xs"
                      iconRight={ArrowRight}
                      className="shrink-0 self-start sm:self-auto"
                      onClick={() => onNavigate?.('calendario')}
                    >
                      Abrir Calendario
                    </Button>
                  </div>
                </div>

                {/* Previsualización del nombre del archivo S-140 */}
                <div className="p-4 rounded-2xl bg-surface-alt/50 border border-border text-xs font-mono space-y-1">
                  <span className="text-[10px] text-text3 font-sans uppercase font-semibold">
                    Nombre de archivo Word S-140 generado:
                  </span>
                  <span className="text-text1 block text-xs font-medium truncate">
                    {`S-140_${cleanNombreArchivo}_${
                      form.anioEnCurso || new Date().getFullYear()
                    }-${mesActualNum}.docx`}
                  </span>
                </div>
              </div>
            </div>
          </form>
        </ErrorBoundary>
      ) : (
        /* ── PESTAÑA 2: HORARIOS Y TIEMPOS S-140 ── */
        <ErrorBoundary title="Error al cargar la sección de Horarios y Tiempos">
          <div className="space-y-6">
            {/* Barra superior del simulador S-140 */}
            <div className="p-4 rounded-2xl bg-surface border border-border shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <div>
                  <label
                    htmlFor="cfg-hora-inicio-s140"
                    className="block text-[11px] font-medium text-text3 uppercase tracking-wider mb-1"
                  >
                    Inicio entre semana
                  </label>
                  <button
                    id="cfg-hora-inicio-s140"
                    type="button"
                    onClick={() => {
                      const raw = form.horaReunionEntreSemana || '19:30'
                      const h = parseInt(raw.split(':')[0] || '19', 10)
                      const ampm = h >= 12 ? 'PM' : 'AM'
                      setTimePickerTarget({
                        id: '__base_hora__',
                        titulo: 'Hora de inicio (Entre semana)',
                        hora12: formatHora12(raw),
                        hora24: raw,
                        horaCompleta: `${formatHora12(raw)} ${ampm}`,
                      })
                    }}
                    className="h-9 px-3 rounded-lg border border-border2 bg-surface hover:bg-surface-alt/70 hover:border-accent text-text1 transition-colors flex items-center gap-2 cursor-pointer shadow-2xs group"
                    title="Modificar hora de inicio (sincronizada con Reuniones Base)"
                  >
                    <Clock className="w-4 h-4 text-blue shrink-0" />
                    <span className="font-mono font-semibold text-text1 text-xs sm:text-sm">
                      {horaBaseLabel}
                    </span>
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="cfg-margen-partes"
                    className="block text-[11px] font-medium text-text3 uppercase tracking-wider mb-1"
                  >
                    Margen entre partes
                  </label>
                  <Select
                    id="cfg-margen-partes"
                    value={String(form.margenTransicionMin)}
                    onChange={e => handleChange('margenTransicionMin', Number(e.target.value))}
                  >
                    <option value="0">0 min (Sin margen)</option>
                    <option value="1">+1 min (Estándar oficial)</option>
                    <option value="2">+2 min (Holgado)</option>
                  </Select>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start md:self-auto flex-wrap">
                <Button
                  variant="outline"
                  size="xs"
                  icon={RotateCcw}
                  onClick={handleRestablecerEstandar}
                  title="Restaurar bloques estándar preservando tu hora de inicio actual"
                >
                  Restablecer estándar
                </Button>
                {form.horarioPersonalizadoFilas &&
                  Object.keys(form.horarioPersonalizadoFilas).length > 0 && (
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={handleResetFilasCustom}
                      className="text-text3 hover:text-danger text-[11px]"
                      title="Quitar marcas manuales por fila y usar cálculo automático"
                    >
                      Limpiar ajustes de fila
                    </Button>
                  )}
              </div>
            </div>

            {/* Lienzo S-140 compacto */}
            <div className="p-4 sm:p-6 rounded-2xl bg-surface border border-border shadow-2xs max-w-2xl mx-auto space-y-4 font-sans">
              <div className="border-b-2 border-text1 pb-2 flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
                  <span className="font-display font-semibold text-base text-text1 truncate">
                    {cleanCongNombre}
                  </span>
                  <span className="font-display text-sm text-text2">
                    Programa para la reunión de entre semana
                  </span>
                </div>
                <span className="text-[11px] font-mono text-text3 shrink-0">
                  Simulador S-140
                </span>
              </div>

              <div className="text-xs font-bold text-text2 uppercase tracking-wide">
                Semana de ejemplo (estructura estándar)
              </div>

              {/* Apertura */}
              <div className="space-y-1 text-xs py-1">
                {(simulacion?.filasDetalladas?.filter(f => f.seccion === 'APERTURA') || []).map(
                  f => (
                    <FilaHorarioS140
                      key={f.id}
                      fila={f}
                      onToggleModo={handleToggleModoFila}
                      onOpenTimePicker={item => setTimePickerTarget(item)}
                      dotColor="var(--color-text3)"
                    />
                  )
                )}
              </div>

              {/* Bloque Tesoros de la Biblia */}
              <div className="rounded-xl overflow-hidden border border-[#3A7E89]/30 shadow-2xs">
                <div className="bg-[#3A7E89] text-white px-3 py-1.5 flex items-center justify-between text-xs font-semibold tracking-wider">
                  <div className="flex items-center gap-2">
                    <img src={tesorosIcon} alt="" className="w-4 h-4 object-contain shrink-0" />
                    <span className="font-bold text-[11px] sm:text-xs tracking-wider uppercase text-white">
                      TESOROS DE LA BIBLIA
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleSeccionModo('TB')}
                    className={`text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full cursor-pointer transition-colors border ${
                      form.horarioModoTb === 'estatico'
                        ? 'bg-white/25 hover:bg-white/35 text-white font-bold border-white/40'
                        : 'bg-white/10 hover:bg-white/20 text-white/90 font-medium border-white/25'
                    }`}
                    title="Alternar toda la sección entre Estático y Dinámico"
                  >
                    {form.horarioModoTb === 'estatico' ? 'ESTÁTICO (25 min)' : 'DINÁMICO'}
                  </button>
                </div>

                <div className="p-2.5 bg-[#3A7E89]/6 dark:bg-[#3A7E89]/12 space-y-0.5 text-xs">
                  {(simulacion?.filasDetalladas?.filter(f => f.seccion === 'TB') || []).map(f => (
                    <FilaHorarioS140
                      key={f.id}
                      fila={f}
                      onToggleModo={handleToggleModoFila}
                      onOpenTimePicker={item => setTimePickerTarget(item)}
                    />
                  ))}
                </div>
              </div>

              {/* Bloque Seamos Mejores Maestros */}
              <div className="rounded-xl overflow-hidden border border-[#D58E00]/35 shadow-2xs">
                <div className="bg-[#D58E00] text-white px-3 py-1.5 flex items-center justify-between text-xs font-semibold tracking-wider">
                  <div className="flex items-center gap-2">
                    <img src={smtIcon} alt="" className="w-4 h-4 object-contain shrink-0" />
                    <span className="font-bold text-[11px] sm:text-xs tracking-wider uppercase text-white">
                      SEAMOS MEJORES MAESTROS
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleSeccionModo('SMT')}
                    className={`text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full cursor-pointer transition-colors border ${
                      form.horarioModoSmt === 'estatico'
                        ? 'bg-white/25 hover:bg-white/35 text-white font-bold border-white/40'
                        : 'bg-white/10 hover:bg-white/20 text-white/90 font-medium border-white/25'
                    }`}
                    title="Alternar toda la sección SMT entre Estático y Dinámico"
                  >
                    {form.horarioModoSmt === 'estatico'
                      ? `ESTÁTICO (+${form.horarioOffsetSmt}m)`
                      : 'DINÁMICO'}
                  </button>
                </div>

                <div className="p-2.5 bg-[#D58E00]/6 dark:bg-[#D58E00]/12 space-y-0.5 text-xs">
                  {(simulacion?.filasDetalladas?.filter(f => f.seccion === 'SMT') || []).map(f => (
                    <FilaHorarioS140
                      key={f.id}
                      fila={f}
                      onToggleModo={handleToggleModoFila}
                      onOpenTimePicker={item => setTimePickerTarget(item)}
                    />
                  ))}
                </div>
              </div>

              {/* Bloque Nuestra Vida Cristiana */}
              <div className="rounded-xl overflow-hidden border border-[#BE2D11]/35 shadow-2xs">
                <div className="bg-[#BE2D11] text-white px-3 py-1.5 flex items-center justify-between text-xs font-semibold tracking-wider">
                  <div className="flex items-center gap-2">
                    <img src={nvcIcon} alt="" className="w-4 h-4 object-contain shrink-0" />
                    <span className="font-bold text-[11px] sm:text-xs tracking-wider uppercase text-white">
                      NUESTRA VIDA CRISTIANA
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleSeccionModo('VC')}
                    className={`text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full cursor-pointer transition-colors border ${
                      form.horarioModoVc === 'estatico'
                        ? 'bg-white/25 hover:bg-white/35 text-white font-bold border-white/40'
                        : 'bg-white/10 hover:bg-white/20 text-white/90 font-medium border-white/25'
                    }`}
                    title="Alternar toda la sección VC entre Estático y Dinámico"
                  >
                    {form.horarioModoVc === 'estatico'
                      ? `ESTÁTICO (+${form.horarioOffsetVc}m)`
                      : 'DINÁMICO'}
                  </button>
                </div>

                <div className="p-2.5 bg-[#BE2D11]/6 dark:bg-[#BE2D11]/12 space-y-0.5 text-xs">
                  {(simulacion?.filasDetalladas?.filter(f => f.seccion === 'VC') || []).map(f => (
                    <FilaHorarioS140
                      key={f.id}
                      fila={f}
                      onToggleModo={handleToggleModoFila}
                      onOpenTimePicker={item => setTimePickerTarget(item)}
                      dotColor={f.id === 'vc_cancion' ? 'var(--color-text3)' : null}
                    />
                  ))}
                </div>
              </div>

              {/* Cierre */}
              <div className="space-y-0.5 text-xs py-1 border-t border-border">
                {(simulacion?.filasDetalladas?.filter(f => f.seccion === 'CIERRE') || []).map(
                  f => (
                    <FilaHorarioS140
                      key={f.id}
                      fila={f}
                      onToggleModo={handleToggleModoFila}
                      onOpenTimePicker={item => setTimePickerTarget(item)}
                      dotColor="var(--color-text3)"
                    />
                  )
                )}
              </div>

              {/* Medidor de los 105 minutos */}
              <div className="mt-4 pt-3 border-t border-border space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-text2">Duración estimada:</span>
                    <span className="font-mono font-bold text-text1">
                      {simulacion?.meta?.duracionTotalMin} min
                    </span>
                    <span className="text-text3 text-[11px]">
                      (~{Math.floor((simulacion?.meta?.duracionTotalMin || 0) / 60)}h{' '}
                      {(simulacion?.meta?.duracionTotalMin || 0) % 60}m)
                    </span>
                    <span className="text-text3 text-[11px]">•</span>
                    <span className="text-text3 text-[11px]">
                      Concluye a las{' '}
                      <strong className="font-mono font-semibold text-text1">
                        {simulacion?.meta?.horaFin}
                      </strong>
                    </span>
                  </div>

                  {!simulacion?.meta?.esExceso105Min ? (
                    <Badge variant="success" size="xs" dot>
                      Dentro de pauta (≤ 105 min)
                    </Badge>
                  ) : (
                    <Badge variant="warning" size="xs">
                      Excede +{simulacion?.meta?.diferencia105Min} min
                    </Badge>
                  )}
                </div>

                <div className="w-full h-1.5 rounded-full bg-surface-alt overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 rounded-full ${
                      !simulacion?.meta?.esExceso105Min ? 'bg-accent' : 'bg-amber'
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(((simulacion?.meta?.duracionTotalMin || 0) / 105) * 100)
                      )}%`,
                    }}
                  />
                </div>

                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-alt/60 border border-border text-xs">
                  <Info className="w-4 h-4 text-blue shrink-0 mt-0.5" />
                  <p className="text-[11px] leading-relaxed text-text2">
                    Haz clic en las etiquetas{' '}
                    <span className="font-mono font-semibold text-text1 uppercase">Estático</span>{' '}
                    o{' '}
                    <span className="font-mono font-semibold text-text1 uppercase">Dinámico</span>{' '}
                    de cada parte para definir cómo se calculan las horas, o en la hora para
                    ajustarla con el reloj interactivo.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </ErrorBoundary>
      )}

      <TimePickerModal
        isOpen={!!timePickerTarget}
        onClose={() => setTimePickerTarget(null)}
        initialTime={timePickerTarget?.horaCompleta || timePickerTarget?.hora12 || '19:00'}
        baseHourStr={
          timePickerTarget?.id === '__base_hora_fin_semana__'
            ? form.horaReunionFinSemana || '18:00'
            : form.horaReunionEntreSemana || '19:00'
        }
        title="Seleccionar hora"
        subtitle={timePickerTarget?.titulo}
        onConfirm={timeResult => {
          if (!timePickerTarget) return
          if (
            timePickerTarget.id === '__base_hora__' ||
            timePickerTarget.id === 'apertura_cancion'
          ) {
            updateForm(prev => {
              const prevCustom = { ...(prev.horarioPersonalizadoFilas || {}) }
              delete prevCustom.apertura_cancion
              return {
                ...prev,
                horaReunionEntreSemana: timeResult.hora24,
                horarioPersonalizadoFilas:
                  Object.keys(prevCustom).length > 0 ? prevCustom : null,
              }
            })
          } else if (timePickerTarget.id === '__base_hora_fin_semana__') {
            handleChange('horaReunionFinSemana', timeResult.hora24)
          } else {
            handleHoraFilaChange(timePickerTarget.id, timeResult.hora12)
          }
          setTimePickerTarget(null)
        }}
      />
    </div>
  )
}
