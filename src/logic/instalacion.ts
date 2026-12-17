/** Instalación de la app web (PWA) en el teléfono o la PC. */
import { useSyncExternalStore } from "react";

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

// El iPad se identifica como Mac, pero con pantalla táctil.
export const esIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);

export const estaInstalada = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

let evento: EventoInstalar | null = null;
const oyentes = new Set<() => void>();
const cambiar = (e: EventoInstalar | null) => {
  evento = e;
  oyentes.forEach((fn) => fn());
};

// El navegador lo lanza una sola vez, apenas carga la página: se escucha desde el arranque.
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  cambiar(e as EventoInstalar);
});
window.addEventListener("appinstalled", () => cambiar(null));

export async function instalar(): Promise<void> {
  if (!evento) return;
  await evento.prompt();
  await evento.userChoice;
  cambiar(null);
}

/** "navegador": se instala con un botón. "ios": hay que hacerlo desde el menú Compartir. null: instalada o no disponible. */
export function useInstalacion(): "navegador" | "ios" | null {
  const disponible = useSyncExternalStore(
    (fn) => {
      oyentes.add(fn);
      return () => {
        oyentes.delete(fn);
      };
    },
    () => evento !== null,
  );
  if (estaInstalada()) return null;
  return disponible ? "navegador" : esIOS ? "ios" : null;
}
