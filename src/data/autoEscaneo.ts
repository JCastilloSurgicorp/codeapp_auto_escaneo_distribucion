/**
 * Endpoints de Distribución - Auto Escaneo en DjangoNewAPI (/distribucion_auto_escaneo/).
 *
 * Las reglas de negocio (qué estatus se pueden asignar y a cuál pasan) viven en la API: la app solo muestra el
 * resultado y el motivo cuando un documento no se puede asignar.
 */
import type { AssignSummary, Catalogos, DocumentoApi, ScannedDoc, Usuario } from '../lib/types'
import { api } from './api'

const BASE = '/distribucion_auto_escaneo'

export const autoEscaneo = {
  usuario: () => api.get<Usuario>(`${BASE}/me/`),

  catalogos: () => api.get<Catalogos>(`${BASE}/catalogos/`),

  /** Lee el código (QR o escrito a mano), busca el documento y valida que se pueda asignar. */
  escanear: (codigo: string) => api.post<DocumentoApi>(`${BASE}/escanear/`, { codigo }),

  /** Asigna todos los documentos al vehículo y al auxiliar, o ninguno si alguno ya no se puede asignar. */
  asignar: (docs: ScannedDoc[], movil: number, auxiliar: number) =>
    api.post<AssignSummary>(`${BASE}/asignar/`, {
      movil,
      auxiliar,
      documentos: docs.map((d) => ({ tipo: d.tipo, id: d.id, numero: d.numero })),
    }),
}
