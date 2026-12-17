export type ScannedTipo = 'FACTURA' | 'BOLETA' | 'GUIA_OC' | 'GUIA_ID'

/** Documento validado por la API (POST /distribucion_auto_escaneo/escanear/). */
export interface DocumentoApi {
  tipo: ScannedTipo
  tipo_nombre: string
  /** Número de la factura, boleta o guía. */
  numero: string
  /** Registro que se actualiza al asignar: factura, orden de compra o pedido. */
  id: number
  /** ID del pedido o número de la O.C. de la guía. */
  id_oc: string
  estatus: string
}

export interface ScannedDoc extends DocumentoApi {
  /** Clave de la fila en pantalla. */
  key: string
  fechaEscaneado: string
}

export interface Opcion {
  id: number
  nombre: string
}

export interface Catalogos {
  vehiculos: Opcion[]
  auxiliares: Opcion[]
}

export interface Usuario {
  nombre: string
  correo: string
  puede_usar: boolean
}

export interface AssignSummaryItem {
  tipo: ScannedTipo
  tipo_nombre: string
  numero: string
  id_oc: string
  estatus_anterior: string
  estatus_nuevo: string
}

export interface AssignSummary {
  lote: string
  total: number
  vehiculo: string
  auxiliar: string
  items: AssignSummaryItem[]
}

export interface ToastMessage {
  type: 'success' | 'error' | 'warning' | 'info'
  text: string
}
