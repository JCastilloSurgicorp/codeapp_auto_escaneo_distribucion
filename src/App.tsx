import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Actualizacion, InstalarApp } from './components/Pwa'
import { errorText } from './data/api'
import { autoEscaneo } from './data/autoEscaneo'
import { Login } from './Login'
import { sesion, useSesion } from './state/sesion'
import type { AssignSummary, Opcion, ScannedDoc, ScannedTipo, ToastMessage, Usuario } from './lib/types'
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

export default function App() {
  const estado = useSesion()
  if (estado.estado === 'cerrada') return <Login />
  return (
    <>
      <Escaneo />
      {estado.estado === 'vencida' && <Login vencida={estado.usuario} />}
    </>
  )
}

function Escaneo() {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [scanValue, setScanValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [docs, setDocs] = useState<ScannedDoc[]>([])
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const [showAssign, setShowAssign] = useState(false)
  const [assignSummary, setAssignSummary] = useState<AssignSummary | null>(null)
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [vehiculos, setVehiculos] = useState<Opcion[]>([])
  const [auxiliares, setAuxiliares] = useState<Opcion[]>([])
  const [vehiculoId, setVehiculoId] = useState('')
  const [auxiliarId, setAuxiliarId] = useState('')
  const [assigning, setAssigning] = useState(false)

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    setToast({ type, text })
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), toast.type === 'error' ? 8000 : 4500)
    return () => window.clearTimeout(t)
  }, [toast])

  // Al abrir: usuario, su permiso y las listas del formulario de asignación
  useEffect(() => {
    let vigente = true
    const cargar = async () => {
      try {
        const u = await autoEscaneo.usuario()
        if (!vigente) return
        setUsuario(u)
        if (!u.puede_usar) return
        const c = await autoEscaneo.catalogos()
        if (!vigente) return
        setVehiculos(c.vehiculos)
        setAuxiliares(c.auxiliares)
      } catch (err) {
        if (vigente) notify('error', `No se pudieron cargar vehículos y auxiliares: ${errorText(err)}`)
      }
    }
    void cargar()
    return () => {
      vigente = false
    }
  }, [notify])

  const enfocar = () => {
    // siguiente cuadro: el input ya no está deshabilitado por busy
    window.requestAnimationFrame(() => inputRef.current?.focus())
  }

  const processScan = async () => {
    if (busy || !scanValue.trim()) return
    setBusy(true)
    try {
      const doc = await autoEscaneo.escanear(scanValue)
      if (docs.some((d) => d.numero === doc.numero)) {
        notify('warning', `El documento ${doc.numero} ya está en la colección.`)
        return
      }
      if (doc.id_oc && docs.some((d) => d.id_oc === doc.id_oc)) {
        notify('warning', `⚠️ El ID/OC ${doc.id_oc} ya tiene documentos en la colección. Se agregará igualmente.`)
      } else {
        notify('success', `Documento ${doc.numero} agregado a la colección.`)
      }
      setDocs((prev) => [...prev, { ...doc, key: crypto.randomUUID(), fechaEscaneado: new Date().toISOString() }])
    } catch (err) {
      notify('error', `❌ ${errorText(err)}`)
    } finally {
      setBusy(false)
      setScanValue('')
      enfocar()
    }
  }

  const removeDoc = (key: string) => {
    setDocs((prev) => prev.filter((d) => d.key !== key))
  }

  const cerrarAsignar = () => {
    setShowAssign(false)
    setVehiculoId('')
    setAuxiliarId('')
  }

  const confirmAssign = async () => {
    if (!vehiculoId) return notify('error', '❌ Debes seleccionar un vehículo')
    if (!auxiliarId) return notify('error', '❌ Debes seleccionar un auxiliar')
    setAssigning(true)
    try {
      const resumen = await autoEscaneo.asignar(docs, Number(vehiculoId), Number(auxiliarId))
      setAssignSummary(resumen)
      setDocs([])
      cerrarAsignar()
    } catch (err) {
      // No se guardó nada: la lista queda igual para quitar el documento que falló y volver a intentar
      notify('error', `❌ No se asignó ningún documento. ${errorText(err)}`)
    } finally {
      setAssigning(false)
    }
  }

  const sinPermiso = usuario !== null && !usuario.puede_usar

  return (
    <div className="app-shell">
      <Actualizacion />
      <header className="app-header">
        <div>
          <h1>Modo Escaneo</h1>
          <p>Escanea documentos y asigna entrega</p>
        </div>
        <div className="header-user">
          <InstalarApp />
          {usuario && <span className="user-name">{usuario.nombre}</span>}
          <button type="button" className="btn btn-ghost" onClick={() => sesion.cerrar()}>
            Cerrar sesión
          </button>
        </div>
      </header>

      {sinPermiso ? (
        <main className="app-main app-main-single">
          <section className="panel">
            <h2>Sin acceso</h2>
            <p className="hint">
              Su usuario no tiene permiso para usar Distribución - Auto Escaneo. Pida a soporte que lo agregue al grupo
              DistribucionAutoEscaneo_App.
            </p>
          </section>
        </main>
      ) : (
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
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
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
                      <th className="col-valido">Válido</th>
                      <th>Eliminar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {docs.map((d) => (
                      <tr key={d.key}>
                        <td>{d.numero}</td>
                        <td>
                          <span className={`doc-type doc-type-${d.tipo.toLowerCase()}`}>{TIPO_DOC_LABEL[d.tipo]}</span>
                        </td>
                        <td>{d.id_oc || '-'}</td>
                        <td>
                          <span className={`status-pill status-${statusTone(d.estatus)}`}>{d.estatus}</span>
                        </td>
                        <td className="col-valido">Sí</td>
                        <td>
                          <button type="button" className="btn btn-danger" onClick={() => removeDoc(d.key)}>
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
      )}

      {showAssign && (
        <div className="modal-backdrop" role="presentation" onClick={() => !assigning && setShowAssign(false)}>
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
            <select id="vehiculo" value={vehiculoId} onChange={(e) => setVehiculoId(e.target.value)}>
              <option value="">Elegir un Vehículo</option>
              {vehiculos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nombre}
                </option>
              ))}
            </select>

            <label htmlFor="auxiliar">Asignar Auxiliar</label>
            <select id="auxiliar" value={auxiliarId} onChange={(e) => setAuxiliarId(e.target.value)}>
              <option value="">Elegir un Auxiliar</option>
              {auxiliares.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </select>

            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" disabled={assigning} onClick={cerrarAsignar}>
                Cancelar
              </button>
              <button type="button" className="btn btn-primary" disabled={assigning} onClick={() => void confirmAssign()}>
                {assigning ? 'Asignando…' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {assignSummary && (
        <div className="modal-backdrop" role="presentation">
          <div className="modal modal-summary" role="dialog" aria-modal="true" aria-labelledby="summary-title">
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
                    <tr key={`${item.tipo}-${item.numero}-${item.id_oc}`}>
                      <td>{item.numero}</td>
                      <td>{item.tipo_nombre}</td>
                      <td>{item.id_oc || '—'}</td>
                      <td>{item.estatus_anterior}</td>
                      <td>
                        <span className={`status-pill status-${statusTone(item.estatus_nuevo)}`}>{item.estatus_nuevo}</span>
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

      {toast && (
        <div className={`toast toast-${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
          {toast.text}
        </div>
      )}
    </div>
  )
}
