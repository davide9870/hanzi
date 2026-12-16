/** Collega il backup automatico alla piattaforma e riassume lo stato per l'interfaccia. */
import { loadAutoBackup } from "../lib/prefs";
import { platform } from "../platform";
import { autoBackups, lastBackupTime, runAutoBackup, type BackupSource } from "./autobackup";

export interface BackupStatus {
  enabled: boolean;
  /** Dove vanno i backup (null se la cartella non si apre). */
  folder: string | null;
  /** Ora dell'ultimo backup automatico. */
  last: number | null;
  /** Quanti backup automatici ci sono. */
  count: number;
  /** Messaggio d'errore se qualcosa non va (cartella non scrivibile, ecc.). */
  error: string | null;
}

/**
 * Se il backup automatico è attivo e oggi manca, lo fa (o lo rifà con `force`).
 * Non lancia mai errori: li mette nello stato, così l'app parte comunque.
 */
export async function refreshBackup(source: BackupSource, opts: { force?: boolean } = {}): Promise<BackupStatus> {
  const enabled = loadAutoBackup();
  let folderName: string | null = null;
  try {
    const folder = await platform.backupFolder();
    folderName = folder.label;
    if (enabled) await runAutoBackup(source, folder, Date.now(), opts);
    const names = await folder.list();
    return { enabled, folder: folderName, last: lastBackupTime(names), count: autoBackups(names).length, error: null };
  } catch (e) {
    console.error("Hanzi: backup automatico non riuscito", e);
    return { enabled, folder: folderName, last: null, count: 0, error: e instanceof Error ? e.message : String(e) };
  }
}
