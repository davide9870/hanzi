/**
 * Formato a eventi dei progressi.
 *
 * Ogni azione che cambia i progressi (una risposta, una correzione della
 * traduzione, un'impostazione) è un EVENTO IMMUTABILE: si aggiunge e non si
 * modifica mai. Lo stato (FSRS, statistiche) si ricalcola dagli eventi.
 *
 * Perché così: due dispositivi (Mac e, più avanti, Android) possono
 * scambiarsi gli eventi e unirli per id senza conflitti. Lo stesso vale per
 * l'importazione di un backup: si aggiungono gli eventi che mancano.
 */
import type { Grade, Outcome } from "../lib/pinyin";

/** Le due carte di ogni parola. */
export type CardKind = "recognize" | "write";
export const CARD_KINDS: readonly CardKind[] = ["recognize", "write"];

/** Esito dell'esercizio "Scrivi il carattere" (fase 3). */
export type WriteOutcome = "clean" | "helped" | "failed";

/** Esito della pronuncia (fase 4). Per ora solo la forma, la riempirà la fase 4. */
export interface PronunciationResult {
  /** Il riconoscimento vocale ha capito la parola (null = controllo non fatto). */
  understood: boolean | null;
  /** Esito del tono per sillaba. */
  tones: ("ok" | "doubt" | "wrong")[];
}

interface Base {
  /** Id univoco (UUID v7: contiene l'ora, quindi si ordina da solo). */
  id: string;
  /** Id del dispositivo che ha creato l'evento. */
  device: string;
  /** Data e ora, in ms dal 1970 (UTC). */
  at: number;
}

/** Una risposta a una carta. */
export interface ReviewEvent extends Base {
  type: "review";
  word: string;
  card: CardKind;
  grade: Grade;
  /** Esito della correzione del pinyin ("unknown" = "Non lo so"). Solo per la carta riconoscimento. */
  pinyin: Outcome | "unknown" | null;
  /** Esito dell'esercizio di scrittura. Solo per la carta scrittura. */
  write: WriteOutcome | null;
  pronunciation: PronunciationResult | null;
  /** Tempo di risposta in ms (dalla comparsa della carta alla verifica). */
  ms: number | null;
  /**
   * Toni per sillaba con la sillaba giusta: coppie [atteso, scritto] (1–5).
   * Serve alla matrice dei toni confusi. Manca negli eventi più vecchi.
   */
  tones?: [number, number][] | null;
}

/** Correzione della traduzione italiana di una parola. Vale l'ultima. */
export interface TranslationEvent extends Base {
  type: "translation";
  word: string;
  it: string;
}

/** Impostazioni che viaggiano con i progressi. Vale l'ultimo valore. */
export interface Settings {
  /** Ritenzione obiettivo di FSRS (0,7–0,99). */
  retention: number;
  /** Parole nuove al giorno. */
  newPerDay: number;
  /** Mazzi attivi (id); null = predefiniti (tutti i mazzi HSK). */
  activeDecks: string[] | null;
}
export const DEFAULT_SETTINGS: Settings = { retention: 0.9, newPerDay: 20, activeDecks: null };

export interface SettingEvent<K extends keyof Settings = keyof Settings> extends Base {
  type: "setting";
  key: K;
  value: Settings[K];
}

/** Prefissi degli id dei mazzi e delle parole creati a mano (non si scontrano con gli id dei dati). */
export const CUSTOM_DECK_PREFIX = "custom-deck-";
export const CUSTOM_WORD_PREFIX = "custom-w-";

/**
 * Un mazzo creato a mano. L'evento porta lo stato intero del mazzo (nome ed
 * elenco ordinato delle parole): per ogni mazzo vale l'ultimo evento.
 * `deleted` toglie il mazzo (le parole e i progressi restano).
 */
export interface DeckEvent extends Base {
  type: "deck";
  /** Id del mazzo (custom-deck-…). */
  deck: string;
  name: string;
  /** Id delle parole: dei dati (es. "白天") o custom (custom-w-…). */
  words: string[];
  deleted: boolean;
}

/**
 * Una parola inserita a mano. Per ogni parola vale l'ultimo evento.
 * Il pinyin è in forma numerica ("ni3 hao3"). Il progresso appartiene alla
 * parola (id), quindi è lo stesso in tutti i mazzi che la contengono.
 */
export interface CustomWordEvent extends Base {
  type: "customWord";
  /** Id della parola (custom-w-…). */
  word: string;
  simp: string;
  pinyin: string;
  it: string;
  en: string;
  deleted: boolean;
}

/**
 * Commento personale su una parola. Legato alla parola (non al mazzo), quindi
 * visibile in tutti i mazzi. Per ogni parola vale l'ultimo evento; un testo
 * vuoto cancella il commento.
 */
export interface CommentEvent extends Base {
  type: "comment";
  word: string;
  text: string;
}

/** Lunghezza massima di un commento (caratteri). */
export const MAX_COMMENT = 2000;

export type ProgressEvent = ReviewEvent | TranslationEvent | SettingEvent | DeckEvent | CustomWordEvent | CommentEvent;

/** Distribuzione: tutto quello che serve a un evento tranne id, dispositivo e ora. */
export type EventInput =
  | Omit<ReviewEvent, keyof Base>
  | Omit<TranslationEvent, keyof Base>
  | Omit<SettingEvent, keyof Base>
  | Omit<DeckEvent, keyof Base>
  | Omit<CustomWordEvent, keyof Base>
  | Omit<CommentEvent, keyof Base>;

/** Ordine canonico degli eventi: per ora, poi per id (così l'ordine è lo stesso su ogni dispositivo). */
export function compareEvents(a: Pick<Base, "at" | "id">, b: Pick<Base, "at" | "id">): number {
  return a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Chiave testuale che si ordina come `compareEvents` (serve all'indice di IndexedDB). */
export function sortKey(e: Pick<Base, "at" | "id">): string {
  return `${String(Math.max(0, Math.floor(e.at))).padStart(15, "0")}|${e.id}`;
}

function randomBytes(n: number): Uint8Array {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}

/** UUID versione 7 (RFC 9562): 48 bit di tempo in ms + 74 bit casuali. */
export function uuidv7(now = Date.now()): string {
  const b = randomBytes(16);
  let t = now;
  for (let i = 5; i >= 0; i--) {
    b[i] = t % 256;
    t = Math.floor(t / 256);
  }
  b[6] = (b[6] & 0x0f) | 0x70; // versione 7
  b[8] = (b[8] & 0x3f) | 0x80; // variante RFC
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const OUTCOMES = new Set(["correct", "tone", "wrong", "unknown"]);
const WRITE = new Set(["clean", "helped", "failed"]);

/**
 * Controlla che un oggetto (letto da un backup o, più avanti, dalla
 * sincronizzazione) sia un evento valido. Restituisce il motivo se non lo è.
 */
export function invalidReason(x: unknown): string | null {
  if (!x || typeof x !== "object") return "non è un oggetto";
  const e = x as Record<string, unknown>;
  if (typeof e.id !== "string" || !UUID.test(e.id)) return "id non valido";
  if (typeof e.device !== "string" || !e.device) return "dispositivo mancante";
  if (typeof e.at !== "number" || !Number.isFinite(e.at) || e.at < 0) return "data non valida";
  switch (e.type) {
    case "review":
      if (typeof e.word !== "string" || !e.word) return "parola mancante";
      if (e.card !== "recognize" && e.card !== "write") return "carta non valida";
      if (![1, 2, 3, 4].includes(e.grade as number)) return "voto non valido";
      if (e.pinyin !== null && !OUTCOMES.has(e.pinyin as string)) return "esito del pinyin non valido";
      if (e.write !== null && !WRITE.has(e.write as string)) return "esito della scrittura non valido";
      if (e.ms !== null && typeof e.ms !== "number") return "tempo non valido";
      if (e.tones != null) {
        const ok =
          Array.isArray(e.tones) &&
          e.tones.every((p) => Array.isArray(p) && p.length === 2 && p.every((t) => Number.isInteger(t) && t >= 1 && t <= 5));
        if (!ok) return "toni non validi";
      }
      return null;
    case "translation":
      if (typeof e.word !== "string" || !e.word) return "parola mancante";
      if (typeof e.it !== "string") return "traduzione non valida";
      return null;
    case "comment":
      if (typeof e.word !== "string" || !e.word) return "parola mancante";
      if (typeof e.text !== "string" || e.text.length > MAX_COMMENT) return "commento non valido";
      return null;
    case "deck":
      if (typeof e.deck !== "string" || !e.deck.startsWith(CUSTOM_DECK_PREFIX)) return "id del mazzo non valido";
      if (typeof e.name !== "string") return "nome del mazzo non valido";
      if (!Array.isArray(e.words) || !e.words.every((w) => typeof w === "string" && w)) return "parole del mazzo non valide";
      if (typeof e.deleted !== "boolean") return "stato del mazzo non valido";
      return null;
    case "customWord":
      if (typeof e.word !== "string" || !e.word.startsWith(CUSTOM_WORD_PREFIX)) return "id della parola non valido";
      if (typeof e.simp !== "string" || typeof e.pinyin !== "string") return "parola non valida";
      if (typeof e.it !== "string" || typeof e.en !== "string") return "significato non valido";
      if (typeof e.deleted !== "boolean") return "stato della parola non valido";
      return null;
    case "setting":
      if (e.key === "retention") {
        return typeof e.value === "number" && e.value >= 0.7 && e.value <= 0.99 ? null : "ritenzione non valida";
      }
      if (e.key === "newPerDay") {
        return Number.isInteger(e.value) && (e.value as number) >= 0 && (e.value as number) <= 500
          ? null
          : "parole nuove al giorno non valide";
      }
      if (e.key === "activeDecks") {
        return e.value === null || (Array.isArray(e.value) && e.value.every((v) => typeof v === "string"))
          ? null
          : "mazzi attivi non validi";
      }
      return "impostazione sconosciuta";
    default:
      return "tipo di evento sconosciuto";
  }
}
