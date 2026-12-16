/**
 * Implementazione per l'app Tauri (Mac, e più avanti Android).
 * I plugin si caricano solo qui, così il browser non li scarica mai.
 */
import { speakChinese, speechAvailable } from "./speech";
import { openDexieLog } from "./dexie-log";
import type { Platform } from "./types";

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
};
