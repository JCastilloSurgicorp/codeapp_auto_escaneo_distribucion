export type DocumentTipo = 'FACTURA' | 'BOLETA' | 'GUIA' | ''

export function normalizeScan(raw: string): string {
  return raw
    .trim()
    .replaceAll('|', '-')
    .replaceAll("'", '-')
    .replaceAll(']', '-')
}

export function detectDocumentType(scan: string): DocumentTipo {
  const upper = scan.trim().toUpperCase()

  // Entrada manual: el código empieza por el marcador
  if (upper.startsWith('F')) return 'FACTURA'
  if (upper.startsWith('B')) return 'BOLETA'
  if (upper.startsWith('T')) return 'GUIA'

  // QR / texto embebido (p. ej. -01-F003-37359-...)
  if (scan.includes('T') && scan.includes('-', scan.indexOf('T'))) return 'GUIA'
  if (scan.includes('F') && scan.includes('-')) return 'FACTURA'
  if (scan.includes('B') && scan.includes('-')) return 'BOLETA'
  return ''
}

/** Extrae código limpio desde QR (equivalente a ExtraerCodigoDocumento / OnChange canvas). */
export function extractDocumentCode(textoCompleto: string, marcadorTipo: string): string {
  const texto = textoCompleto.trim()
  if (!texto) return ''

  const inicio = texto.indexOf(marcadorTipo)
  if (inicio < 0) return ''

  const codigoExtraido = texto.slice(inicio)
  const pos1 = codigoExtraido.indexOf('-')
  const pos2 = pos1 >= 0 ? codigoExtraido.indexOf('-', pos1 + 1) : -1

  // Dos guiones (QR con más campos): cortar antes del 2.º
  if (pos1 >= 0 && pos2 > pos1) {
    return codigoExtraido.slice(0, pos2)
  }

  // Un guion (T003-50560, ...) — indexOf es 0-based (canvas Find es 1-based;
  // no restar 1 o se pierde el último dígito antes de "," / " " / ".")
  let endPos = codigoExtraido.length
  for (const ch of [' ', ',', '.']) {
    const i = codigoExtraido.indexOf(ch)
    if (i >= 0 && i < endPos) endPos = i
  }
  return codigoExtraido.slice(0, endPos)
}

/**
 * Extrae NroFactura/Boleta.
 * - QR: `]01]F003]37359]114.44]...` → normalizado → `F003-37359`
 * - Manual: `F003-37359` (un solo guion) → `F003-37359`
 */
export function extractFacturaBoletaCode(scan: string, mark: 'F' | 'B'): string {
  const inicio = scan.indexOf(mark)
  if (inicio < 0) return ''

  const fromMark = scan.slice(inicio).trim()
  const firstDash = fromMark.indexOf('-')
  if (firstDash < 0) return ''

  const secondDash = fromMark.indexOf('-', firstDash + 1)
  // QR u otros campos después del correlativo: cortar en el 2.º guion
  if (secondDash > firstDash) {
    return fromMark.slice(0, secondDash)
  }

  // Entrada manual tipo F003-37359: tomar todo el código
  const noise = fromMark.search(/[\s,]/)
  return noise > 0 ? fromMark.slice(0, noise) : fromMark
}

export function escapeODataString(value: string): string {
  return value.replaceAll("'", "''")
}
