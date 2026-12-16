/**
 * Implementazione per l'app Tauri (Mac, e più avanti Android).
 * I plugin si caricano solo qui, così il browser non li scarica mai.
 */
import { speakChinese, speechAvailable } from "./speech";
import { openDexieLog } from "./dexie-log";
import type { BackupFolder } from "./backupfolder";
import { microphoneState } from "./mic";
import type { Platform } from "./types";

const FOLDER_KEY = "hanzi.backup.cartella";

/** Una cartella vera: si usa il plugin dei file di Tauri. */
async function folderAt(path: string): Promise<BackupFolder> {
  const fs = await import("@tauri-apps/plugin-fs");
  const { join } = await import("@tauri-apps/api/path");
  await fs.mkdir(path, { recursive: true });
  return {
    label: path,
    async list() {
      return (await fs.readDir(path)).filter((e) => e.isFile).map((e) => e.name);
    },
    async write(name, contents) {
      await fs.writeTextFile(await join(path, name), contents);
    },
    async remove(name) {
      await fs.remove(await join(path, name));
    },
  };
}

export const tauriPlatform: Platform = {
  kind: "tauri",
  speak: speakChinese,
  get canSpeak() {
    return speechAvailable();
  },

  async saveTextFile(suggestedName, contents) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { writeTextFile } = await import("@tauri-apps/plugin-fs");
    const path = await save({ defaultPath: suggestedName });
    if (!path) return null;
    await writeTextFile(path, contents);
    return path;
  },

  async openTextFile(extensions = ["json"]) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const { readTextFile } = await import("@tauri-apps/plugin-fs");
    const path = await open({ multiple: false, directory: false, filters: [{ name: "File", extensions }] });
    if (!path) return null;
    return { name: path.split(/[\\/]/).pop() ?? path, contents: await readTextFile(path) };
  },

  async confirm(message, title = "Hanzi") {
    const { confirm } = await import("@tauri-apps/plugin-dialog");
    return confirm(message, { title, okLabel: "Sì", cancelLabel: "No" });
  },

  requestMicrophone() {
    // WebKit di macOS mostra la richiesta di permesso del sistema;
    // il testo viene da NSMicrophoneUsageDescription (src-tauri/Info.plist).
    return navigator.mediaDevices.getUserMedia({ audio: true });
  },
  openEventLog() {
    // IndexedDB della finestra: nell'app per Mac è salvato nella cartella dell'app.
    return openDexieLog();
  },
  async backupFolder() {
    let path = globalThis.localStorage?.getItem(FOLDER_KEY) ?? null;
    if (!path) {
      // Di base: la cartella dell'app (~/Library/Application Support/io.github.davide9870.hanzi/Backup).
      const { appDataDir, join } = await import("@tauri-apps/api/path");
      path = await join(await appDataDir(), "Backup");
    }
    return folderAt(path);
  },
  canChooseBackupFolder: true,
  async chooseBackupFolder() {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({ directory: true, multiple: false, title: "Cartella dei backup" });
    if (!path) return false;
    globalThis.localStorage?.setItem(FOLDER_KEY, path);
    return true;
  },
  microphoneState,
};
