# Distribución Auto Escaneo (Code App)

Power Apps Code App migrada desde la canvas **Distribución - Auto Escaneo**.

## Target fijo: Dev

Este repo está configurado para desarrollar y publicar **solo en Surgicorp - Dev**.

| Campo | Valor |
|--------|--------|
| Environment | Surgicorp - Dev |
| Environment ID | `839302dd-fab3-ec48-bc3d-9bbd6ae09fee` |
| App ID | `4f2b3fec-eb28-47cd-9ece-1b48a5184a43` |
| Play | https://apps.powerapps.com/play/e/839302dd-fab3-ec48-bc3d-9bbd6ae09fee/a/4f2b3fec-eb28-47cd-9ece-1b48a5184a43 |

`power.config.json` debe conservar esos IDs. **No** cambies `environmentId` a Test/Testing/Prod para hacer push.

Testing / Producción se promueven con **solución + pipeline** (fuera de este flujo local).

## Comandos

```bash
npm install
npm run dev          # Local Play (Vite + Power Apps host)
npm run push:dev     # build + pac env select Dev + pac code push
```

Requisitos: Power Platform CLI (`pac`), auth al tenant, Code Apps habilitado en Dev.

## Dataverse

Tablas conectadas (logical names): `josh_pa_facturacion`, `josh_pa_pedidos`, `cr3bb_ordenescompra`, `josh_pa_gr_busqueda_canjes`, `cr3bb_pa_movil`, `cr3bb_pa_personaldistribucion`, `cr3bb_estatusoc`.

Servicios generados en `src/generated/`. Regenerar con `pac code add-data-source -a dataverse -t <logicalName>` **contra Dev**.
