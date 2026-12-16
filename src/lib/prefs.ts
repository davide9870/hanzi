/** Piccole preferenze dell'interfaccia (per ora solo l'ultimo modo di "Scrivi il carattere"). */
import { WRITE_MODES, type WriteMode } from "./scrivi";

const KEY = "hanzi.scrivi.modo";

export function loadWriteMode(): WriteMode {
  try {
    const v = globalThis.localStorage?.getItem(KEY);
    if (v && (WRITE_MODES as readonly string[]).includes(v)) return v as WriteMode;
  } catch {
    /* archivio non disponibile: si usa il modo di base */
  }
  return "disegna";
}

export function saveWriteMode(mode: WriteMode): void {
  try {
    globalThis.localStorage?.setItem(KEY, mode);
  } catch {
    /* non è grave */
  }
}
