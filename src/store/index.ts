/** Apertura dell'archivio dei progressi (una volta sola per tutta l'app). */
import type { Dataset } from "../data/types";
import { platform } from "../platform";
import { EventStore } from "./progress";

let opening: Promise<EventStore> | null = null;

export function openStore(): Promise<EventStore> {
  opening ??= platform.openEventLog().then((log) => EventStore.open(log));
  return opening;
}

/** Applica alle parole le traduzioni italiane corrette a mano. */
export function applyTranslations(data: Dataset, store: EventStore): void {
  for (const [id, it] of store.translations()) {
    const w = data.words.get(id);
    if (w) {
      w.it = it;
      w.it_status = "edited";
    }
  }
}

/** Salva la cache quando la finestra si nasconde o si chiude. */
export function flushOnHide(store: EventStore): void {
  const flush = () => void store.flush();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  window.addEventListener("pagehide", flush);
}
