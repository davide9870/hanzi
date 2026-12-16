/** Coda di studio e statistiche dei mazzi. Solo logica, nessuna interfaccia. */
import type { Deck, Word } from "../data/types";
import type { CardKind, ProgressStore, Settings } from "../store/progress";

export interface DeckRow {
  deck: Deck;
  /** Mazzo attivo (le sue parole entrano nella coda di oggi). */
  active: boolean;
  total: number;
  /** Parole da ripassare adesso. */
  due: number;
  /** Parole nuove che entrano oggi. */
  newToday: number;
  /** Parole già iniziate. */
  started: number;
}

export interface Plan {
  rows: DeckRow[];
  /** Parole con almeno una carta (tra quelle richieste) in scadenza, le più scadute prima. */
  dueIds: string[];
  /** Carte in scadenza una per una (parola + tipo di carta), le più scadute prima. */
  dueCards: { word: string; card: CardKind }[];
  newIds: string[];
}

/** Mazzi attivi: quelli scelti, oppure tutti i mazzi HSK se non si è mai scelto. */
export function isDeckActive(deck: Deck, settings: Pick<Settings, "activeDecks">): boolean {
  return settings.activeDecks ? settings.activeDecks.includes(deck.id) : deck.kind === "hsk";
}

export interface PlanOptions {
  /** Carte da considerare per i ripassi. Per ora solo il riconoscimento ha un esercizio. */
  cards?: CardKind[];
  /** Limite di parole nuove (predefinito: dalle impostazioni). */
  newPerDay?: number;
  /** Parole senza esercizio di scrittura (mancano i dati dei tratti): la loro carta scrittura non entra in coda. */
  skipWrite?: (word: string) => boolean;
}

/**
 * Ripassi = carte già iniziate con scadenza passata, dai mazzi attivi.
 * Parole nuove = le prime non iniziate dei mazzi attivi, nell'ordine dei
 * mazzi, fino al limite giornaliero meno quelle già iniziate oggi.
 * Una parola che sta in più mazzi conta una volta sola: il progresso è
 * della parola, non del mazzo.
 */
export function buildPlan(
  decks: readonly Deck[],
  store: ProgressStore,
  now: number,
  opts: PlanOptions = {},
): Plan {
  const kinds = opts.cards ?? ["recognize"];
  const settings = store.settings;
  let budget = Math.max(0, (opts.newPerDay ?? settings.newPerDay) - store.newIntroducedOn(now));
  const seenDue = new Set<string>();
  const seenNew = new Set<string>();
  const dueCards: Plan["dueCards"] = [];
  const newIds: string[] = [];
  const rows: DeckRow[] = [];
  const wordDue = new Map<string, number>();

  for (const deck of decks) {
    const active = isDeckActive(deck, settings);
    let due = 0;
    let started = 0;
    let newToday = 0;
    for (const id of deck.words) {
      if (store.get(id, "recognize")) started++;
      let isDue = false;
      for (const k of kinds) {
        if (k === "write" && opts.skipWrite?.(id)) continue;
        const c = store.get(id, k);
        if (!c || c.due > now) continue;
        isDue = true;
        const key = `${id}|${k}`;
        if (active && !seenDue.has(key)) {
          seenDue.add(key);
          dueCards.push({ word: id, card: k });
          wordDue.set(id, Math.min(wordDue.get(id) ?? Infinity, c.due));
        }
      }
      if (isDue) due++;
      if (!store.get(id, "recognize")) {
        if (seenNew.has(id)) newToday++;
        else if (active && budget > 0) {
          budget--;
          newToday++;
          seenNew.add(id);
          newIds.push(id);
        }
      }
    }
    rows.push({ deck, active, total: deck.words.length, due, newToday, started });
  }
  const dueOf = (w: string, k: CardKind) => store.get(w, k)!.due;
  dueCards.sort((a, b) => dueOf(a.word, a.card) - dueOf(b.word, b.card));
  const dueIds = [...wordDue.keys()].sort((a, b) => wordDue.get(a)! - wordDue.get(b)!);
  return { rows, dueIds, dueCards, newIds };
}

/** Sequenza della sessione: prima i ripassi, poi le parole nuove. */
export function sessionQueue(plan: Plan): string[] {
  return [...plan.dueIds, ...plan.newIds];
}

/** Che esercizio si fa: uno solo dei due, oppure alternati. */
export type ExerciseMode = "recognize" | "write" | "mix";

/** Una carta da studiare in sessione. */
export interface SessionItem {
  word: string;
  card: CardKind;
}

/**
 * Carte della sessione per l'esercizio scelto.
 * - Riconosci il pinyin: ripassi del riconoscimento, poi le parole nuove.
 * - Scrivi il carattere: solo le carte scrittura in scadenza (si sbloccano
 *   dopo il primo ripasso riuscito del riconoscimento).
 * - Alterna: prima le carte scrittura, poi il riconoscimento e le nuove. Così
 *   si prova a scrivere un carattere prima di rivederlo nell'altro esercizio.
 * `plan` va costruito con entrambe le carte (`cards: ["recognize", "write"]`).
 */
export function sessionItems(plan: Plan, mode: ExerciseMode): SessionItem[] {
  const due = (k: CardKind) => plan.dueCards.filter((c) => c.card === k).map((c) => ({ word: c.word, card: k }));
  const fresh = plan.newIds.map((word) => ({ word, card: "recognize" as const }));
  if (mode === "write") return due("write");
  if (mode === "recognize") return [...due("recognize"), ...fresh];
  return [...due("write"), ...due("recognize"), ...fresh];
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
