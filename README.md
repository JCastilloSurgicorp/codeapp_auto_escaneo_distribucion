# Distribución Auto Escaneo

App web instalable (PWA) para que los coordinadores de Distribución escaneen facturas, boletas y guías de remisión
y las asignen de una vez a un vehículo y a un auxiliar. React 19 + Vite 7; los datos pasan por la API
**DjangoNewAPI** (rama `main`), módulo `DistribucionAutoEscaneo`.

> La versión de Power Apps (Code App sobre Dataverse) está en la rama `main` de este repositorio.

## Puesta en marcha

Requiere Node.js 22 y DjangoNewAPI en marcha.

1. Cree `.env.development` (los `.env*` no se suben):

   ```
   VITE_API_URL=http://127.0.0.1:8000
   ```
2. Instale y arranque:

   ```powershell
   npm install
   npm run dev
   ```
3. Abra http://localhost:3090 e ingrese con un usuario de DjangoNewAPI.

`npm run build` compila en `dist/` con la URL de `.env.production`. `npm run preview` sirve esa compilación en
http://localhost:3091. El service worker y la instalación se prueban ahí, no con `npm run dev`.

## Usuarios y permisos

Para usar la app, la persona necesita estar en el grupo `DistribucionAutoEscaneo_App` (permiso
`DistribucionAutoEscaneo.asignar_documentos`). Quien no lo tiene ve un aviso de "Sin acceso".

El grupo se crea con `python manage.py setup_distribucion_auto_escaneo --aplicar`, que agrega a los usuarios
activos con puesto Coordinador en el área Distribución. Para sumar a otra persona:
`--aplicar --usuario <usuario>`, o agregarla al grupo en el panel de administración.

## Instalar

- **Android (Chrome) y PC (Chrome o Edge):** botón **Instalar aplicación** en el inicio de sesión o en la cabecera.
- **iPhone y iPad (Safari):** Compartir → **Agregar a inicio**. El mismo botón muestra los pasos.

Sin conexión la app abre, pero no valida ni asigna: las respuestas de la API nunca se guardan en caché. Cuando se
publica una versión nueva, la app avisa y el usuario decide cuándo actualizar, para no perder la lista escaneada.

## Publicar

Cada push a `Dev` se publica solo en https://codeapp-auto-escaneo-distribucion.vercel.app (proyecto
`codeapp-auto-escaneo-distribucion`, equipo Surgicorp). La URL de la API está en la variable `VITE_API_URL` del
proyecto; si cambia, hay que volver a desplegar.

La dirección publicada debe estar en `CORS_ORIGENES_EXTRA` del `.env` del servidor de DjangoNewAPI, como expresión
regular (`^https://codeapp-auto-escaneo-distribucion\.vercel\.app$`); si falta, el navegador bloquea el ingreso.

## API que usa

| Para | Endpoint |
|---|---|
| Sesión | `/api/token/`, `/api/token/refresh/` |
| Usuario y permiso | `GET /distribucion_auto_escaneo/me/` |
| Vehículos y auxiliares | `GET /distribucion_auto_escaneo/catalogos/` |
| Validar un código escaneado | `POST /distribucion_auto_escaneo/escanear/` `{"codigo": "..."}` |
| Asignar la lista | `POST /distribucion_auto_escaneo/asignar/` `{"movil", "auxiliar", "documentos": [{"tipo", "id", "numero"}]}` |

## Reglas de negocio (las de la Code App, ahora en la API)

- El código se lee igual que antes: `|`, `'` y `]` cuentan como `-` (lector en otra distribución de teclado). Si
  empieza con F, B o T es factura, boleta o guía; si no, se busca la marca dentro del QR.
- El número se busca con y sin ceros a la izquierda (F003-00041844 = F003-41844).
- **Factura o boleta:** se puede asignar si está Emitido, Programado o Virtual. Pasa a Programado con el auxiliar y
  el vehículo.
- **Guía con ID** (la guía tiene un pedido): Pendiente Despacho, Guía Generada, Internado Parcial y En Ruta-I pasan a
  En Ruta-I; Recojo Programado pasa a En Ruta-R. El pedido queda con el auxiliar y el vehículo.
- **Guía con O.C.** (sin pedido, con orden de compra): Pendiente Despacho, Guía Generada y En Ruta-I pasan a En Ruta-I
  con el auxiliar y el vehículo.
- Un documento repetido no se agrega; si otro documento ya tiene el mismo ID u O.C., se agrega con un aviso.
- Al asignar, la API vuelve a validar cada documento con su estado de ese momento. Se asignan todos o ninguno: si uno
  cambió, no se guarda nada y la app muestra cuál fue para quitarlo de la lista.
- Cada documento asignado queda registrado en **Distribución Auto Escaneo → Asignaciones** del panel de
  administración (quién, cuándo, a qué auxiliar y vehículo, estatus anterior y nuevo).

## Estructura

```
src/
  data/         cliente de la API (api.ts) y endpoints de Auto Escaneo (autoEscaneo.ts)
  state/        sesión
  logic/        instalación de la app
  components/   instalar y aviso de versión nueva
  App.tsx       pantalla de escaneo y asignación
  Login.tsx     inicio de sesión
```
