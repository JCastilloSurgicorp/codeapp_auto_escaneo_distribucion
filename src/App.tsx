import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Cr3bb_pa_movilsService } from './generated/services/Cr3bb_pa_movilsService'
import { Cr3bb_pa_personaldistribucionsService } from './generated/services/Cr3bb_pa_personaldistribucionsService'
import type { Cr3bb_pa_movils } from './generated/models/Cr3bb_pa_movilsModel'
import type { Cr3bb_pa_personaldistribucions } from './generated/models/Cr3bb_pa_personaldistribucionsModel'
import { validateScan } from './services/scanValidation'
import { assignDelivery } from './services/assignDelivery'
import type { AssignSummary, ScannedDoc, ScannedTipo, ToastMessage } from './lib/types'
import './App.css'

const TIPO_DOC_LABEL: Record<ScannedTipo, string> = {
  FACTURA: 'Factura',
  BOLETA: 'Boleta',
  GUIA_OC: 'O.C. (Orden Compra)',
  GUIA_ID: 'Guía con ID',
}

function statusTone(estatus: string): string {
  const e = estatus.trim().toLowerCase()
  if (e.includes('ruta')) return 'ruta'
  if (e.includes('programado') || e.includes('emitido') || e.includes('virtual')) return 'ok'
  if (e.includes('pendiente') || e.includes('guía generada') || e.includes('guia generada')) {
    return 'pendiente'
  }
  if (e.includes('recojo') || e.includes('internado')) return 'proceso'
  return 'default'
}

function App() {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [scanValue, setScanValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [docs, setDocs] = useState<ScannedDoc[]>([])
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [showAssign, setShowAssign] = useState(false)
  const [assignSummary, setAssignSummary] = useState<AssignSummary | null>(null)
  const [vehiculos, setVehiculos] = useState<Cr3bb_pa_movils[]>([])
  const [auxiliares, setAuxiliares] = useState<Cr3bb_pa_personaldistribucions[]>([])
  const [vehiculoId, setVehiculoId] = useState('')
  const [auxiliarId, setAuxiliarId] = useState('')
  const [assigning, setAssigning] = useState(false)

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    setToast({ type, text })
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 4500)
    return () => window.clearTimeout(t)
  }, [toast])

  useEffect(() => {
    const loadLookups = async () => {
      try {
        const [moviles, personal] = await Promise.all([
          Cr3bb_pa_movilsService.getAll({
            filter: 'statecode eq 0',
            orderBy: ['cr3bb_name asc'],
            select: ['cr3bb_pa_movilid', 'cr3bb_name'],
            top: 250,
          }),
          Cr3bb_pa_personaldistribucionsService.getAll({
            filter: 'statecode eq 0',
            orderBy: ['cr3bb_name asc'],
            select: ['cr3bb_pa_personaldistribucionid', 'cr3bb_name'],
            top: 250,
          }),
        ])
        setVehiculos(moviles.data ?? [])
        setAuxiliares(personal.data ?? [])
      } catch (err) {
        console.error(err)
        notify('error', 'No se pudieron cargar vehículos/auxiliares (abre la app con Local Play)')
      }
    }
    void loadLookups()
  }, [notify])

  const processScan = async () => {
    if (busy) return
    setBusy(true)
    try {
      const result = await validateScan(scanValue)
      if (!result.ok) {
        notify('error', result.message)
        return
      }

      const duplicate = docs.some((d) => d.nroDocumento === result.doc.nroDocumento)
      if (duplicate) {
        notify('warning', `El documento ${result.doc.nroDocumento} ya está en la colección.`)
        return
      }

      if (result.doc.idOc && docs.some((d) => d.idOc === result.doc.idOc)) {
        notify(
          'warning',
          `⚠️ El ID/OC ${result.doc.idOc} ya tiene documentos en la colección. Se agregará igualmente.`,
        )
      } else {
        notify('success', `Documento ${result.doc.nroDocumento} agregado a la colección.`)
      }

      setDocs((prev) => [
        ...prev,
        { ...result.doc, id: crypto.randomUUID() },
      ])
    } finally {
      setBusy(false)
      setScanValue('')
      // next tick: el input ya no está disabled por busy
      window.requestAnimationFrame(() => {
        inputRef.current?.focus()
      })
    }
  }

  const removeDoc = (id: string) => {
    setDocs((prev) => prev.filter((d) => d.id !== id))
  }

  const confirmAssign = async () => {
    setAssigning(true)
    try {
      const vehiculoName =
        vehiculos.find((v) => v.cr3bb_pa_movilid === vehiculoId)?.cr3bb_name ?? vehiculoId
      const auxiliarName =
        auxiliares.find((a) => a.cr3bb_pa_personaldistribucionid === auxiliarId)?.cr3bb_name ??
        auxiliarId

      const result = await assignDelivery({
        docs,
        vehiculoId,
        auxiliarId,
        vehiculoName,
        auxiliarName,
      })
      if (!result.ok) {
        notify('error', result.message)
        return
      }

      setAssignSummary(result.summary)
      setDocs([])
      setVehiculoId('')
      setAuxiliarId('')
      setShowAssign(false)
    } finally {
      setAssigning(false)
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>Modo Escaneo</h1>
          <p>Escanea documentos y asigna entrega</p>
        </div>
      </header>

      <main className="app-main">
        <section className="panel scan-panel">
          <h2>Escanea un código QR</h2>
          <label className="sr-only" htmlFor={inputId}>
            Código escaneado
          </label>
          <input
            id={inputId}
            ref={inputRef}
            className="scan-input"
            value={scanValue}
            onChange={(e) => setScanValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void processScan()
              }
            }}
            placeholder="Escanea QR ó ingresa el código..."
            disabled={busy}
            autoFocus
          />
          <p className="hint">El sistema clasificará automáticamente el tipo de documento</p>
          <button type="button" className="btn btn-secondary" onClick={() => inputRef.current?.focus()}>
            Empezar
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void processScan()}
            disabled={busy || !scanValue.trim()}
          >
            {busy ? 'Validando…' : 'Agregar documento'}
          </button>

          <hr className="divider" />
          <h3>Tipos de Documentos</h3>
          <div className="type-chips">
            <span className="chip chip-guia">Guía con ID</span>
            <span className="chip chip-oc">O.C. (Orden Compra)</span>
            <span className="chip chip-factura">Factura</span>
          </div>
        </section>

        <section className="panel list-panel">
          <h2>Documentos Válidos ({docs.length})</h2>
          <div className={`list-box ${docs.length === 0 ? 'empty' : ''}`}>
            {docs.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon" aria-hidden>
                  📦
                </div>
                <p>Escanea documentos para comenzar</p>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>N° Documento</th>
                    <th>Tipo</th>
                    <th>ID / OC</th>
                    <th>Estatus</th>
                    <th>Válido</th>
                    <th>Eliminar</th>
                  </tr>
                </thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id}>
                      <td>{d.nroDocumento}</td>
                      <td>
                        <span className={`doc-type doc-type-${d.tipoDocumento.toLowerCase()}`}>
                          {TIPO_DOC_LABEL[d.tipoDocumento]}
                        </span>
                      </td>
                      <td>{d.idOc || '-'}</td>
                      <td>
                        <span className={`status-pill status-${statusTone(d.estatus)}`}>
                          {d.estatus}
                        </span>
                      </td>
                      <td>{d.valido}</td>
                      <td>
                        <button type="button" className="btn btn-danger" onClick={() => removeDoc(d.id)}>
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <button
            type="button"
            className="btn btn-primary btn-wide"
            disabled={docs.length === 0}
            onClick={() => setShowAssign(true)}
          >
            Asignar Entrega ({docs.length})
          </button>
        </section>
      </main>

      {showAssign && (
        <div className="modal-backdrop" role="presentation" onClick={() => setShowAssign(false)}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="assign-title">Asignar Documentos</h2>
            <p className="modal-sub">({docs.length}) documentos agregados</p>
            <hr className="divider" />

            <label htmlFor="vehiculo">Seleccionar Vehículo</label>
            <select
              id="vehiculo"
              value={vehiculoId}
              onChange={(e) => setVehiculoId(e.target.value)}
            >
              <option value="">Elegir un Vehículo</option>
              {vehiculos.map((v) => (
                <option key={v.cr3bb_pa_movilid} value={v.cr3bb_pa_movilid}>
                  {v.cr3bb_name}
                </option>
              ))}
            </select>

            <label htmlFor="auxiliar">Asignar Auxiliar</label>
            <select
              id="auxiliar"
              value={auxiliarId}
              onChange={(e) => setAuxiliarId(e.target.value)}
            >
              <option value="">Elegir un Auxiliar</option>
              {auxiliares.map((a) => (
                <option key={a.cr3bb_pa_personaldistribucionid} value={a.cr3bb_pa_personaldistribucionid}>
                  {a.cr3bb_name}
                </option>
              ))}
            </select>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setShowAssign(false)
                  setVehiculoId('')
                  setAuxiliarId('')
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={assigning}
                onClick={() => void confirmAssign()}
              >
                {assigning ? 'Asignando…' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {assignSummary && (
        <div className="modal-backdrop" role="presentation">
          <div
            className="modal modal-summary"
            role="dialog"
            aria-modal="true"
            aria-labelledby="summary-title"
          >
            <h2 id="summary-title">Asignación completada</h2>
            <p className="modal-sub">
              Se asignaron <strong>{assignSummary.total}</strong> documento
              {assignSummary.total === 1 ? '' : 's'}
            </p>

            <div className="summary-meta">
              <div>
                <span className="summary-label">Vehículo</span>
                <span>{assignSummary.vehiculo}</span>
              </div>
              <div>
                <span className="summary-label">Auxiliar</span>
                <span>{assignSummary.auxiliar}</span>
              </div>
            </div>

            <div className="summary-table-wrap">
              <table className="summary-table">
                <thead>
                  <tr>
                    <th>Documento</th>
                    <th>Tipo</th>
                    <th>ID / OC</th>
                    <th>Estatus anterior</th>
                    <th>Nuevo estatus</th>
                  </tr>
                </thead>
                <tbody>
                  {assignSummary.items.map((item) => (
                    <tr key={`${item.tipoDocumento}-${item.nroDocumento}-${item.idOc}`}>
                      <td>{item.nroDocumento}</td>
                      <td>{item.tipoLabel}</td>
                      <td>{item.idOc || '—'}</td>
                      <td>{item.estatusAnterior}</td>
                      <td>
                        <span className={`status-pill status-${statusTone(item.estatusNuevo)}`}>
                          {item.estatusNuevo}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setAssignSummary(null)
                  inputRef.current?.focus()
                }}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className={`toast toast-${toast.type}`}>{toast.text}</div>}
    </div>
  )
}

export default App
