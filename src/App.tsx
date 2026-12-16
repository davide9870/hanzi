/** Guscio dell'app: sceglie tra le schermate di navigazione e la sessione di studio. */
import { useEffect, useState } from "preact/hooks";
import { Sidebar, type Section } from "./components/Sidebar";
import { loadDataset } from "./data/load";
import { markStrokes } from "./data/strokes";
import type { Dataset } from "./data/types";
import { applyCustom } from "./lib/custom";
import { buildPlan, sessionItems, type ExerciseMode, type Plan, type SessionItem } from "./lib/queue";
import { Dati } from "./pages/Dati";
import { Mazzi } from "./pages/Mazzi";
import { Statistiche } from "./pages/Statistiche";
import { Sessione } from "./pages/Sessione";
import { Studia } from "./pages/Studia";
import { applyTranslations, flushOnHide, openStore } from "./store";
import { refreshBackup, type BackupStatus } from "./store/backup-status";
import type { EventStore } from "./store/progress";

export function App() {
  const [data, setData] = useState<Dataset | null>(null);
  const [store, setStore] = useState<EventStore | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<Section>("studia");
  const [queue, setQueue] = useState<SessionItem[] | null>(null);
  // Cambia a ogni ripasso: obbliga a ricalcolare la coda di oggi.
  const [tick, setTick] = useState(0);
  // Parole nuove oltre il limite di oggi, chieste da Studia (si azzera al riavvio).
  const [extraNew, setExtraNew] = useState(0);
  const [backup, setBackup] = useState<BackupStatus | null>(null);

  /** Rimette nei dati i mazzi e le parole creati a mano, dopo una modifica o un'importazione. */
  const refreshCustom = (d: Dataset, s: EventStore) => {
    applyCustom(d, s);
    void markStrokes(d).then((changed) => changed && setTick((t) => t + 1));
    setTick((t) => t + 1);
  };

  useEffect(() => {
    // Parole e progressi si caricano insieme; poi si applicano le traduzioni corrette a mano.
    Promise.all([loadDataset(), openStore()]).then(
      ([d, s]) => {
        applyTranslations(d, s);
        applyCustom(d, s);
        void markStrokes(d).then((changed) => changed && setTick((t) => t + 1));
        flushOnHide(s);
        setStore(s);
        setData(d);
        // Backup di oggi, se manca: in background, senza far aspettare l'avvio.
        void refreshBackup(s).then(setBackup);
      },
      (e) => setError(String(e.message ?? e)),
    );
  }, []);

  // ⌘, apre le impostazioni (nella pagina Dati), come in ogni app per Mac.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.metaKey && e.key === ",") {
        e.preventDefault();
        setQueue(null);
        setSection("dati");
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  if (error) return <p class="errore">Non riesco a caricare i dati: {error}</p>;
  if (!data || !store) return <p class="caricamento nota">Carico le parole…</p>;

  if (queue) {
    return (
      <Sessione
        data={data}
        queue={queue}
        store={store}
        onExit={() => {
          void store.flush();
          setQueue(null);
          setTick((t) => t + 1);
          // Se la sessione è finita dopo le 24, il backup di "oggi" può mancare.
          void refreshBackup(store).then(setBackup);
        }}
      />
    );
  }

  const plan: Plan = buildPlan(data.decks, store, Date.now(), {
    cards: ["recognize", "write"],
    newPerDay: store.settings.newPerDay + extraNew,
    skipWrite: (id) => !!data.words.get(id)?.noStrokes,
  }); // tick forza il ricalcolo
  void tick;
  return (
    <div class="shell">
      <Sidebar active={section} onNavigate={setSection} due={plan.dueCards.length} backup={backup} />
      <main class="content">
        {section === "studia" && (
          <Mazzi
            data={data}
            rows={plan.rows}
            store={store}
            onChange={() => setTick((t) => t + 1)}
            onCustomChange={() => refreshCustom(data, store)}
            header={
              <Studia
                data={data}
                plan={plan}
                store={store}
                onMoreNew={(n) => setExtraNew((x) => x + n)}
                onStart={(mode: ExerciseMode) => setQueue(sessionItems(plan, mode))}
              />
            }
          />
        )}
        {section === "statistiche" && (
          <Statistiche
            rows={plan.rows}
            store={store}
            onReview={(words) => setQueue(words.map((word) => ({ word, card: "recognize" as const })))}
          />
        )}
        {section === "dati" && (
          <Dati store={store} backup={backup} onBackup={setBackup} onChange={() => refreshCustom(data, store)} />
        )}
      </main>
    </div>
  );
}
