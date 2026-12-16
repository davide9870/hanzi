/** Guscio dell'app: sceglie tra le schermate di navigazione e la sessione di studio. */
import { useEffect, useState } from "preact/hooks";
import { Sidebar, type Section } from "./components/Sidebar";
import { loadDataset } from "./data/load";
import type { Dataset } from "./data/types";
import { buildPlan, sessionItems, type ExerciseMode, type Plan, type SessionItem } from "./lib/queue";
import { Segnaposto } from "./pages/Segnaposto";
import { Sessione } from "./pages/Sessione";
import { Studia } from "./pages/Studia";
import { Preview } from "./pages/Preview";
import { applyTranslations, flushOnHide, openStore } from "./store";
import type { EventStore } from "./store/progress";

export function App() {
  const [data, setData] = useState<Dataset | null>(null);
  const [store, setStore] = useState<EventStore | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<Section>("studia");
  const [queue, setQueue] = useState<SessionItem[] | null>(null);
  // Cambia a ogni ripasso: obbliga a ricalcolare la coda di oggi.
  const [tick, setTick] = useState(0);

  useEffect(() => {
    // Parole e progressi si caricano insieme; poi si applicano le traduzioni corrette a mano.
    Promise.all([loadDataset(), openStore()]).then(
      ([d, s]) => {
        applyTranslations(d, s);
        flushOnHide(s);
        setStore(s);
        setData(d);
      },
      (e) => setError(String(e.message ?? e)),
    );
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
        }}
      />
    );
  }

  const plan: Plan = buildPlan(data.decks, store, Date.now(), { cards: ["recognize", "write"] }); // tick forza il ricalcolo
  void tick;
  return (
    <div class="shell">
      <Sidebar active={section} onNavigate={setSection} due={plan.dueCards.length} />
      <main class="content">
        {section === "studia" && <Studia data={data} plan={plan} store={store} onStart={(mode: ExerciseMode) => setQueue(sessionItems(plan, mode))} />}
        {section === "mazzi" && <Segnaposto titolo="Mazzi" testo="L'elenco dei mazzi arriva nella prossima parte della fase 2." />}
        {section === "statistiche" && <Segnaposto titolo="Statistiche" testo="Le statistiche arrivano nella fase 5." />}
        {section === "dati" && <Segnaposto titolo="Dati e sincronizzazione" testo="Backup e ripristino arrivano nella fase 5." />}
        {section === "anteprima" && <Preview />}
      </main>
    </div>
  );
}
