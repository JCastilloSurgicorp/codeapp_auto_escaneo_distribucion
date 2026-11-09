import { Josh_pa_facturacionsService } from '../generated/services/Josh_pa_facturacionsService'
import { Josh_pa_gr_busqueda_canjesesService } from '../generated/services/Josh_pa_gr_busqueda_canjesesService'
import { Cr3bb_ordenescomprasService } from '../generated/services/Cr3bb_ordenescomprasService'
import { Josh_pa_pedidosesService } from '../generated/services/Josh_pa_pedidosesService'
import { Cr3bb_estatusocsService } from '../generated/services/Cr3bb_estatusocsService'
import {
  detectDocumentType,
  escapeODataString,
  extractDocumentCode,
  extractFacturaBoletaCode,
  normalizeScan,
} from '../lib/parseScan'
import type { ScannedDoc, ScannedTipo } from '../lib/types'

const FACTURA_OK = new Set<number>([
  430980000, // Emitido
  430980001, // Programado
  430980008, // Virtual — permitido solo en Auto Escaneo
])

const PEDIDO_OK = new Set<number>([
  992120002, // Pendiente Despacho
  430980007, // Guía Generada
  430980001, // En Ruta-I
  430980013, // Recojo Programado
  430980010, // Internado Parcial
])

const OC_STATUS_OK = new Set(['Guía Generada', 'En Ruta-I', 'Pendiente Despacho'])

/** Etiquetas de Dataverse (no los nombres lógicos del modelo generado). */
const PEDIDO_ESTADO_LABEL: Record<number, string> = {
  430980000: 'Pendiente',
  430980001: 'En Ruta-I',
  430980002: 'Recojo Parcial',
  430980003: 'Recojo Total',
  430980004: 'Cotización Aprobada',
  430980005: 'Cancelado',
  430980006: 'En Proceso',
  430980007: 'Guía Generada',
  430980008: 'Atendido',
  430980009: 'Entregado',
  430980010: 'Internado Parcial',
  430980011: 'Internado',
  430980012: 'Rechazado',
  430980013: 'Recojo Programado',
  430980014: 'Recojo Ejecutado',
  430980015: 'Consumo Total',
  430980016: 'Devolución Parcial',
  430980017: 'Devolución Total',
  430980018: 'Liquidación Parcial',
  430980019: 'Liquidación Total',
  430980020: 'Liquidación por Canje',
  430980021: 'Devolución Pendiente',
  430980022: 'Transferencia Aprobados Parcial',
  430980023: 'Transferencia Aprobados por Canje',
  430980024: 'Transferencia Aprobados Total',
  430980025: 'Pendiente por Facturar',
  430980026: 'Facturado',
  430980027: 'Canje Regularizado',
  430980028: 'Pendiente por Canje',
  430980029: 'Facturado Venta Directa',
  430980030: 'Entrega Final Venta Directa',
  992120001: 'En Ruta-R',
  992120002: 'Pendiente Despacho',
  992120003: 'Recojo No Ejecutado',
  992120004: 'Consumo Parcial',
  992120006: 'En Agencia',
  430980031: 'Recojo Pendiente',
  430980032: 'Liquidación Total Pendiente',
  992120007: 'Liquidación en Proceso',
}

const FACTURA_ESTADO_LABEL: Record<number, string> = {
  430980000: 'Emitido',
  430980001: 'Programado',
  430980002: 'Rechazado',
  430980003: 'Factura por Canje',
  430980004: 'Retiro Gratuito',
  430980005: 'Venta Entre Empresas',
  430980006: 'Anulado por NC',
  430980007: 'Nota de Crédito',
  430980008: 'Virtual',
  430980009: 'Anulado',
  430980010: 'Ingresado',
  430980011: 'Observado',
}

function labelPedidoEstado(estado: number | string | undefined): string {
  if (estado === undefined) return 'desconocido'
  const n = Number(estado)
  return PEDIDO_ESTADO_LABEL[n] ?? String(estado)
}

function labelFacturaEstado(estado: number | string | undefined): string {
  if (estado === undefined) return 'desconocido'
  const n = Number(estado)
  return FACTURA_ESTADO_LABEL[n] ?? String(estado)
}

export type ValidateResult =
  | { ok: true; doc: Omit<ScannedDoc, 'id'> }
  | { ok: false; message: string }

export async function validateScan(rawInput: string): Promise<ValidateResult> {
  const scan = normalizeScan(rawInput)
  if (!scan) {
    return { ok: false, message: 'Por favor ingresa o escanea un código válido' }
  }

  const tipo = detectDocumentType(scan)
  if (!tipo) {
    return { ok: false, message: 'No se pudo identificar si es factura, boleta o guía' }
  }

  if (tipo === 'FACTURA' || tipo === 'BOLETA') {
    const mark = tipo === 'BOLETA' ? 'B' : 'F'
    const codigo = extractFacturaBoletaCode(scan, mark)
    if (!codigo) {
      return { ok: false, message: 'No se pudo extraer el código del documento' }
    }
    return validateFacturaBoleta(codigo, tipo)
  }

  const codigo = extractDocumentCode(scan, 'T')
  if (!codigo) {
    return { ok: false, message: 'No se pudo extraer el código del documento' }
  }
  return validateGuia(codigo)
}

async function validateFacturaBoleta(
  codigo: string,
  tipo: 'FACTURA' | 'BOLETA',
): Promise<ValidateResult> {
  const result = await Josh_pa_facturacionsService.getAll({
    filter: `josh_numerofactura eq '${escapeODataString(codigo)}'`,
    orderBy: ['josh_fechaemision desc'],
    top: 1,
    // No seleccionar *name (VirtualType): rompe el $select de Dataverse
    select: ['josh_pa_facturacionid', 'josh_numerofactura', 'josh_estadofactura'],
  })

  if (!result.success) {
    return {
      ok: false,
      message: `❌ Error al consultar factura/boleta: ${result.error?.message ?? 'desconocido'}`,
    }
  }

  const row = result.data?.[0]
  if (!row) {
    return { ok: false, message: `❌ No se encontró el documento: ${codigo}` }
  }

  const estado = row.josh_estadofactura
  const estadoLabel = labelFacturaEstado(estado)

  if (estado === undefined || !FACTURA_OK.has(Number(estado))) {
    return {
      ok: false,
      message: `🔒 No se puede operar este documento. Estatus actual: ${estadoLabel}`,
    }
  }

  return {
    ok: true,
    doc: {
      fechaEscaneado: new Date().toISOString(),
      tipoDocumento: tipo,
      nroDocumento: codigo,
      estatus: estadoLabel,
      idOc: '',
      valido: 'Sí',
      recordId: row.josh_pa_facturacionid,
    },
  }
}

async function validateGuia(codigo: string): Promise<ValidateResult> {
  const guiaResult = await Josh_pa_gr_busqueda_canjesesService.getAll({
    filter: `josh_name eq '${escapeODataString(codigo)}'`,
    orderBy: ['createdon desc'],
    top: 1,
    select: [
      'josh_pa_gr_busqueda_canjesid',
      'josh_name',
      'cr3bb_id_app',
      'josh_ordencompra',
    ],
  })

  if (!guiaResult.success) {
    return {
      ok: false,
      message: `❌ Error al consultar la guía: ${guiaResult.error?.message ?? 'desconocido'}`,
    }
  }

  const guia = guiaResult.data?.[0]
  if (!guia) {
    return { ok: false, message: `❌ No se encontró la guía: ${codigo}` }
  }

  const idApp = String(guia.cr3bb_id_app ?? '').trim()
  const idAppNum = Number(idApp)
  const hasPedidoId = Number.isFinite(idAppNum) && idAppNum > 1
  const ocValida = hasPedidoId ? '' : (guia.josh_ordencompra ?? '').trim()

  if (ocValida) {
    return validateGuiaOc(codigo, ocValida)
  }

  if (hasPedidoId) {
    // Igual que canvas: Text(Value(ID_APP)) → ID numérico limpio
    return validateGuiaPedido(codigo, String(idAppNum))
  }

  return {
    ok: false,
    message: '❌ La guía no tiene OC ni ID de pedido asociado.',
  }
}

async function validateGuiaOc(codigo: string, ocValida: string): Promise<ValidateResult> {
  const ocResult = await Cr3bb_ordenescomprasService.getAll({
    filter: `cr3bb_name eq '${escapeODataString(ocValida)}'`,
    orderBy: ['cr3bb_name desc'],
    top: 1,
    // Lookups: en $select usar `_xxx_value`, no el logical name del lookup
    select: ['cr3bb_ordenescompraid', 'cr3bb_name', '_cr3bb_estatusocid_value'],
  })

  if (!ocResult.success) {
    return {
      ok: false,
      message: `❌ Error al consultar la OC: ${ocResult.error?.message ?? 'desconocido'}`,
    }
  }

  const oc = ocResult.data?.[0]
  if (!oc) {
    return { ok: false, message: `❌ OC no encontrada: ${ocValida}` }
  }

  const estatusId =
    (oc as { _cr3bb_estatusocid_value?: string })._cr3bb_estatusocid_value ??
    oc.cr3bb_estatusocid
  let estadoOc = oc.cr3bb_estatusocidname ?? ''

  // Canvas: ocRegistro.EstatusOCID.NombreEstatus → resolver vía PA_EstatusOC
  if (!estadoOc && estatusId) {
    const estatusResult = await Cr3bb_estatusocsService.get(estatusId, {
      select: ['cr3bb_estatusocid', 'cr3bb_name'],
    })
    if (!estatusResult.success) {
      return {
        ok: false,
        message: `❌ Error al consultar estatus OC: ${estatusResult.error?.message ?? 'desconocido'}`,
      }
    }
    estadoOc = estatusResult.data?.cr3bb_name ?? ''
  }

  if (!OC_STATUS_OK.has(estadoOc)) {
    return {
      ok: false,
      message: `🔒 No se puede operar esta OC. Estatus actual: ${estadoOc || 'desconocido'}`,
    }
  }

  return {
    ok: true,
    doc: {
      fechaEscaneado: new Date().toISOString(),
      tipoDocumento: 'GUIA_OC' satisfies ScannedTipo,
      nroDocumento: codigo,
      estatus: estadoOc,
      idOc: ocValida,
      valido: 'Sí',
      recordId: oc.cr3bb_ordenescompraid,
    },
  }
}

async function validateGuiaPedido(codigo: string, idApp: string): Promise<ValidateResult> {
  const pedidoResult = await Josh_pa_pedidosesService.getAll({
    filter: `josh_nuevacolumna eq '${escapeODataString(idApp)}'`,
    top: 1,
    // No seleccionar josh_estadoname (VirtualType): Dataverse rechaza el $select
    // y el SDK devolvía success=false + data=[] → falso "no encontrado"
    select: ['josh_pa_pedidosid', 'josh_nuevacolumna', 'josh_estado'],
  })

  if (!pedidoResult.success) {
    return {
      ok: false,
      message: `❌ Error al consultar el pedido ${idApp}: ${pedidoResult.error?.message ?? 'desconocido'}`,
    }
  }

  const pedido = pedidoResult.data?.[0]
  if (!pedido) {
    return { ok: false, message: `❌ No se encontró el pedido con ID: ${idApp}` }
  }

  const estado = pedido.josh_estado
  const estadoLabel = labelPedidoEstado(estado)

  if (estado === undefined || !PEDIDO_OK.has(Number(estado))) {
    return { ok: false, message: `🔒 Estatus no válido: ${estadoLabel}` }
  }

  return {
    ok: true,
    doc: {
      fechaEscaneado: new Date().toISOString(),
      tipoDocumento: 'GUIA_ID',
      nroDocumento: codigo,
      estatus: estadoLabel,
      idOc: pedido.josh_nuevacolumna ?? idApp,
      valido: 'Sí',
      recordId: pedido.josh_pa_pedidosid,
    },
  }
}
