import { useState, type FormEvent } from 'react'
import logo from './assets/logo-surgicorp.png'
import { InstalarApp } from './components/Pwa'
import { errorText, iniciarSesion } from './data/api'
import { sesion } from './state/sesion'

/** Con `vencida` se muestra encima de la pantalla: al volver a entrar se conserva la lista de documentos. */
export function Login({ vencida }: { vencida?: string }) {
  const [usuario, setUsuario] = useState(vencida ?? '')
  const [clave, setClave] = useState('')
  const [verClave, setVerClave] = useState(false)
  const [error, setError] = useState(vencida ? 'La sesión expiró. Ingrese su contraseña para continuar.' : '')
  const [busy, setBusy] = useState(false)
  const completo = usuario.trim() !== '' && clave !== ''

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!completo || busy) return
    setBusy(true)
    setError('')
    try {
      await iniciarSesion(usuario.trim(), clave)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <div className={vencida ? 'modal-backdrop' : 'login'}>
      <form className="modal login-card" onSubmit={enviar} noValidate>
        <img src={logo} alt="Surgicorp" className="login-logo" />
        <h1>Modo Escaneo</h1>
        <p className="modal-sub">Distribución · Ingrese con su usuario y contraseña</p>
        <label htmlFor="usuario">Usuario</label>
        <input
          id="usuario"
          className="scan-input"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={usuario}
          readOnly={!!vencida}
          onChange={(e) => setUsuario(e.target.value)}
        />
        <label htmlFor="clave">Contraseña</label>
        <div className="clave">
          <input
            id="clave"
            className="scan-input"
            type={verClave ? 'text' : 'password'}
            autoComplete="current-password"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
          />
          <button type="button" className="ver-clave" onClick={() => setVerClave(!verClave)}>
            {verClave ? 'Ocultar' : 'Mostrar'}
          </button>
        </div>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={!completo || busy}>
          {busy ? 'Ingresando…' : 'Ingresar'}
        </button>
        {vencida ? (
          <button type="button" className="btn btn-ghost" onClick={() => sesion.cerrar()}>
            Ingresar con otro usuario
          </button>
        ) : (
          <InstalarApp />
        )}
      </form>
    </div>
  )
}
