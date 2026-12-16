/**
 * Backup automatico giornaliero.
 *
 * Una volta al giorno (alla prima apertura dell'app) si scrive nella cartella
 * dei backup un file con tutti gli eventi, poi si tengono gli ultimi 30 e si
 * cancellano i più vecchi. Si toccano solo i file con il nome dei backup
 * automatici: gli altri file della cartella (per esempio i backup esportati
 * a mano) restano dove sono.
 */
import type { BackupFolder } from "../platform/backupfolder";

export const KEEP_BACKUPS = 30;

const NAME = /^hanzi-auto-(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})\.json$/;

const p2 = (n: number) => String(n).padStart(2, "0");

/** hanzi-auto-2026-12-16-0830.json (data e ora locali: i nomi si ordinano da soli per data). */
export function autoBackupName(now: number): string {
  const d = new Date(now);
  return `hanzi-auto-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.json`;
}

/** Data e ora (ms) scritte nel nome, o null se non è il nome di un backup automatico. */
export function autoBackupTime(name: string): number | null {
  const m = NAME.exec(name);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  return new Date(y, mo - 1, d, h, mi).getTime();
}

/** Nomi dei backup automatici, dal più recente al più vecchio. */
export function autoBackups(names: readonly string[]): string[] {
  return names.filter((n) => NAME.test(n)).sort().reverse();
}

/** I backup da cancellare per tenere solo gli ultimi `keep`. */
export function backupsToRemove(names: readonly string[], keep = KEEP_BACKUPS): string[] {
  return autoBackups(names).slice(Math.max(0, keep));
}

/** Ora dell'ultimo backup automatico, o null se non ce ne sono. */
export function lastBackupTime(names: readonly string[]): number | null {
  const latest = autoBackups(names)[0];
  return latest ? autoBackupTime(latest) : null;
}

/** Vero se oggi (giorno di calendario) non c'è ancora un backup automatico. */
export function isBackupDue(names: readonly string[], now: number): boolean {
  const last = lastBackupTime(names);
  if (last === null) return true;
  const a = new Date(last);
  const b = new Date(now);
  return !(a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate());
}

export interface BackupSource {
  exportBackup(now?: number): Promise<string>;
}

export interface AutoBackupResult {
  /** Nome del file scritto, o null se oggi c'era già un backup. */
  written: string | null;
  /** File vecchi cancellati. */
  removed: string[];
  /** Ora dell'ultimo backup dopo l'operazione. */
  last: number | null;
}

/**
 * Fa il backup di oggi se manca (o sempre, con `force`) e ruota i vecchi.
 * Se la scrittura fallisce lancia l'errore e non cancella niente: meglio
 * tenere un backup in più che perderne uno.
 */
export async function runAutoBackup(
  source: BackupSource,
  folder: BackupFolder,
  now = Date.now(),
  opts: { force?: boolean; keep?: number } = {},
): Promise<AutoBackupResult> {
  let names = await folder.list();
  let written: string | null = null;
  if (opts.force || isBackupDue(names, now)) {
    written = autoBackupName(now);
    await folder.write(written, await source.exportBackup(now));
    names = [...names.filter((n) => n !== written), written];
  }
  const removed = backupsToRemove(names, opts.keep);
  for (const name of removed) await folder.remove(name);
  return { written, removed, last: lastBackupTime(names.filter((n) => !removed.includes(n))) };
}
