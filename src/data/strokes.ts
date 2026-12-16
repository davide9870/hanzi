/** Controlla se i dati dei tratti di un carattere ci sono (per l'esercizio "Scrivi il carattere"). */
import type { Dataset } from "./types";

const cache = new Map<string, Promise<boolean>>();

export function hasStrokes(char: string): Promise<boolean> {
  let p = cache.get(char);
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}data/strokes/${encodeURIComponent(char)}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("manca"))))
      .then((d) => Array.isArray((d as { strokes?: unknown }).strokes))
      .catch(() => false);
    cache.set(char, p);
  }
  return p;
}

/** Segna sulle parole custom quelle a cui manca qualche carattere. Restituisce true se qualcosa è cambiato. */
export async function markStrokes(data: Dataset): Promise<boolean> {
  let changed = false;
  for (const w of data.words.values()) {
    if (!w.custom) continue;
    const ok = (await Promise.all([...w.simp].map(hasStrokes))).every(Boolean);
    if (!!w.noStrokes === ok) {
      w.noStrokes = ok ? undefined : true;
      changed = true;
    }
  }
  return changed;
}
