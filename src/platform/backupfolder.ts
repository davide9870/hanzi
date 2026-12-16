/**
 * Cartella dei backup automatici: interfaccia comune più una versione in
 * memoria (per i test). Sul Mac è una vera cartella scelta da te (per
 * esempio in iCloud Drive); nel browser, durante lo sviluppo, è un piccolo
 * archivio di IndexedDB, perché una pagina web non può scrivere in una
 * cartella a piacere.
 */
export interface BackupFolder {
  /** Dove finiscono i backup, in parole (percorso della cartella o descrizione). */
  readonly label: string;
  /** Nomi dei file presenti (solo file, non cartelle). */
  list(): Promise<string[]>;
  write(name: string, contents: string): Promise<void>;
  remove(name: string): Promise<void>;
}

export class MemoryBackupFolder implements BackupFolder {
  readonly label = "memoria";
  readonly files = new Map<string, string>();
  async list() {
    return [...this.files.keys()];
  }
  async write(name: string, contents: string) {
    this.files.set(name, contents);
  }
  async remove(name: string) {
    this.files.delete(name);
  }
}
