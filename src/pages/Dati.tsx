/** Dati e sincronizzazione: progressi, backup, studio, telefono, voce e microfono, fonti. */
import { useEffect, useState } from "preact/hooks";
import { loadAutoAudio, saveAutoAudio, saveAutoBackup } from "../lib/prefs";
import { applyZoom, clampZoom, loadZoom, ZOOM_STEP } from "../lib/zoom";
import { platform } from "../platform";
import { chineseVoiceName } from "../platform/speech";
import { BackupError, backupFileName } from "../store/backup";
import { refreshBackup, type BackupStatus } from "../store/backup-status";
import type { EventStore } from "../store/progress";
import { Fonti } from "./Fonti";

interface DatiProps {
  store: EventStore;
  backup: BackupStatus | null;
  onBackup: (s: BackupStatus) => void;
  /** Dopo un'importazione o un cambio di impostazione: ricalcola la coda. */
  onChange: () => void;
}

const n = (v: number) => v.toLocaleString("it-IT");

export function formatWhen(t: number, now = Date.now()): string {
  const d = new Date(t);
  const time = d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, new Date(now))) return `oggi alle ${time}`;
  if (same(d, new Date(now - 86_400_000))) return `ieri alle ${time}`;
  return `${d.toLocaleDateString("it-IT", { day: "numeric", month: "long" })} alle ${time}`;
}

const MIC_TEXT = {
  granted: "Consentito",
  denied: "Negato: abilitalo in Impostazioni di Sistema > Privacy e sicurezza > Microfono",
  prompt: "Verrà chiesto al primo uso",
  unknown: "Verrà chiesto al primo uso",
};

export function Dati({ store, backup, onBackup, onChange }: DatiProps) {
  const [counts, setCounts] = useState<{ words: number; reviews: number } | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [voice, setVoice] = useState<string | null | undefined>(undefined);
  const [mic, setMic] = useState<keyof typeof MIC_TEXT>("unknown");
  const [busy, setBusy] = useState(false);
  const [autoAudio, setAutoAudio] = useState(loadAutoAudio);
  const [zoom, setZoom] = useState(loadZoom);
  function changeZoom(v: number) {
    const z = clampZoom(v);
    applyZoom(z);
    setZoom(z);
  }

  useEffect(() => {
    let live = true;
    void store.events().then((events) => {
      if (!live) return;
      const reviews = events.filter((e) => e.type === "review");
      setCounts({ words: new Set(reviews.map((e) => (e as { word: string }).word)).size, reviews: reviews.length });
    });
    void chineseVoiceName().then((v) => live && setVoice(v));
    void platform.microphoneState().then((m) => live && setMic(m));
    return () => {
      live = false;
    };
  }, [store, backup?.last]);

  async function exportBackup() {
    try {
      const text = await store.exportBackup();
      const where = await platform.saveTextFile(backupFileName(), text);
      if (where) setMessage({ text: `Backup salvato: ${where}` });
    } catch (e) {
      setMessage({ text: `Non sono riuscito a salvare il backup: ${e instanceof Error ? e.message : e}`, error: true });
    }
  }

  async function importBackup() {
    try {
      const file = await platform.openTextFile(["json"]);
      if (!file) return;
      const r = await store.importBackup(file.contents);
      onChange();
      const parts = [`${n(r.added)} ${r.added === 1 ? "evento aggiunto" : "eventi aggiunti"}`];
      if (r.duplicates) parts.push(`${n(r.duplicates)} già presenti`);
      if (r.invalid) parts.push(`${n(r.invalid)} non validi, ignorati`);
      setMessage({ text: `Backup importato: ${parts.join(", ")}. I tuoi progressi non sono stati sovrascritti.` });
    } catch (e) {
      const text = e instanceof BackupError ? e.message : `Importazione non riuscita: ${e instanceof Error ? e.message : e}`;
      setMessage({ text, error: true });
    }
  }

  async function toggleAuto(on: boolean) {
    saveAutoBackup(on);
    onBackup(await refreshBackup(store));
  }

  async function backupNow() {
    setBusy(true);
    onBackup(await refreshBackup(store, { force: true }));
    setBusy(false);
  }

  async function changeFolder() {
    if (await platform.chooseBackupFolder()) onBackup(await refreshBackup(store));
  }

  const settings = store.settings;
  async function setNew(v: number) {
    if (Number.isInteger(v) && v >= 0 && v <= 500) {
      await store.setSetting("newPerDay", v);
      onChange();
    }
  }
  async function setRetention(v: number) {
    if (v >= 0.7 && v <= 0.99) {
      await store.setSetting("retention", Math.round(v * 100) / 100);
      onChange();
    }
  }

  return (
    <div class="page">
      <h1>Dati e sincronizzazione</h1>

      <section>
        <h2>I tuoi progressi</h2>
        <p>
          <strong>{platform.kind === "tauri" ? "Salvati su questo Mac." : "Salvati in questo browser."}</strong>{" "}
          {counts ? (
            <span class="nota">
              {n(counts.words)} {counts.words === 1 ? "parola" : "parole"} e {n(counts.reviews)}{" "}
              {counts.reviews === 1 ? "risposta" : "risposte"}.
            </span>
          ) : null}
        </p>
        <div class="azioni-dati">
          <button type="button" onClick={exportBackup}>
            Esporta un backup
          </button>
          <button type="button" onClick={importBackup}>
            Importa un backup
          </button>
        </div>
        <p class="nota piccola">Importare unisce i progressi del file ai tuoi: non cancella niente.</p>
        {message && (
          <p class={message.error ? "errore" : "esito-ok"} role="status">
            {message.text}
          </p>
        )}
      </section>

      <section>
        <h2>Backup automatico</h2>
        <label class="riga-interruttore">
          <span class="interruttore">
            <input
              type="checkbox"
              checked={backup?.enabled ?? true}
              onChange={(e) => toggleAuto((e.currentTarget as HTMLInputElement).checked)}
            />
            <span aria-hidden="true" />
          </span>
          Un backup al giorno, tenendo gli ultimi 30
        </label>
        <dl class="dettagli">
          <dt>Cartella</dt>
          <dd>{backup?.folder ?? "–"}</dd>
          <dt>Ultimo backup</dt>
          <dd>{backup?.last ? `${formatWhen(backup.last)} (${backup.count} in cartella)` : "ancora nessuno"}</dd>
        </dl>
        {backup?.error && <p class="errore">Il backup non è riuscito: {backup.error}</p>}
        <div class="azioni-dati">
          <button type="button" disabled={!platform.canChooseBackupFolder} onClick={changeFolder}>
            Cambia cartella
          </button>
          <button type="button" disabled={busy} onClick={backupNow}>
            Fai un backup adesso
          </button>
        </div>
        {platform.canChooseBackupFolder ? (
          <p class="nota piccola">
            Per tenere i backup anche su iCloud, scegli una cartella dentro iCloud Drive (per esempio Hanzi &gt; Backup).
          </p>
        ) : (
          <p class="nota piccola">Nel browser non si può scegliere la cartella: l&apos;app per Mac sì.</p>
        )}
      </section>

      <section>
        <h2>Studio</h2>
        <div class="campi">
          <label>
            Parole nuove al giorno
            <input
              type="number"
              min={0}
              max={500}
              step={1}
              value={settings.newPerDay}
              onChange={(e) => setNew(Number((e.currentTarget as HTMLInputElement).value))}
            />
          </label>
          <label>
            Ritenzione obiettivo
            <input
              type="number"
              min={0.7}
              max={0.99}
              step={0.01}
              value={settings.retention}
              onChange={(e) => setRetention(Number((e.currentTarget as HTMLInputElement).value))}
            />
          </label>
        </div>
        <p class="nota piccola">
          Di base 20 parole nuove al giorno e ritenzione 0,9: la memoria vuole ripassare ogni parola quando hai circa il 90%
          di probabilità di ricordarla. Più parole nuove al giorno vuol dire più ripassi nei giorni dopo. Cambiare la
          ritenzione ricalcola le scadenze di tutte le carte. Queste scelte fanno parte dei backup.
        </p>
      </section>

      <section>
        <h2>Telefono</h2>
        <p>
          La versione per Android arriverà più avanti. I tuoi progressi sono già nel formato giusto: ogni risposta è un
          evento con un identificatore unico, così Mac e telefono potranno scambiarsi i dati senza conflitti.
        </p>
      </section>

      <section>
        <h2>Zoom</h2>
        <div class="azioni-dati">
          <button type="button" onClick={() => changeZoom(zoom - ZOOM_STEP)} aria-label="Riduci lo zoom">
            −
          </button>
          <span class="num" aria-live="polite">
            {Math.round(zoom * 100)}%
          </span>
          <button type="button" onClick={() => changeZoom(zoom + ZOOM_STEP)} aria-label="Ingrandisci lo zoom">
            +
          </button>
          <button type="button" onClick={() => changeZoom(1)}>
            100%
          </button>
        </div>
        <p class="nota piccola">Vale per tutta l'app. Scorciatoie: ⌘+ per ingrandire, ⌘− per ridurre, ⌘0 per tornare al 100%.</p>
      </section>

      <section>
        <h2>Voce e microfono</h2>
        <dl class="dettagli">
          <dt>Voce</dt>
          <dd>
            {voice === undefined
              ? "…"
              : voice ??
                "nessuna voce cinese trovata. Su Mac aggiungila in Impostazioni di Sistema > Accessibilità > Contenuti letti > Voce di sistema > Gestisci voci."}
          </dd>
          <dt>Microfono</dt>
          <dd>{MIC_TEXT[mic]}</dd>
        </dl>
        <label class="riga-interruttore">
          <span class="interruttore">
            <input
              type="checkbox"
              checked={autoAudio}
              onChange={(e) => {
                const on = (e.currentTarget as HTMLInputElement).checked;
                saveAutoAudio(on);
                setAutoAudio(on);
              }}
            />
            <span aria-hidden="true" />
          </span>
          Ascolta la parola da solo quando giri la carta
        </label>
        <div class="azioni-dati">
          <button type="button" disabled title="Arriva con la pronuncia (fase 4)">
            Rifai la taratura
          </button>
        </div>
      </section>

      <Fonti />
    </div>
  );
}
