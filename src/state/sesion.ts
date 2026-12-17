/** Sesión de la API. Se guarda en localStorage para que la app instalada no pida la clave cada vez que se abre. */
import { useSyncExternalStore } from "react";

export interface Credenciales {
  access: string;
  refresh: string;
  usuario: string;
}

/** "vencida": había sesión y ya no se puede renovar; se pide la clave sin perder lo que hay en pantalla. */
type Estado = { estado: "cerrada" | "vencida"; usuario?: string } | { estado: "activa"; credenciales: Credenciales; usuario: string };

const CLAVE = "autoescaneo.sesion";

function guardada(): Estado {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as Credenciales | null;
    if (c?.refresh) return { estado: "activa", credenciales: c, usuario: c.usuario };
  } catch {
    /* sin almacenamiento o dato dañado: se pide la clave */
  }
  return { estado: "cerrada" };
}

let actual: Estado = guardada();
const oyentes = new Set<() => void>();

function cambiar(nuevo: Estado) {
  actual = nuevo;
  try {
    if (nuevo.estado === "activa") localStorage.setItem(CLAVE, JSON.stringify(nuevo.credenciales));
    else localStorage.removeItem(CLAVE);
  } catch {
    /* modo privado: la sesión queda solo en memoria */
  }
  oyentes.forEach((fn) => fn());
}

export const sesion = {
  leer: () => (actual.estado === "activa" ? actual.credenciales : null),
  abrir: (c: Credenciales) => cambiar({ estado: "activa", credenciales: c, usuario: c.usuario }),
  renovar: (access: string) => {
    if (actual.estado === "activa") cambiar({ ...actual, credenciales: { ...actual.credenciales, access } });
  },
  vencer: () => {
    if (actual.estado === "activa") cambiar({ estado: "vencida", usuario: actual.usuario });
  },
  cerrar: () => cambiar({ estado: "cerrada" }),
};

const suscribir = (fn: () => void) => {
  oyentes.add(fn);
  return () => {
    oyentes.delete(fn);
  };
};

export const useSesion = () => useSyncExternalStore(suscribir, () => actual);
