/**
 * Livello di adattamento alla piattaforma.
 *
 * Tutto ciò che cambia tra browser (npm run dev), app per Mac (Tauri)
 * e, più avanti, Android passa da qui. Il resto dell'interfaccia non
 * deve sapere su che piattaforma gira.
 *
 * Anche l'archivio dei progressi passa da qui (`openEventLog`): oggi è
 * IndexedDB (Dexie) sia nel browser sia nell'app per Mac.
 */
import type { BackupFolder } from "./backupfolder";
import type { EventLog } from "./eventlog";

export interface Platform {
  /** Su cosa stiamo girando. */
  readonly kind: "web" | "tauri";

  /**
   * Chiede dove salvare un file di testo (per esempio un backup) e lo scrive.
   * Restituisce il nome o il percorso scelto, oppure null se l'utente annulla.
   */
  saveTextFile(suggestedName: string, contents: string): Promise<string | null>;

  /** Fa scegliere un file di testo e ne restituisce il contenuto, o null se l'utente annulla. */
  openTextFile(extensions?: string[]): Promise<{ name: string; contents: string } | null>;

  /** Domanda sì/no con la finestra di dialogo della piattaforma. */
  confirm(message: string, title?: string): Promise<boolean>;

  /** Chiede il microfono (il permesso viene chiesto solo qui, al primo uso). */
  requestMicrophone(): Promise<MediaStream>;

  /** Legge ad alta voce un testo cinese con la voce di sistema. `rate` 1 = normale, 0.6 = lento. */
  speak(text: string, rate?: number): Promise<void>;

  /** Vero se la piattaforma ha una voce di sistema. */
  readonly canSpeak: boolean;

  /** Apre l'archivio degli eventi dei progressi. */
  openEventLog(): Promise<EventLog>;

  /** La cartella dove vanno i backup automatici (quella scelta, o quella di base). */
  backupFolder(): Promise<BackupFolder>;

  /** Vero se si può scegliere la cartella (sul Mac sì; nel browser no). */
  readonly canChooseBackupFolder: boolean;

  /** Fa scegliere la cartella dei backup. Restituisce false se l'utente annulla. */
  chooseBackupFolder(): Promise<boolean>;

  /** Stato del microfono, senza chiedere il permesso: "granted", "denied", "prompt" o "unknown". */
  microphoneState(): Promise<"granted" | "denied" | "prompt" | "unknown">;
}
