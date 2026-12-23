/**
 * Cliente de la API REST de Django (DjangoNewAPI).
 *
 * - Autenticación JWT (/api/token/): el token de acceso se renueva solo con el de refresco.
 */
import { sesion } from "../state/sesion";

export type Row = Record<string, unknown>;
export type Params = Record<string, string | number | boolean | null | undefined | readonly (string | number)[]>;

/**
 * Backend según el dominio desde el que se abrió la app, como las apps Angular: en dev.appsurgicorperu.com el
 * mismo dominio; en appsurgicorperu.com y test.appsurgicorperu.com el droplet, que está en /cloud (sin /cloud
 * responde el servidor local). Siempre el mismo origen: llamar a otro dominio lo bloquea CORS.
 * Fuera de esos dominios (desarrollo local, Vercel) se usa VITE_API_URL.
 */
const BACKEND_POR_DOMINIO: Record<string, string> = {
  "dev.appsurgicorperu.com": "",
  "appsurgicorperu.com": "/cloud",
  "www.appsurgicorperu.com": "/cloud",
  "test.appsurgicorperu.com": "/cloud",
};

function resolverApiUrl(): string {
  const prefijo = typeof window === "undefined" ? undefined : BACKEND_POR_DOMINIO[window.location.hostname];
  if (prefijo !== undefined) return window.location.origin + prefijo;
  return (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, "") || "http://127.0.0.1:8000";
}

export const API_URL = resolverApiUrl();

export class ApiError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const errorText = (err: unknown): string =>
  err instanceof Error ? err.message : typeof err === "string" && err ? err : "Error desconocido";

const SIN_CONEXION = "No se pudo conectar con el servidor. Revise su conexión a internet e intente de nuevo.";
const JSON_HEADERS = { "Content-Type": "application/json", Accept: "application/json" };

// ── Sesión ──────────────────────────────────────────────────────────────────
export async function iniciarSesion(username: string, password: string): Promise<void> {
  let r: Response;
  try {
    r = await fetch(`${API_URL}/api/token/`, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ username, password }) });
  } catch {
    throw new ApiError(SIN_CONEXION);
  }
  if (!r.ok) throw new ApiError(r.status === 401 ? "Usuario o contraseña incorrectos. Intente de nuevo." : await leerError(r), r.status);
  const data = (await r.json()) as { access: string; refresh: string };
  sesion.abrir({ access: data.access, refresh: data.refresh, usuario: username.toLowerCase() });
}

type Renovacion = "ok" | "vencida" | "sinConexion";
let renovando: Promise<Renovacion> | null = null;

function renovarAccess(): Promise<Renovacion> {
  const refresh = sesion.leer()?.refresh;
  if (!refresh) return Promise.resolve("vencida");
  renovando ??= fetch(`${API_URL}/api/token/refresh/`, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ refresh }) })
    .then(async (r): Promise<Renovacion> => {
      if (r.status === 400 || r.status === 401) return "vencida";
      if (!r.ok) return "sinConexion";
      sesion.renovar(((await r.json()) as { access: string }).access);
      return "ok";
    })
    .catch((): Renovacion => "sinConexion")
    .finally(() => {
      renovando = null;
    });
  return renovando;
}

// ── HTTP ────────────────────────────────────────────────────────────────────
function queryString(params: Params = {}): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    q.set(k, Array.isArray(v) ? v.join(",") : String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

async function leerError(r: Response): Promise<string> {
  try {
    const body = (await r.json()) as unknown;
    if (body && typeof body === "object") {
      const o = body as Row;
      if (typeof o.detail === "string") return o.detail;
      return Object.entries(o)
        .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(" ") : typeof v === "string" ? v : JSON.stringify(v)}`)
        .join(" | ");
    }
    return String(body);
  } catch {
    return `El servidor respondió con el error ${r.status}.`;
  }
}

/** Petición autenticada; reintenta una vez tras renovar el token. */
async function request(path: string, init: RequestInit): Promise<Response> {
  const enviar = async () => {
    const headers = new Headers(init.headers);
    headers.set("Accept", "application/json");
    const access = sesion.leer()?.access;
    if (access) headers.set("Authorization", `Bearer ${access}`);
    try {
      return await fetch(`${API_URL}${path}`, { ...init, headers });
    } catch {
      throw new ApiError(SIN_CONEXION);
    }
  };
  let r = await enviar();
  if (r.status === 401) {
    const renovacion = await renovarAccess();
    if (renovacion === "sinConexion") throw new ApiError("No se pudo renovar la sesión. Revise su conexión e intente de nuevo.", 401);
    if (renovacion === "ok") r = await enviar();
    if (r.status === 401) {
      sesion.vencer();
      throw new ApiError("La sesión expiró. Vuelva a iniciar sesión.", 401);
    }
  }
  if (!r.ok) throw new ApiError(await leerError(r), r.status);
  return r;
}

async function json<T>(path: string, init: RequestInit): Promise<T> {
  const r = await request(path, init);
  return (r.status === 204 ? undefined : await r.json()) as T;
}

const conCuerpo = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body ?? {}),
});

export const api = {
  get: <T = Row>(path: string, params?: Params) => json<T>(`${path}${queryString(params)}`, { method: "GET" }),
  post: <T = Row>(path: string, body?: unknown) => json<T>(path, conCuerpo("POST", body)),
};
