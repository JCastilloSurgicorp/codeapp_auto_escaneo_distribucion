import { Josh_pa_facturacionsService } from '../generated/services/Josh_pa_facturacionsService'
import { Cr3bb_ordenescomprasService } from '../generated/services/Cr3bb_ordenescomprasService'
import { Josh_pa_pedidosesService } from '../generated/services/Josh_pa_pedidosesService'
import { Cr3bb_estatusocsService } from '../generated/services/Cr3bb_estatusocsService'
import type { AssignSummary, AssignSummaryItem, ScannedDoc, ScannedTipo } from '../lib/types'
import { escapeODataString } from '../lib/parseScan'

const ESTADO_PROGRAMADO = 430980001 as const
const ESTADO_EN_RUTA_I = 430980001 as const
const ESTADO_EN_RUTA_R = 992120001 as const

const ENTITYSET_MOVIL = 'cr3bb_pa_movils'
const ENTITYSET_AUXILIAR = 'cr3bb_pa_personaldistribucions'
const ENTITYSET_ESTATUS_OC = 'cr3bb_estatusocs'

/**
 * Navigation property names for @odata.bind must use Dataverse Schema Name
 * (case-sensitive). Logical names like cr3bb_auxiliar fail with 0x80048d19.
 */
const NAV_PEDIDO_AUXILIAR = 'cr3bb_Auxiliar'
const NAV_PEDIDO_MOVIL = 'cr3bb_Movil'
const NAV_FACTURA_PERSONAL = 'josh_PersonalAsignado'
const NAV_FACTURA_MOVIL = 'cr3bb_Movil'
const NAV_OC_AUXILIAR = 'josh_AuxiliarAsignado'
const NAV_OC_MOVILIDAD = 'josh_Movilidad'
const NAV_OC_ESTATUS = 'cr3bb_EstatusOCID'

const PEDIDO_STATUSES_TO_RUTA_I = new Set([
  'Guía Generada',
  'Pendiente Despacho',
  'Internado Parcial',
  'En Ruta-I',
])

const TIPO_LABEL: Record<ScannedTipo, string> = {
  FACTURA: 'Factura',
  BOLETA: 'Boleta',
  GUIA_OC: 'Guía (OC)',
  GUIA_ID: 'Guía (ID)',
}

let cachedEnRutaOcId: string | null = null

function odataBind(entitySet: string, id: string): string {
  return `/${entitySet}(${id})`
}

function assertOk(result: { success: boolean; error?: { message?: string } }, label: string): void {
  if (!result.success) {
    throw new Error(`${label}: ${result.error?.message ?? 'error desconocido'}`)
  }
}

function nextStatusForDoc(doc: ScannedDoc): string {
  if (doc.tipoDocumento === 'FACTURA' || doc.tipoDocumento === 'BOLETA') return 'Programado'
  if (doc.tipoDocumento === 'GUIA_OC') return 'En Ruta-I'
  return PEDIDO_STATUSES_TO_RUTA_I.has(doc.estatus) ? 'En Ruta-I' : 'En Ruta-R'
}

function toSummaryItem(doc: ScannedDoc): AssignSummaryItem {
  return {
    nroDocumento: doc.nroDocumento,
    tipoDocumento: doc.tipoDocumento,
    tipoLabel: TIPO_LABEL[doc.tipoDocumento],
    idOc: doc.idOc,
    estatusAnterior: doc.estatus,
    estatusNuevo: nextStatusForDoc(doc),
  }
}

async function getEnRutaOcId(): Promise<string> {
  if (cachedEnRutaOcId) return cachedEnRutaOcId
  const result = await Cr3bb_estatusocsService.getAll({
    filter: `cr3bb_name eq '${escapeODataString('En Ruta-I')}'`,
    top: 1,
    select: ['cr3bb_estatusocid', 'cr3bb_name'],
  })
  assertOk(result, 'Consultar estatus OC En Ruta-I')
  const id = result.data?.[0]?.cr3bb_estatusocid
  if (!id) {
    throw new Error('No se encontró el estatus OC "En Ruta-I"')
  }
  cachedEnRutaOcId = id
  return id
}

export async function assignDelivery(params: {
  docs: ScannedDoc[]
  vehiculoId: string
  auxiliarId: string
  vehiculoName: string
  auxiliarName: string
}): Promise<{ ok: true; summary: AssignSummary } | { ok: false; message: string }> {
  const { docs, vehiculoId, auxiliarId, vehiculoName, auxiliarName } = params
  if (!vehiculoId) return { ok: false, message: '❌ Debes seleccionar un vehículo' }
  if (!auxiliarId) return { ok: false, message: '❌ Debes seleccionar un auxiliar' }
  if (docs.length === 0) return { ok: false, message: '❌ No hay documentos para asignar' }

  const movilBind = odataBind(ENTITYSET_MOVIL, vehiculoId)
  const auxiliarBind = odataBind(ENTITYSET_AUXILIAR, auxiliarId)

  try {
    const facturas = docs.filter((d) => d.tipoDocumento === 'FACTURA' || d.tipoDocumento === 'BOLETA')
    const guiasOc = uniqueByIdOc(docs.filter((d) => d.tipoDocumento === 'GUIA_OC'))
    const guiasId = uniqueByIdOc(docs.filter((d) => d.tipoDocumento === 'GUIA_ID'))

    await Promise.all(
      facturas.map(async (d) => {
        const result = await Josh_pa_facturacionsService.update(d.recordId, {
          josh_estadofactura: ESTADO_PROGRAMADO,
          [`${NAV_FACTURA_PERSONAL}@odata.bind`]: auxiliarBind,
          [`${NAV_FACTURA_MOVIL}@odata.bind`]: movilBind,
        } as never)
        assertOk(result, `Actualizar factura ${d.nroDocumento}`)
      }),
    )

    if (guiasOc.length > 0) {
      const enRutaId = await getEnRutaOcId()
      const estatusOcBind = odataBind(ENTITYSET_ESTATUS_OC, enRutaId)
      await Promise.all(
        guiasOc.map(async (d) => {
          const result = await Cr3bb_ordenescomprasService.update(d.recordId, {
            [`${NAV_OC_AUXILIAR}@odata.bind`]: auxiliarBind,
            [`${NAV_OC_ESTATUS}@odata.bind`]: estatusOcBind,
            [`${NAV_OC_MOVILIDAD}@odata.bind`]: movilBind,
          } as never)
          assertOk(result, `Actualizar OC ${d.idOc || d.nroDocumento}`)
        }),
      )
    }

    await Promise.all(
      guiasId.map(async (d) => {
        const nextStatus = PEDIDO_STATUSES_TO_RUTA_I.has(d.estatus)
          ? ESTADO_EN_RUTA_I
          : ESTADO_EN_RUTA_R
        const result = await Josh_pa_pedidosesService.update(d.recordId, {
          josh_estado: nextStatus,
          [`${NAV_PEDIDO_AUXILIAR}@odata.bind`]: auxiliarBind,
          [`${NAV_PEDIDO_MOVIL}@odata.bind`]: movilBind,
        } as never)
        assertOk(result, `Actualizar pedido ${d.idOc || d.nroDocumento}`)
      }),
    )

    return {
      ok: true,
      summary: {
        total: docs.length,
        vehiculo: vehiculoName,
        auxiliar: auxiliarName,
        items: docs.map(toSummaryItem),
      },
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return { ok: false, message: `❌ Error al asignar: ${message}` }
  }
}

function uniqueByIdOc(docs: ScannedDoc[]): ScannedDoc[] {
  const seen = new Set<string>()
  const out: ScannedDoc[] = []
  for (const d of docs) {
    const key = d.idOc || d.recordId
    if (seen.has(key)) continue
    seen.add(key)
    out.push(d)
  }
  return out
}
