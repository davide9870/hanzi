/**
 * Ricalcolo dello stato dai soli eventi (funzione pura, nessun archivio).
 *
 * Si applicano gli eventi in ordine (`compareEvents`) e si ottiene:
 * - lo stato FSRS di ogni carta (ts-fsrs);
 * - l'ultima correzione della traduzione di ogni parola;
 * - le impostazioni (ultimo valore per chiave);
 * - per le statistiche: l'ultimo errore di tono di ogni parola.
 *
 * Lo stesso elenco di eventi dà sempre lo stesso risultato, su qualsiasi
 * dispositivo: è quello che rende possibile unire backup e sincronizzare.
 * Lo stato si può salvare (`snapshot`) e riprendere: è la cache.
 */
import { createEmptyCard, fsrs, type Card, type FSRS, type Grade as FsrsGrade } from "ts-fsrs";
import type { Grade } from "../lib/pinyin";
import {
  compareEvents,
  DEFAULT_SETTINGS,
  type CardKind,
  type CommentEvent,
  type CustomWordEvent,
  type DeckEvent,
  type ProgressEvent,
  type Settings,
  type SettingEvent,
  sortKey,
} from "./events";

export type CardPhase = "new" | "learning" | "review" | "relearning";
const PHASES: CardPhase[] = ["new", "learning", "review", "relearning"];

/** Stato di una carta. Solo numeri e testo: si salva così com'è in IndexedDB e nei backup. */
export interface CardState {
  word: string;
  card: CardKind;
  phase: CardPhase;
  /** Quando va ripassata (ms dal 1970). */
  due: number;
  stability: number;
  /** Difficoltà FSRS, da 1 (facile) a 10 (difficile). */
  difficulty: number;
  reps: number;
  lapses: number;
  /** Primo e ultimo ripasso (ms); null per una carta scrittura appena sbloccata. */
  firstReview: number | null;
  lastReview: number | null;
  // Campi interni di ts-fsrs, conservati per riprendere il calcolo esattamente.
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
}

export interface Translation {
  it: string;
  at: number;
  id: string;
}

/** Mazzo creato a mano, come risulta dall'ultimo evento (non cancellato). */
export interface CustomDeck {
  id: string;
  name: string;
  words: string[];
}

/** Parola inserita a mano, come risulta dall'ultimo evento (non cancellata). */
export interface CustomWord {
  id: string;
  simp: string;
  /** Pinyin numerico ("ni3 hao3"). */
  pinyin: string;
  it: string;
  en: string;
}

/** Lo stato completo, ricavato dagli eventi. */
export interface Snapshot {
  /** Versione del formato della cache: se cambia, si ricalcola tutto. */
  v: number;
  /** Ritenzione usata per calcolare le carte. */
  retention: number;
  /** Chiave (`sortKey`) dell'ultimo evento applicato, "" se nessuno. */
  upto: string;
  /** Ultimo evento applicato (per sapere se uno nuovo va in coda o richiede il ricalcolo). */
  last: { at: number; id: string } | null;
  count: number;
  cards: CardState[];
  translations: [string, Translation][];
  settings: { [K in keyof Settings]?: { value: Settings[K]; at: number; id: string } };
  /** Parola → ora dell'ultimo errore di tono. */
  toneErrors: [string, number][];
  /** Ultimo evento di ogni mazzo e di ogni parola custom (anche cancellati: servono a ordinare gli eventi). */
  decks: [string, DeckEvent][];
  customWords: [string, CustomWordEvent][];
  /** Ultimo evento commento di ogni parola (anche vuoto: serve a ordinare). */
  comments: [string, CommentEvent][];
}
export const SNAPSHOT_VERSION = 3;

/** Ora in cui comincia la giornata di studio: chi studia a mezzanotte e mezza è ancora in "ieri". */
export const DAY_START_HOUR = 4;

/** Inizio (ms) della giornata di studio che contiene `t`, nel fuso orario locale. */
export function dayStart(t: number): number {
  const d = new Date(t - DAY_START_HOUR * 3_600_000);
  d.setHours(0, 0, 0, 0);
  return d.getTime() + DAY_START_HOUR * 3_600_000;
}

/** Inizio della giornata di studio successiva. */
export function nextDayStart(t: number): number {
  const d = new Date(dayStart(t));
  d.setDate(d.getDate() + 1);
  return d.getTime();
}

export function cardKey(word: string, card: CardKind): string {
  return `${word}|${card}`;
}

function toFsrs(c: CardState): Card {
  return {
    due: new Date(c.due),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsedDays,
    scheduled_days: c.scheduledDays,
    learning_steps: c.learningSteps,
    reps: c.reps,
    lapses: c.lapses,
    state: PHASES.indexOf(c.phase),
    last_review: c.lastReview === null ? undefined : new Date(c.lastReview),
  } as Card;
}

function fromFsrs(word: string, card: CardKind, f: Card, firstReview: number | null): CardState {
  return {
    word,
    card,
    phase: PHASES[f.state as number],
    due: f.due.getTime(),
    stability: f.stability,
    difficulty: f.difficulty,
    reps: f.reps,
    lapses: f.lapses,
    firstReview,
    lastReview: f.last_review ? f.last_review.getTime() : null,
    elapsedDays: f.elapsed_days,
    scheduledDays: f.scheduled_days,
    learningSteps: f.learning_steps,
  };
}

function newCard(word: string, card: CardKind, due: number): CardState {
  return fromFsrs(word, card, createEmptyCard(new Date(due)), null);
}

export function makeFsrs(retention: number): FSRS {
  // Fuzz: piccola variazione casuale degli intervalli lunghi, così le parole
  // studiate insieme non tornano tutte lo stesso giorno. In ts-fsrs il "caso"
  // dipende dalla data e dalla carta, quindi il ricalcolo resta identico.
  return fsrs({ request_retention: retention, enable_fuzz: true });
}

/** Un ripasso "riuscito" (sblocca la carta scrittura): qualsiasi voto tranne Di nuovo. */
export function isSuccess(g: Grade): boolean {
  return g >= 2;
}

export class ProgressState {
  readonly cards = new Map<string, CardState>();
  readonly translations = new Map<string, Translation>();
  readonly toneErrors = new Map<string, number>();
  private readonly deckLog = new Map<string, DeckEvent>();
  private readonly customWordLog = new Map<string, CustomWordEvent>();
  private readonly commentLog = new Map<string, CommentEvent>();
  settingsLog: Snapshot["settings"] = {};
  last: { at: number; id: string } | null = null;
  upto = "";
  count = 0;
  private f: FSRS;

  constructor(readonly retention: number) {
    this.f = makeFsrs(retention);
  }

  /** Stato ricavato da tutti gli eventi (in qualsiasi ordine), con la ritenzione dalle impostazioni. */
  static replay(events: readonly ProgressEvent[]): ProgressState {
    const sorted = [...events].sort(compareEvents);
    const retention = settingsFrom(sorted).retention;
    const s = new ProgressState(retention);
    for (const e of sorted) s.apply(e);
    return s;
  }

  static fromSnapshot(snap: Snapshot): ProgressState {
    const s = new ProgressState(snap.retention);
    for (const c of snap.cards) s.cards.set(cardKey(c.word, c.card), c);
    for (const [w, t] of snap.translations) s.translations.set(w, t);
    for (const [w, t] of snap.toneErrors) s.toneErrors.set(w, t);
    for (const [k, e] of snap.decks) s.deckLog.set(k, e);
    for (const [k, e] of snap.customWords) s.customWordLog.set(k, e);
    for (const [k, e] of snap.comments ?? []) s.commentLog.set(k, e);
    s.settingsLog = { ...snap.settings };
    s.last = snap.last;
    s.upto = snap.upto;
    s.count = snap.count;
    return s;
  }

  snapshot(): Snapshot {
    return {
      v: SNAPSHOT_VERSION,
      retention: this.retention,
      upto: this.upto,
      last: this.last,
      count: this.count,
      cards: [...this.cards.values()],
      translations: [...this.translations],
      settings: { ...this.settingsLog },
      toneErrors: [...this.toneErrors],
      decks: [...this.deckLog],
      customWords: [...this.customWordLog],
      comments: [...this.commentLog],
    };
  }

  /** Mazzi creati a mano, nell'ordine di creazione (l'id contiene l'ora). */
  get customDecks(): CustomDeck[] {
    return [...this.deckLog.values()]
      .filter((e) => !e.deleted)
      .map((e) => ({ id: e.deck, name: e.name, words: e.words }))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  /** Commento personale di una parola ("" se non c'è). */
  comment(word: string): string {
    return this.commentLog.get(word)?.text ?? "";
  }

  /** Parole che hanno un commento. */
  get commentedWords(): string[] {
    return [...this.commentLog].filter(([, e]) => e.text !== "").map(([w]) => w);
  }

  /** Parole inserite a mano (non cancellate). */
  get customWords(): CustomWord[] {
    return [...this.customWordLog.values()]
      .filter((e) => !e.deleted)
      .map((e) => ({ id: e.word, simp: e.simp, pinyin: e.pinyin, it: e.it, en: e.en }))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  get settings(): Settings {
    const out = { ...DEFAULT_SETTINGS };
    for (const k of Object.keys(this.settingsLog) as (keyof Settings)[]) {
      (out as Record<string, unknown>)[k] = this.settingsLog[k]!.value;
    }
    return out;
  }

  /** Vero se l'evento va dopo tutti quelli già applicati (si può applicare senza ricalcolare). */
  canAppend(e: Pick<ProgressEvent, "at" | "id">): boolean {
    return this.last === null || compareEvents(this.last, e) < 0;
  }

  /** Applica un evento. Va chiamato in ordine (`compareEvents`). */
  apply(e: ProgressEvent): void {
    this.last = { at: e.at, id: e.id };
    this.upto = sortKey(e);
    this.count++;
    switch (e.type) {
      case "review":
        this.applyReview(e.word, e.card, e.grade, e.at);
        if (e.pinyin === "tone") this.toneErrors.set(e.word, e.at);
        return;
      case "translation":
        this.translations.set(e.word, { it: e.it, at: e.at, id: e.id });
        return;
      case "comment":
        this.commentLog.set(e.word, e);
        return;
      case "deck":
        this.deckLog.set(e.deck, e);
        return;
      case "customWord":
        this.customWordLog.set(e.word, e);
        return;
      case "setting":
        (this.settingsLog as Record<string, unknown>)[e.key] = { value: e.value, at: e.at, id: e.id };
        return;
    }
  }

  private applyReview(word: string, card: CardKind, grade: Grade, at: number) {
    const key = cardKey(word, card);
    const prev = this.cards.get(key) ?? newCard(word, card, at);
    const next = this.f.next(toFsrs(prev), new Date(at), grade as FsrsGrade).card;
    this.cards.set(key, fromFsrs(word, card, next, prev.firstReview ?? at));

    // La carta scrittura si sblocca dopo il primo ripasso riuscito del
    // riconoscimento. Entra dalla giornata successiva, per non vedere la
    // stessa parola due volte di fila.
    if (card === "recognize" && isSuccess(grade)) {
      const wkey = cardKey(word, "write");
      if (!this.cards.has(wkey)) this.cards.set(wkey, newCard(word, "write", nextDayStart(at)));
    }
  }

  /** Fra quanto (ms) tornerebbe la carta con ciascun voto, se rispondessi adesso. */
  preview(word: string, card: CardKind, now: number): Record<Grade, number> {
    const c = this.cards.get(cardKey(word, card)) ?? newCard(word, card, now);
    const p = this.f.repeat(toFsrs(c), new Date(now));
    const out = {} as Record<Grade, number>;
    for (const g of [1, 2, 3, 4] as Grade[]) out[g] = p[g as FsrsGrade].card.due.getTime() - now;
    return out;
  }
}

/** Impostazioni risultanti da un elenco di eventi (ultimo valore per chiave). */
export function settingsFrom(events: readonly ProgressEvent[]): Settings {
  const out = { ...DEFAULT_SETTINGS };
  const when: Partial<Record<keyof Settings, ProgressEvent>> = {};
  for (const e of events) {
    if (e.type !== "setting") continue;
    const prev = when[e.key];
    if (!prev || compareEvents(prev, e) < 0) {
      when[e.key] = e;
      (out as Record<string, unknown>)[e.key] = (e as SettingEvent).value;
    }
  }
  return out;
}
