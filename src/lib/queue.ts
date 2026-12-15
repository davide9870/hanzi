/** Coda di studio e statistiche dei mazzi. Solo logica, nessuna interfaccia. */
import type { Deck, Word } from "../data/types";
import { dayKey, type ProgressStore } from "../store/progress";

export const NEW_PER_DAY = 20;

export interface DeckRow {
  deck: Deck;
  total: number;
  /** Parole da ripassare adesso. */
  due: number;
  /** Parole nuove che entrano oggi (solo mazzi HSK). */
  newToday: number;
  /** Parole già iniziate. */
  started: number;
}

export interface Plan {
  rows: DeckRow[];
  dueIds: string[];
  newIds: string[];
}

/**
 * Ripassi = carte già iniziate con scadenza passata (le più scadute prima).
 * Parole nuove = le prime non iniziate dei mazzi HSK, in ordine di livello,
 * fino al limite giornaliero meno quelle già iniziate oggi.
 */
export function buildPlan(
  decks: readonly Deck[],
  store: ProgressStore,
  now: number,
  newPerDay = NEW_PER_DAY,
): Plan {
  let budget = Math.max(0, newPerDay - store.newIntroducedOn(dayKey(now)));
  const dueSeen = new Set<string>();
  const newIds: string[] = [];
  const dueIds: string[] = [];
  const rows: DeckRow[] = [];

  for (const deck of decks) {
    let due = 0;
    let started = 0;
    let newToday = 0;
    for (const id of deck.words) {
      const c = store.get(id);
      if (c) {
        started++;
        if (c.due <= now) {
          due++;
          if (!dueSeen.has(id)) {
            dueSeen.add(id);
            dueIds.push(id);
          }
        }
      } else if (deck.kind === "hsk" && budget > 0) {
        budget--;
        newToday++;
        newIds.push(id);
      }
    }
    rows.push({ deck, total: deck.words.length, due, newToday, started });
  }
  dueIds.sort((a, b) => store.get(a)!.due - store.get(b)!.due);
  return { rows, dueIds, newIds };
}

/** Sequenza della sessione: prima i ripassi, poi le parole nuove. */
export function sessionQueue(plan: Plan): string[] {
  return [...plan.dueIds, ...plan.newIds];
}

/** Stima grossolana: circa 20 secondi a carta. */
export function estimateMinutes(cards: number): number {
  return Math.max(1, Math.round((cards * 20) / 60));
}

/** Etichetta della categoria grammaticale. */
const POS: Record<string, string> = {
  n: "nome",
  v: "verbo",
  adj: "aggettivo",
  adv: "avverbio",
  idiom: "espressione idiomatica",
  cl: "classificatore",
  conj: "congiunzione",
  pron: "pronome",
  num: "numerale",
  phrase: "locuzione",
  prep: "preposizione",
  part: "particella",
  suf: "suffisso",
  numcl: "numerale-classificatore",
  intj: "interiezione",
  pref: "prefisso",
  onom: "onomatopea",
};
export function posLabel(w: Word): string {
  return (w.pos ?? []).map((p) => POS[p] ?? p).join(", ");
}

/** Significato da mostrare: italiano se c'è, altrimenti inglese. */
export function meaning(w: Word): { text: string; lang: "it" | "en"; machine: boolean } {
  if (w.it) return { text: w.it, lang: "it", machine: w.it_status === "machine" };
  return { text: w.en.slice(0, 4).join("; "), lang: "en", machine: false };
}
