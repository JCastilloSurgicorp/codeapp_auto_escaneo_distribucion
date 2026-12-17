import { useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { instalar, useInstalacion } from '../logic/instalacion'

/** Botón para instalar la app. No aparece si ya está instalada o si el navegador no lo permite. */
export function InstalarApp() {
  const modo = useInstalacion()
  const [ayuda, setAyuda] = useState(false)
  if (!modo) return null
  return (
    <>
      <button type="button" className="btn btn-ghost btn-instalar" onClick={() => (modo === 'ios' ? setAyuda(true) : void instalar())}>
        📲 Instalar aplicación
      </button>
      {ayuda && (
        <div className="modal-backdrop" role="presentation" onClick={() => setAyuda(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ios-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="ios-title">Instalar en iPhone o iPad</h2>
            <ol className="pasos">
              <li>Toque <strong>Compartir</strong> en la barra del navegador.</li>
              <li>Elija <strong>Agregar a inicio</strong>.</li>
              <li>Toque <strong>Agregar</strong>.</li>
            </ol>
            <div className="modal-actions">
              <button type="button" className="btn btn-primary" onClick={() => setAyuda(false)}>Entendido</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

const CADA_HORA = 60 * 60 * 1000

/** Aviso de versión nueva. La actualiza el usuario, para no perder la lista de documentos escaneados. */
export function Actualizacion() {
  const {
    needRefresh: [hayVersion, setHayVersion],
    updateServiceWorker,
  } = useRegisterSW({
    // La app instalada puede quedar abierta días: se busca una versión nueva cada hora.
    onRegisteredSW: (_url, registro) => {
      if (registro) setInterval(() => navigator.onLine && void registro.update().catch(() => undefined), CADA_HORA)
    },
  })
  if (!hayVersion) return null
  return (
    <div className="actualizar" role="status">
      <span>Hay una versión nueva de la app.</span>
      <button type="button" className="btn btn-ghost" onClick={() => setHayVersion(false)}>Después</button>
      <button type="button" className="btn btn-primary" onClick={() => void updateServiceWorker(true)}>Actualizar</button>
    </div>
  )
}
