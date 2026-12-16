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

const AUTO_KEY = "hanzi.backup.automatico";

/** Backup automatico attivo? Di base sì. È una preferenza di questo dispositivo, non entra nei backup. */
export function loadAutoBackup(): boolean {
  try {
    return globalThis.localStorage?.getItem(AUTO_KEY) !== "no";
  } catch {
    return true;
  }
}

export function saveAutoBackup(on: boolean): void {
  try {
    globalThis.localStorage?.setItem(AUTO_KEY, on ? "si" : "no");
  } catch {
    /* non è grave */
  }
}
