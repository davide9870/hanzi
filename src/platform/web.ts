/** Implementazione per il browser: serve durante lo sviluppo (npm run dev). */
import { speakChinese, speechAvailable } from "./speech";
import { openDexieLog } from "./dexie-log";
import Dexie, { type Table } from "dexie";
import type { BackupFolder } from "./backupfolder";
import { microphoneState } from "./mic";
import type { Platform } from "./types";

/** Nel browser i backup automatici stanno in un archivio IndexedDB (non si può scegliere una cartella). */
class BrowserBackups extends Dexie {
  files!: Table<{ name: string; contents: string }, string>;
  constructor() {
    super("hanzi-backup-automatici");
    this.version(1).stores({ files: "name" });
  }
}
let backups: BrowserBackups | null = null;
const browserFolder: BackupFolder = {
  label: "archivio del browser (nel Mac, una cartella a scelta)",
  async list() {
    return (backups ??= new BrowserBackups()).files.toCollection().primaryKeys();
  },
  async write(name, contents) {
    await (backups ??= new BrowserBackups()).files.put({ name, contents });
  },
  async remove(name) {
    await (backups ??= new BrowserBackups()).files.delete(name);
  },
};

export const webPlatform: Platform = {
  kind: "web",
  speak: speakChinese,
  get canSpeak() {
    return speechAvailable();
  },

  async saveTextFile(suggestedName, contents) {
    // Nel browser non si sceglie la cartella: il file va nei Download.
    const blob = new Blob([contents], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = suggestedName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return suggestedName;
  },

  openTextFile(extensions = ["json"]) {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = extensions.map((e) => "." + e).join(",");
      input.onchange = async () => {
        const file = input.files?.[0];
        resolve(file ? { name: file.name, contents: await file.text() } : null);
      };
      input.oncancel = () => resolve(null);
      input.click();
    });
  },

  async confirm(message) {
    return window.confirm(message);
  },

  requestMicrophone() {
    return navigator.mediaDevices.getUserMedia({ audio: true });
  },
  openEventLog() {
    // IndexedDB della finestra: nell'app per Mac è salvato nella cartella dell'app.
    return openDexieLog();
  },
  async backupFolder() {
    return browserFolder;
  },
  canChooseBackupFolder: false,
  async chooseBackupFolder() {
    return false;
  },
  microphoneState,
};
