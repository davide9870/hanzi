/** Implementazione per il browser: serve durante lo sviluppo (npm run dev). */
import { speakChinese, speechAvailable } from "./speech";
import { openDexieLog } from "./dexie-log";
import type { Platform } from "./types";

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
};
