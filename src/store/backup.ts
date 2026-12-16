/**
 * Backup dei progressi in un file JSON.
 *
 * Il backup contiene TUTTI gli eventi (risposte, correzioni delle
 * traduzioni, impostazioni). Importarlo non sovrascrive niente: si
 * aggiungono solo gli eventi con un id che non c'è ancora, poi lo stato
 * si ricalcola. Importare due volte lo stesso file non cambia nulla.
 */
import { compareEvents, invalidReason, type ProgressEvent } from "./events";

export const BACKUP_FORMAT = "hanzi-backup";
export const BACKUP_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  /** Quando è stato creato (ISO 8601). */
  exportedAt: string;
  /** Dispositivo che l'ha creato. */
  device: string;
  events: ProgressEvent[];
}

export function makeBackup(events: readonly ProgressEvent[], device: string, now = Date.now()): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date(now).toISOString(),
    device,
    events: [...events].sort(compareEvents),
  };
}

export function backupToText(b: BackupFile): string {
  // Un evento per riga: il file resta leggibile e confrontabile.
  const lines = b.events.map((e) => "    " + JSON.stringify(e));
  const head = JSON.stringify({ ...b, events: [] }, null, 2).replace(/"events": \[\]\n\}$/, "");
  return `${head}"events": [\n${lines.join(",\n")}\n  ]\n}\n`;
}

/** Nome suggerito: hanzi-backup-2026-12-16-0830.json */
export function backupFileName(now = Date.now()): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, "0");
  return `hanzi-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
}

export interface ParsedBackup {
  events: ProgressEvent[];
  /** Eventi scartati perché non validi, con il motivo. */
  invalid: { index: number; reason: string }[];
  exportedAt: string | null;
}

export class BackupError extends Error {}

/** Legge il testo di un backup. Lancia `BackupError` se il file non è un backup di Hanzi. */
export function parseBackup(text: string): ParsedBackup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError("Il file non è un JSON valido.");
  }
  const b = data as Partial<BackupFile> | null;
  if (!b || typeof b !== "object" || b.format !== BACKUP_FORMAT) {
    throw new BackupError("Il file non è un backup di Hanzi.");
  }
  if (typeof b.version !== "number" || b.version > BACKUP_VERSION) {
    throw new BackupError("Il backup viene da una versione più nuova di Hanzi: aggiorna l'app.");
  }
  if (!Array.isArray(b.events)) throw new BackupError("Il backup non contiene eventi.");
  const events: ProgressEvent[] = [];
  const invalid: ParsedBackup["invalid"] = [];
  b.events.forEach((e, index) => {
    const reason = invalidReason(e);
    if (reason) invalid.push({ index, reason });
    else events.push(e as ProgressEvent);
  });
  return { events, invalid, exportedAt: typeof b.exportedAt === "string" ? b.exportedAt : null };
}
