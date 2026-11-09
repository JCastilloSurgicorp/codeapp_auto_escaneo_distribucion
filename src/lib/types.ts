export type ScannedTipo = 'FACTURA' | 'BOLETA' | 'GUIA_OC' | 'GUIA_ID'

export interface ScannedDoc {
  id: string
  fechaEscaneado: string
  tipoDocumento: ScannedTipo
  nroDocumento: string
  estatus: string
  idOc: string
  valido: 'Sí'
  /** Primary key of the record to patch (factura / pedido / OC). */
  recordId: string
}

export interface AssignSummaryItem {
  nroDocumento: string
  tipoDocumento: ScannedTipo
  tipoLabel: string
  idOc: string
  estatusAnterior: string
  estatusNuevo: string
}

export interface AssignSummary {
  total: number
  vehiculo: string
  auxiliar: string
  items: AssignSummaryItem[]
}

export interface ToastMessage {
  type: 'success' | 'error' | 'warning' | 'info'
  text: string
}
