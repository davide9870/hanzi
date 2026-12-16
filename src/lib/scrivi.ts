/**
 * Logica dell'esercizio "Scrivi il carattere" (pinyin + italiano → carattere).
 * Solo funzioni pure: l'interfaccia sta in src/pages/Scrivi.tsx.
 */
import type { Grade } from "./pinyin";
import type { WriteOutcome } from "../store/events";

/** Modo di rispondere; l'app ricorda l'ultimo usato. */
export type WriteMode = "disegna" | "scegli" | "tastiera";
export const WRITE_MODES: readonly WriteMode[] = ["disegna", "scegli", "tastiera"];
export const WRITE_MODE_LABELS: Record<WriteMode, string> = {
  disegna: "Disegna",
  scegli: "Scegli tra simili",
  tastiera: "Tastiera cinese",
};

/** Cosa è successo mentre si disegnava un carattere. */
export interface StrokeStats {
  /** Tratti sbagliati (ogni tentativo fuori strada conta uno). */
  mistakes: number;
  /** Suggerimenti chiesti con il pulsante. */
  hints: number;
  /** Ha guardato la soluzione. */
  solutionShown: boolean;
}
export const NO_STATS: StrokeStats = { mistakes: 0, hints: 0, solutionShown: false };

/** Somma le statistiche dei caratteri di una parola. */
export function mergeStats(list: readonly StrokeStats[]): StrokeStats {
  return list.reduce<StrokeStats>(
    (a, s) => ({
      mistakes: a.mistakes + s.mistakes,
      hints: a.hints + s.hints,
      solutionShown: a.solutionShown || s.solutionShown,
    }),
    NO_STATS,
  );
}

/**
 * Esito del disegno: soluzione mostrata → fallito; suggerimenti o tratti
 * sbagliati → con aiuto; altrimenti pulito.
 */
export function drawOutcome(s: StrokeStats): WriteOutcome {
  if (s.solutionShown) return "failed";
  if (s.hints > 0 || s.mistakes > 0) return "helped";
  return "clean";
}

/** Voto proposto: senza aiuti Bene, con aiuti Difficile, fallito Di nuovo. */
export function suggestWriteGrade(outcome: WriteOutcome): Grade {
  return outcome === "clean" ? 3 : outcome === "helped" ? 2 : 1;
}

/** Esito di una scelta tra simili o di una risposta con la tastiera: giusta al primo colpo o no. */
export function chooseOutcome(correct: boolean): WriteOutcome {
  return correct ? "clean" : "failed";
}

/** Confronta quanto scritto con la tastiera cinese con la parola (spazi e invii ignorati). */
export function checkTyped(answer: string, word: { simp: string; trad?: string }): boolean {
  const norm = (s: string) => s.normalize("NFC").replace(/\s+/g, "");
  const a = norm(answer);
  return a !== "" && a === norm(word.simp);
}

// ---------------------------------------------------------------------------
// Scegli tra simili
// ---------------------------------------------------------------------------

/** Per ogni carattere, quelli simili per forma o componenti (dal più simile). */
export type SimilarMap = Record<string, string[]>;

/**
 * Punteggio di somiglianza tra due parole della stessa lunghezza: ogni
 * posizione uguale vale 1, simile 2, diversa non simile = parola scartata (null).
 * Le parole identiche o senza nessuna posizione simile si scartano.
 */
export function similarity(target: string, other: string, similar: SimilarMap): number | null {
  const a = [...target];
  const b = [...other];
  if (a.length !== b.length || target === other) return null;
  let score = 0;
  let different = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    const rank = similar[a[i]]?.indexOf(b[i]) ?? -1;
    if (rank < 0) return null;
    different++;
    score += 10 - rank; // più in alto nell'elenco dei simili = più simile
  }
  return different ? score / different : null;
}

/** Mescola con un generatore di numeri casuali dato (per i test: deterministico). */
function shuffle<T>(arr: readonly T[], rnd: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface Choices {
  /** Le opzioni (parole in cinese) in ordine di visualizzazione. */
  options: string[];
  /** Indice della risposta giusta in `options`. */
  correct: number;
}

/**
 * Sei opzioni: la parola giusta e 5 sbagliate con lo stesso numero di
 * caratteri. Le sbagliate sono prima parole vere dell'app con caratteri
 * simili; se non bastano si sostituiscono caratteri con simili (anche non
 * dell'app) e, in ultima istanza, si prendono parole a caso della stessa
 * lunghezza, così le sei opzioni ci sono sempre.
 */
export function buildChoices(
  target: string,
  allWords: readonly string[],
  similar: SimilarMap,
  rnd: () => number = Math.random,
  count = 6,
): Choices {
  const wrong = count - 1;
  const chosen: string[] = [];
  const seen = new Set([target]);
  const add = (w: string) => {
    if (chosen.length < wrong && !seen.has(w)) {
      seen.add(w);
      chosen.push(w);
    }
  };

  const len = [...target].length;
  const sameLen = allWords.filter((w) => [...w].length === len && w !== target);

  // 1) parole vere con tutti i caratteri uguali o simili.
  const scored = sameLen
    .map((w) => ({ w, s: similarity(target, w, similar) }))
    .filter((x): x is { w: string; s: number } => x.s !== null)
    .sort((x, y) => y.s - x.s || (x.w < y.w ? -1 : 1));
  for (const { w } of scored.slice(0, wrong * 2).length > wrong
    ? shuffle(scored.slice(0, wrong * 2), rnd)
    : scored) add(w);

  // 2) un carattere sostituito con un simile (parola non per forza vera).
  const chars = [...target];
  const slots = shuffle(
    chars.map((_, i) => i).filter((i) => similar[chars[i]]?.length),
    rnd,
  );
  for (let round = 0; round < 3 && chosen.length < wrong; round++) {
    for (const i of slots) {
      const alt = similar[chars[i]][round];
      if (alt) add(chars.map((c, k) => (k === i ? alt : c)).join(""));
    }
  }

  // 3) parole a caso della stessa lunghezza (o dei caratteri a caso, per parole uniche).
  for (const w of shuffle(sameLen, rnd)) add(w);

  const options = shuffle([target, ...chosen], rnd);
  return { options, correct: options.indexOf(target) };
}
