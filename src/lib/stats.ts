/**
 * Statistiche calcolate dagli eventi. Solo logica, nessuna interfaccia.
 *
 * Gli eventi sono la verità: ogni numero della pagina Statistiche si
 * ricava da qui, quindi si può rifare in qualsiasi momento (anche dopo
 * l'importazione di un backup).
 */
import { dayStart } from "../store/scheduler";
import type { ProgressEvent, ReviewEvent } from "../store/events";

const DAY = 86_400_000;

/** Chiave "2026-12-16" della giornata di studio (inizia alle 4:00) che contiene `t`. */
export function dayKey(t: number): string {
  const d = new Date(dayStart(t));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Numero progressivo del giorno (serve a vedere se due giorni sono consecutivi). */
function ordinal(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
}

function reviewsOf(events: readonly ProgressEvent[]): ReviewEvent[] {
  return events.filter((e): e is ReviewEvent => e.type === "review");
}

// ---------------------------------------------------------------------------
// Giorni di fila
// ---------------------------------------------------------------------------

export interface Streak {
  current: number;
  record: number;
}

/**
 * Giorni consecutivi con almeno un ripasso. La serie in corso non si
 * interrompe se oggi non hai ancora studiato: conta fino a ieri.
 */
export function streak(events: readonly ProgressEvent[], now: number): Streak {
  const days = [...new Set(reviewsOf(events).map((e) => ordinal(dayKey(e.at))))].sort((a, b) => a - b);
  let record = 0;
  let run = 0;
  let prev = -Infinity;
  const runEndingAt = new Map<number, number>();
  for (const d of days) {
    run = d === prev + 1 ? run + 1 : 1;
    runEndingAt.set(d, run);
    record = Math.max(record, run);
    prev = d;
  }
  const today = ordinal(dayKey(now));
  const current = runEndingAt.get(today) ?? runEndingAt.get(today - 1) ?? 0;
  return { current, record };
}

// ---------------------------------------------------------------------------
// Valori in alto
// ---------------------------------------------------------------------------

export interface Headline {
  /** Ripassi fatti nella giornata di studio di oggi. */
  reviewsToday: number;
  /** Minuti di oggi: somma dei tempi di risposta (20 s dove manca), almeno 1 se hai studiato. */
  minutesToday: number;
  /** Percentuale di toni giusti negli ultimi 30 giorni, o null se non ci sono risposte. */
  tonePct: number | null;
  /** Risposte su cui si basa `tonePct`. */
  toneSample: number;
}

export const TONE_WINDOW_DAYS = 30;

/**
 * "Toni giusti" = tra le risposte con la sillaba giusta (esito "giusto" o
 * "tono sbagliato"), quante hanno anche il tono giusto. Se la sillaba è
 * sbagliata il tono non si può giudicare, quindi quelle risposte non contano.
 */
export function headline(events: readonly ProgressEvent[], now: number): Headline {
  const key = dayKey(now);
  const today = reviewsOf(events).filter((e) => dayKey(e.at) === key);
  const ms = today.reduce((s, e) => s + (e.ms ?? 20_000), 0);
  const since = now - TONE_WINDOW_DAYS * DAY;
  let ok = 0;
  let tone = 0;
  for (const e of reviewsOf(events)) {
    if (e.at < since || e.at > now) continue;
    if (e.pinyin === "correct") ok++;
    else if (e.pinyin === "tone") tone++;
  }
  const n = ok + tone;
  return {
    reviewsToday: today.length,
    minutesToday: today.length === 0 ? 0 : Math.max(1, Math.round(ms / 60_000)),
    tonePct: n === 0 ? null : Math.round((ok / n) * 100),
    toneSample: n,
  };
}

// ---------------------------------------------------------------------------
// Toni confusi
// ---------------------------------------------------------------------------

export interface Confusion {
  /** counts[atteso − 1][scritto − 1]; la diagonale (tono giusto) resta a 0. */
  counts: number[][];
  /** Parole coinvolte in ogni errore, con la stessa forma di `counts`. */
  words: Set<string>[][];
  /** Errore più frequente, se ce n'è almeno uno. */
  top: { expected: number; written: number; count: number; words: string[] } | null;
}

export function toneConfusion(events: readonly ProgressEvent[]): Confusion {
  const counts = Array.from({ length: 5 }, () => Array<number>(5).fill(0));
  const words = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => new Set<string>()));
  for (const e of reviewsOf(events)) {
    for (const [exp, wr] of e.tones ?? []) {
      if (exp === wr) continue;
      counts[exp - 1][wr - 1]++;
      words[exp - 1][wr - 1].add(e.word);
    }
  }
  let top: Confusion["top"] = null;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (counts[r][c] > (top?.count ?? 0)) {
        top = { expected: r + 1, written: c + 1, count: counts[r][c], words: [...words[r][c]] };
      }
    }
  }
  return { counts, words, top };
}

/** Livello di colore 0–4 della cella della matrice (0 = nessun errore). */
export function level(count: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((count / max) * 4))) as 1 | 2 | 3 | 4;
}

// ---------------------------------------------------------------------------
// Calendario
// ---------------------------------------------------------------------------

export interface CalendarDay {
  key: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  /** Giorno nel futuro (cella vuota). */
  future: boolean;
}

/**
 * Ultime `weeks` settimane (da lunedì a domenica), la più vecchia per prima.
 * Ogni settimana ha 7 giorni; l'ultima finisce con la settimana di oggi.
 */
export function calendar(events: readonly ProgressEvent[], now: number, weeks = 12): CalendarDay[][] {
  const perDay = new Map<string, number>();
  for (const e of reviewsOf(events)) perDay.set(dayKey(e.at), (perDay.get(dayKey(e.at)) ?? 0) + 1);

  const today = new Date(dayStart(now));
  const weekday = (today.getDay() + 6) % 7; // lunedì = 0
  const first = new Date(today.getFullYear(), today.getMonth(), today.getDate() - weekday - 7 * (weeks - 1), 4);
  const todayKey = dayKey(now);

  const days: { key: string; count: number; future: boolean }[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i, 12);
    const p = (n: number) => String(n).padStart(2, "0");
    const key = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    days.push({ key, count: perDay.get(key) ?? 0, future: key > todayKey });
  }
  const max = Math.max(0, ...days.map((d) => d.count));
  const out: CalendarDay[][] = [];
  for (let w = 0; w < weeks; w++) {
    out.push(days.slice(w * 7, w * 7 + 7).map((d) => ({ ...d, level: level(d.count, max) })));
  }
  return out;
}

export interface MonthDay {
  key: string;
  /** Numero del giorno nel mese (1–31). */
  day: number;
  /** Il giorno appartiene al mese mostrato (gli altri sono i giorni di raccordo). */
  inMonth: boolean;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  today: boolean;
  future: boolean;
}

/**
 * Un mese di calendario a settimane da lunedì a domenica, con i giorni dei mesi
 * vicini a completare la prima e l'ultima riga. `month` va da 0 (gennaio) a 11.
 */
export function monthCalendar(events: readonly ProgressEvent[], now: number, year: number, month: number): MonthDay[][] {
  const perDay = new Map<string, number>();
  for (const e of reviewsOf(events)) perDay.set(dayKey(e.at), (perDay.get(dayKey(e.at)) ?? 0) + 1);
  const todayKey = dayKey(now);
  const p = (n: number) => String(n).padStart(2, "0");

  const firstOfMonth = new Date(year, month, 1, 12);
  const lead = (firstOfMonth.getDay() + 6) % 7; // lunedì = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rows = Math.ceil((lead + daysInMonth) / 7);

  const days: Omit<MonthDay, "level">[] = [];
  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(year, month, 1 - lead + i, 12);
    const key = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    days.push({
      key,
      day: d.getDate(),
      inMonth: d.getMonth() === month && d.getFullYear() === year,
      count: perDay.get(key) ?? 0,
      today: key === todayKey,
      future: key > todayKey,
    });
  }
  const max = Math.max(0, ...days.filter((d) => d.inMonth).map((d) => d.count));
  const out: MonthDay[][] = [];
  for (let w = 0; w < rows; w++) out.push(days.slice(w * 7, w * 7 + 7).map((d) => ({ ...d, level: level(d.count, max) })));
  return out;
}

// ---------------------------------------------------------------------------
// Risposte giuste per esercizio
// ---------------------------------------------------------------------------

export interface Accuracy {
  correct: number;
  total: number;
  /** Percentuale 0–100, o null se non ci sono risposte. */
  pct: number | null;
}

export interface ExerciseAccuracy {
  recognize: Accuracy;
  write: Accuracy;
  pronunciation: Accuracy;
}

function acc(correct: number, total: number): Accuracy {
  return { correct, total, pct: total === 0 ? null : Math.round((correct / total) * 100) };
}

/**
 * Riconosci il pinyin: esito "giusto". Scrivi il carattere: scritto senza
 * aiuti. Toni pronunciati: tutte le sillabe giuste (la fase 4 non c'è ancora,
 * quindi per ora è vuoto).
 */
export function exerciseAccuracy(events: readonly ProgressEvent[]): ExerciseAccuracy {
  let rc = 0, rt = 0, wc = 0, wt = 0, pc = 0, pt = 0;
  for (const e of reviewsOf(events)) {
    if (e.card === "recognize") {
      rt++;
      if (e.pinyin === "correct") rc++;
    } else {
      wt++;
      if (e.write === "clean") wc++;
    }
    if (e.pronunciation && e.pronunciation.tones.length > 0) {
      pt++;
      if (e.pronunciation.tones.every((t) => t === "ok")) pc++;
    }
  }
  return { recognize: acc(rc, rt), write: acc(wc, wt), pronunciation: acc(pc, pt) };
}

/** Parole di cui hai almeno una risposta (per "Parole imparate" servono anche i mazzi: vedi la pagina). */
export function wordsSeen(events: readonly ProgressEvent[]): Set<string> {
  return new Set(reviewsOf(events).map((e) => e.word));
}
