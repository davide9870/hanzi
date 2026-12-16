/**
 * Archivio dei progressi: interfaccia per l'interfaccia grafica + versione a eventi.
 *
 * Come funziona `EventStore`:
 * 1. ogni risposta diventa un evento immutabile, scritto nell'archivio
 *    della piattaforma (IndexedDB sul Mac e nel browser);
 * 2. lo stato FSRS di ogni carta si ricava applicando gli eventi in ordine
 *    (`ProgressState`) e resta in memoria, così le schermate lo leggono
 *    subito, senza attese;
 * 3. una copia dello stato (la cache) si salva ogni tanto: all'avvio si
 *    riparte dalla cache e si applicano solo gli eventi successivi.
 *    Se qualcosa non torna (cache vecchia, conteggi diversi, ritenzione
 *    cambiata) si ricalcola tutto dagli eventi: gli eventi sono la verità,
 *    la cache è solo una scorciatoia.
 */
import type { Grade, Outcome } from "../lib/pinyin";
import type { EventLog } from "../platform/eventlog";
import { backupToText, makeBackup, parseBackup } from "./backup";
import {
  uuidv7,
  CUSTOM_DECK_PREFIX,
  CUSTOM_WORD_PREFIX,
  MAX_COMMENT,
  type CardKind,
  type EventInput,
  type ProgressEvent,
  type PronunciationResult,
  type Settings,
  type WriteOutcome,
} from "./events";
import {
  cardKey,
  dayStart,
  nextDayStart,
  ProgressState,
  SNAPSHOT_VERSION,
  type CardState,
  type CustomDeck,
  type CustomWord,
} from "./scheduler";

export type { CardKind, Settings } from "./events";
export type { CardState, CustomDeck, CustomWord } from "./scheduler";
export { dayStart, nextDayStart } from "./scheduler";

export interface ReviewInput {
  word: string;
  /** Predefinita: "recognize". */
  card?: CardKind;
  grade: Grade;
  pinyin?: Outcome | "unknown" | null;
  write?: WriteOutcome | null;
  pronunciation?: PronunciationResult | null;
  /** Tempo di risposta in ms. */
  ms?: number | null;
  /** Coppie [tono atteso, tono scritto] delle sillabe giuste (per la matrice dei toni). */
  tones?: [number, number][] | null;
  /** Ora della risposta (predefinita: adesso). */
  at?: number;
}

export interface ImportResult {
  /** Eventi nuovi aggiunti. */
  added: number;
  /** Eventi che c'erano già (ignorati). */
  duplicates: number;
  /** Eventi non validi (scartati). */
  invalid: number;
}

/** Soglia di difficoltà FSRS (1–10) oltre la quale una parola "si dimentica spesso". */
export const FORGOTTEN_DIFFICULTY = 8;
/** Finestra di "Toni sbagliati di recente". */
export const RECENT_TONE_DAYS = 30;

export interface ProgressStore {
  readonly settings: Settings;
  get(word: string, card?: CardKind): CardState | undefined;
  /** Tutte le carte iniziate (o sbloccate) del tipo indicato; senza tipo, tutte. */
  all(card?: CardKind): CardState[];
  /** Registra una risposta e restituisce lo stato aggiornato della carta. */
  review(input: ReviewInput): CardState;
  /** Quante parole nuove sono state iniziate nella giornata di studio che contiene `now`. */
  newIntroducedOn(now: number): number;
  /** In quanto tempo tornerebbe la carta con ciascun voto (per le etichette dei pulsanti). */
  previewIntervals(word: string, card?: CardKind, now?: number): Record<Grade, number>;
  /** Parole con un errore di tono negli ultimi 30 giorni. */
  recentToneErrors(now: number): string[];
  /** Parole con difficoltà FSRS alta. */
  oftenForgotten(): string[];
  /** Traduzione italiana corretta a mano, se c'è. */
  translation(word: string): string | undefined;
  editTranslation(word: string, it: string): void;
  /** Commento personale sulla parola ("" se non c'è). Vale in tutti i mazzi. */
  comment(word: string): string;
  /** Salva il commento della parola; un testo vuoto lo cancella. */
  setComment(word: string, text: string, at?: number): void;
  setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>;
  /** Numero di eventi (risposte, correzioni, impostazioni). */
  eventCount(): number;
  exportBackup(now?: number): Promise<string>;
  importBackup(text: string): Promise<ImportResult>;
  /** Aspetta che tutto sia scritto e salva la cache. */
  flush(): Promise<void>;
}

/** Salva la cache ogni tanti eventi (oltre che a `flush`). */
const CACHE_EVERY = 25;

export class EventStore implements ProgressStore {
  private writing: Promise<void> = Promise.resolve();
  private sinceCache = 0;
  /** Eventi già applicati in memoria ma non ancora scritti nell'archivio. */
  private unwritten = new Map<string, ProgressEvent>();
  /** Ultimo errore di scrittura (per mostrarlo nella pagina Dati). */
  lastError: unknown = null;

  private constructor(
    private log: EventLog,
    private state: ProgressState,
    readonly device: string,
  ) {}

  /** Apre l'archivio: riparte dalla cache se è buona, altrimenti ricalcola dagli eventi. */
  static async open(log: EventLog): Promise<EventStore> {
    const device = await log.deviceId();
    const [cache, total] = await Promise.all([log.loadCache(), log.count()]);
    let state: ProgressState | null = null;
    if (cache && cache.v === SNAPSHOT_VERSION) {
      const s = ProgressState.fromSnapshot(cache);
      const tail = await log.after(cache.upto);
      for (const e of tail) s.apply(e);
      // La cache è buona solo se torna il conteggio e la ritenzione non è cambiata.
      if (s.count === total && s.settings.retention === s.retention) state = s;
    }
    const store = new EventStore(log, state ?? ProgressState.replay(await log.all()), device);
    if (!state) await store.saveCache();
    return store;
  }

  get settings() {
    return this.state.settings;
  }

  get(word: string, card: CardKind = "recognize") {
    return this.state.cards.get(cardKey(word, card));
  }

  all(card?: CardKind) {
    const out = [...this.state.cards.values()];
    return card ? out.filter((c) => c.card === card) : out;
  }

  review(input: ReviewInput): CardState {
    const card = input.card ?? "recognize";
    this.record({
      type: "review",
      word: input.word,
      card,
      grade: input.grade,
      pinyin: input.pinyin ?? null,
      write: input.write ?? null,
      pronunciation: input.pronunciation ?? null,
      ms: input.ms ?? null,
      ...(input.tones ? { tones: input.tones } : {}),
    }, input.at);
    return this.get(input.word, card)!;
  }

  newIntroducedOn(now: number) {
    const from = dayStart(now);
    const to = nextDayStart(now);
    let n = 0;
    for (const c of this.state.cards.values()) {
      if (c.card === "recognize" && c.firstReview !== null && c.firstReview >= from && c.firstReview < to) n++;
    }
    return n;
  }

  previewIntervals(word: string, card: CardKind = "recognize", now = Date.now()) {
    return this.state.preview(word, card, now);
  }

  recentToneErrors(now: number) {
    const since = now - RECENT_TONE_DAYS * 86_400_000;
    return [...this.state.toneErrors].filter(([, t]) => t >= since).map(([w]) => w);
  }

  oftenForgotten() {
    const words = new Set<string>();
    for (const c of this.state.cards.values()) {
      if (c.reps > 0 && c.difficulty >= FORGOTTEN_DIFFICULTY) words.add(c.word);
    }
    return [...words];
  }

  translation(word: string) {
    return this.state.translations.get(word)?.it;
  }

  /** Tutte le correzioni delle traduzioni (parola → italiano). */
  translations(): Map<string, string> {
    return new Map([...this.state.translations].map(([w, t]) => [w, t.it]));
  }

  editTranslation(word: string, it: string) {
    this.record({ type: "translation", word, it: it.trim() });
  }

  comment(word: string) {
    return this.state.comment(word);
  }

  /** Parole che hanno un commento. */
  commentedWords(): string[] {
    return this.state.commentedWords;
  }

  setComment(word: string, text: string, at?: number) {
    const t = text.trim().slice(0, MAX_COMMENT);
    if (t === this.comment(word)) return; // niente evento se non cambia nulla
    this.record({ type: "comment", word, text: t }, at);
  }

  async setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
    const before = this.state.retention;
    this.record({ type: "setting", key, value } as EventInput);
    // Con una ritenzione diversa cambiano tutte le scadenze: si ricalcola.
    if (this.state.settings.retention !== before) await this.replayAll();
  }

  /** Mazzi creati a mano. */
  customDecks(): CustomDeck[] {
    return this.state.customDecks;
  }

  /** Parole inserite a mano. */
  customWords(): CustomWord[] {
    return this.state.customWords;
  }

  /** Crea un mazzo (senza `id`) o ne cambia nome e parole (con `id`). Restituisce l'id. */
  saveDeck(deck: { id?: string; name: string; words: string[] }): string {
    const id = deck.id ?? CUSTOM_DECK_PREFIX + uuidv7();
    this.record({ type: "deck", deck: id, name: deck.name.trim(), words: [...new Set(deck.words)], deleted: false });
    return id;
  }

  /** Toglie un mazzo. Le parole e i progressi restano. */
  deleteDeck(id: string): void {
    const d = this.state.customDecks.find((x) => x.id === id);
    if (!d) return;
    this.record({ type: "deck", deck: id, name: d.name, words: d.words, deleted: true });
  }

  /** Crea una parola (senza `id`) o la modifica (con `id`). Restituisce l'id. */
  saveCustomWord(w: { id?: string; simp: string; pinyin: string; it: string; en: string }): string {
    const id = w.id ?? CUSTOM_WORD_PREFIX + uuidv7();
    this.record({
      type: "customWord",
      word: id,
      simp: w.simp.trim(),
      pinyin: w.pinyin.trim(),
      it: w.it.trim(),
      en: w.en.trim(),
      deleted: false,
    });
    return id;
  }

  /** Toglie una parola custom da tutti i mazzi. I progressi restano nell'archivio. */
  deleteCustomWord(id: string): void {
    const w = this.state.customWords.find((x) => x.id === id);
    if (!w) return;
    this.record({ type: "customWord", word: id, simp: w.simp, pinyin: w.pinyin, it: w.it, en: w.en, deleted: true });
  }

  eventCount() {
    return this.state.count;
  }

  /** Tutti gli eventi, in ordine (per statistiche e backup). */
  async events(): Promise<ProgressEvent[]> {
    await this.writing;
    return this.log.all();
  }

  async exportBackup(now = Date.now()) {
    await this.writing;
    return backupToText(makeBackup(await this.log.all(), this.device, now));
  }

  async importBackup(text: string): Promise<ImportResult> {
    const parsed = parseBackup(text); // lancia BackupError se il file non va
    await this.writing;
    const added = await this.log.merge(parsed.events);
    if (added.length > 0) await this.replayAll();
    return {
      added: added.length,
      duplicates: parsed.events.length - added.length,
      invalid: parsed.invalid.length,
    };
  }

  async flush() {
    await this.writing;
    await this.saveCache();
  }

  // ---------------------------------------------------------------------

  /** Crea l'evento, lo applica subito in memoria e lo scrive in coda. */
  private record(input: EventInput, at = Date.now()) {
    // L'orologio non torna mai indietro: un evento va sempre dopo l'ultimo,
    // così si applica senza ricalcolare tutto (conta per l'ordine, non per FSRS).
    const last = this.state.last;
    if (last && at <= last.at) at = last.at + 1;
    const e = { ...input, id: uuidv7(at), device: this.device, at } as ProgressEvent;
    this.state.apply(e);
    this.unwritten.set(e.id, e);
    this.enqueue(async () => {
      await this.log.add(e);
      this.unwritten.delete(e.id);
    });
    if (++this.sinceCache >= CACHE_EVERY) this.enqueue(() => this.saveCache());
  }

  private enqueue(job: () => Promise<void>) {
    this.writing = this.writing.then(job).catch((err) => {
      this.lastError = err;
      console.error("Hanzi: non riesco a salvare i progressi", err);
    });
  }

  /**
   * Ricalcola tutto dagli eventi dell'archivio. Passa dalla coda di
   * scrittura, così vede tutti gli eventi precedenti; quelli registrati nel
   * frattempo (ancora da scrivere) si aggiungono a mano.
   */
  private replayAll(): Promise<void> {
    const job = this.writing.then(async () => {
      const events = await this.log.all();
      this.state = ProgressState.replay([...events, ...this.unwritten.values()]);
      await this.saveCache();
    });
    this.writing = job.catch((err) => {
      this.lastError = err;
    });
    return job;
  }

  private async saveCache() {
    this.sinceCache = 0;
    await this.log.saveCache(this.state.snapshot());
  }
}

/** "1 min", "6 min", "3 giorni"… per i pulsanti del voto. */
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
export function formatInterval(ms: number): string {
  if (ms < 60 * MIN) return `${Math.max(1, Math.round(ms / MIN))} min`;
  if (ms < DAY) return `${Math.round(ms / (60 * MIN))} h`;
  const days = Math.round(ms / DAY);
  if (days < 30) return days === 1 ? "1 giorno" : `${days} giorni`;
  if (days < 365) {
    const months = Math.round(days / 30);
    return months === 1 ? "1 mese" : `${months} mesi`;
  }
  const years = Math.round(days / 365);
  return years === 1 ? "1 anno" : `${years} anni`;
}
