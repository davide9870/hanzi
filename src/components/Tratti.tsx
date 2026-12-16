/**
 * Scrittura a mano e ordine dei tratti, con Hanzi Writer.
 * I dati dei tratti stanno in public/data/strokes/ (un file per carattere),
 * quindi tutto funziona senza internet.
 */
import HanziWriter from "hanzi-writer";
import type { CharacterJson } from "hanzi-writer";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Mizige } from "./Mizige";
import { drawOutcome, mergeStats, NO_STATS, type StrokeStats } from "../lib/scrivi";

const COLORI = {
  inchiostro: "#1A2238",
  suggerimento: "rgba(44, 85, 201, 0.55)",
  contorno: "#D8DCD3",
};

type CharData = CharacterJson;

/** Carica i dati dei tratti di un carattere dalla cartella dell'app. */
function charDataLoader(char: string, onLoad: (data: CharData) => void, onError: (e?: unknown) => void) {
  fetch(`${import.meta.env.BASE_URL}data/strokes/${encodeURIComponent(char)}.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Mancano i tratti di ${char}`))))
    .then(onLoad, onError);
}

const SIZE = 260;

// ---------------------------------------------------------------------------
// Disegna
// ---------------------------------------------------------------------------

type CharState = "pending" | "done" | "shown";

interface DrawProps {
  /** Parola da scrivere (un quadrato per carattere). */
  word: string;
  /** Chiamata quando tutti i caratteri sono completati (o mostrati). */
  onFinish: (stats: StrokeStats) => void;
}

/** Quiz tratto per tratto: un quadrato per carattere, si scrive un carattere alla volta. */
export function DrawBoard({ word, onFinish }: DrawProps) {
  const chars = useMemo(() => [...word], [word]);
  const hosts = useRef<(HTMLDivElement | null)[]>([]);
  const writers = useRef<HanziWriter[]>([]);
  const stats = useRef<StrokeStats[]>(chars.map(() => ({ ...NO_STATS })));
  const totals = useRef<number[]>(chars.map(() => 0));
  const [states, setStates] = useState<CharState[]>(chars.map(() => "pending"));
  const [active, setActive] = useState(0);
  const [strokes, setStrokes] = useState<number[]>(chars.map(() => 0)); // tratti fatti, per carattere
  const [totalsView, setTotalsView] = useState<number[]>(chars.map(() => 0));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hinted, setHinted] = useState(false);
  const finished = useRef(false);

  const setAt = <T,>(set: (f: (a: T[]) => T[]) => void, i: number, v: T) =>
    set((a) => a.map((x, k) => (k === i ? v : x)));

  function finishIfDone(next: CharState[]) {
    if (!finished.current && next.every((s) => s !== "pending")) {
      finished.current = true;
      onFinish(mergeStats(stats.current));
    }
  }

  function startQuiz(i: number, from = 0) {
    const w = writers.current[i];
    if (!w) return;
    setHinted(false);
    void w.quiz({
      quizStartStrokeNum: from,
      showHintAfterMisses: false,
      highlightOnComplete: false,
      leniency: 1,
      onCorrectStroke: (d) => {
        setAt(setStrokes, i, d.strokeNum + 1);
        setHinted(false);
      },
      onMistake: () => {
        stats.current[i].mistakes++;
      },
      onComplete: () => {
        setStates((prev) => {
          const next = prev.map((s, k) => (k === i ? ("done" as const) : s));
          finishIfDone(next);
          return next;
        });
        setActive((a) => Math.min(a + 1, chars.length - 1));
      },
    });
    setAt(setStrokes, i, from);
  }

  // Crea un Hanzi Writer per ogni carattere e avvia il quiz del primo.
  useEffect(() => {
    let vivo = true;
    writers.current = chars.map((c, i) => {
      const host = hosts.current[i]!;
      host.innerHTML = "";
      const w = HanziWriter.create(host, c, {
        width: SIZE,
        height: SIZE,
        padding: 16,
        charDataLoader,
        showCharacter: false,
        showOutline: false,
        strokeColor: COLORI.inchiostro,
        drawingColor: COLORI.inchiostro,
        highlightColor: COLORI.suggerimento,
        outlineColor: COLORI.contorno,
        drawingWidth: 6,
        showHintAfterMisses: false,
        onLoadCharDataError: () => vivo && setLoadError(`Non trovo i dati dei tratti di «${c}».`),
        onLoadCharDataSuccess: (d) => {
          totals.current[i] = d.strokes.length;
          if (vivo) setAt(setTotalsView, i, d.strokes.length);
        },
      });
      return w;
    });
    startQuiz(0);
    return () => {
      vivo = false;
      writers.current.forEach((w) => w.cancelQuiz());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word]);

  // Quando passa al carattere successivo, ne avvia il quiz.
  const startedFor = useRef(0);
  useEffect(() => {
    if (active !== startedFor.current && states[active] === "pending") {
      startedFor.current = active;
      startQuiz(active);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, states]);

  const cur = active;
  const busy = states[cur] !== "pending";
  const done = states.every((s) => s !== "pending");

  function undo() {
    const n = strokes[cur];
    if (busy || n <= 0) return;
    writers.current[cur].cancelQuiz();
    startQuiz(cur, n - 1);
  }
  function restart() {
    if (busy) return;
    writers.current[cur].cancelQuiz();
    startQuiz(cur, 0);
  }
  function hint() {
    if (busy) return;
    stats.current[cur].hints++;
    setHinted(true);
    void writers.current[cur].highlightStroke(strokes[cur]);
  }
  function solution() {
    if (busy) return;
    stats.current[cur].solutionShown = true;
    const w = writers.current[cur];
    w.cancelQuiz();
    void w.showCharacter();
    setStates((prev) => {
      const next = prev.map((s, k) => (k === cur ? ("shown" as const) : s));
      finishIfDone(next);
      return next;
    });
    setActive((a) => Math.min(a + 1, chars.length - 1));
  }

  if (loadError) return <p class="errore">{loadError}</p>;

  return (
    <div class="disegna">
      <div class="disegna__quadrati">
        {chars.map((_c, i) => (
          <div key={i} class="disegna__col">
            <Mizige size={SIZE} state={states[i] !== "pending" ? "done" : i === active ? "active" : "normal"}>
              <div
                class="disegna__host"
                ref={(el) => {
                  hosts.current[i] = el;
                }}
                aria-label={`Quadrato per scrivere il carattere ${i + 1}`}
              />
            </Mizige>
            <div class="nota piccola disegna__didascalia" aria-live="polite">
              {states[i] === "done" && `Completato, ${totalsView[i]} tratti su ${totalsView[i]}`}
              {states[i] === "shown" && "Soluzione mostrata"}
              {states[i] === "pending" &&
                i === active &&
                (totalsView[i]
                  ? `Tratto ${Math.min(strokes[i] + 1, totalsView[i])} di ${totalsView[i]}`
                  : "Carico i tratti…")}
            </div>
          </div>
        ))}
      </div>
      <div class="azioni disegna__azioni" role="group" aria-label="Aiuti per il disegno">
        <button type="button" onClick={undo} disabled={busy || strokes[cur] === 0}>
          Annulla tratto
        </button>
        <button type="button" onClick={restart} disabled={busy}>
          Ricomincia
        </button>
        <button type="button" onClick={hint} disabled={busy || hinted}>
          Suggerimento
        </button>
        <button type="button" onClick={solution} disabled={busy}>
          Mostra la soluzione
        </button>
      </div>
      {done && <p class="nota piccola disegna__fine">{outcomeLine(drawOutcome(mergeStats(stats.current)))}</p>}
    </div>
  );
}

function outcomeLine(o: ReturnType<typeof drawOutcome>) {
  return o === "clean" ? "Senza aiuti." : o === "helped" ? "Con qualche aiuto o tratto sbagliato." : "Hai guardato la soluzione.";
}

// ---------------------------------------------------------------------------
// Ordine dei tratti (animazione, per il retro della carta)
// ---------------------------------------------------------------------------

/** Animazione dell'ordine dei tratti di ogni carattere della parola, in ripetizione. */
export function StrokeOrder({ word, onClose }: { word: string; onClose: () => void }) {
  const hosts = useRef<(HTMLDivElement | null)[]>([]);
  const chars = useMemo(() => [...word], [word]);
  const [error, setError] = useState(false);

  useEffect(() => {
    const writers = chars.map((c, i) => {
      const host = hosts.current[i]!;
      host.innerHTML = "";
      const w = HanziWriter.create(host, c, {
        width: 160,
        height: 160,
        padding: 10,
        charDataLoader,
        strokeColor: COLORI.inchiostro,
        outlineColor: COLORI.contorno,
        delayBetweenLoops: 1200,
        onLoadCharDataError: () => setError(true),
      });
      void w.loopCharacterAnimation();
      return w;
    });
    return () => writers.forEach((w) => void w.pauseAnimation());
  }, [chars]);

  return (
    <div class="ordine-tratti">
      <div class="ordine-tratti__quadrati">
        {chars.map((c, i) => (
          <Mizige key={i} size={160}>
            <div ref={(el) => {
                  hosts.current[i] = el;
                }} class="disegna__host" aria-label={`Ordine dei tratti di ${c}`} />
          </Mizige>
        ))}
      </div>
      {error && <p class="nota piccola">Per qualche carattere mancano i dati dei tratti.</p>}
      <button type="button" class="link" onClick={onClose}>
        Chiudi
      </button>
    </div>
  );
}
