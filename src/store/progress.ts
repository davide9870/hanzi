/**
 * Archivio dei progressi: INTERFACCIA + versione provvisoria in memoria.
 *
 * Quando Davide sceglie tra IndexedDB (Dexie) e SQLite, si scrive un'altra
 * implementazione di `ProgressStore` (a eventi, con ts-fsrs) e si cambia solo
 * la riga in `store/index.ts`. L'interfaccia è volutamente piccola.
 *
 * La pianificazione qui è FINTA: intervalli fissi per ogni voto. Serve solo
 * a far funzionare l'interfaccia; il vero FSRS arriva con l'archivio.
 */
import type { Grade, Outcome } from "../lib/pinyin";

export interface CardState {
  id: string;
  /** Quando va ripassata (ms dal 1970). */
  due: number;
  reps: number;
  lapses: number;
  toneErrors: number;
}

export interface ProgressStore {
  get(id: string): CardState | undefined;
  all(): CardState[];
  /** Registra un ripasso e restituisce lo stato aggiornato. */
  review(id: string, grade: Grade, outcome: Outcome | "unknown", now: number): CardState;
  /** Quante parole nuove sono state iniziate in questo giorno (data locale "AAAA-MM-GG"). */
  newIntroducedOn(day: string): number;
  /** In quanto tempo tornerebbe la carta con ciascun voto (per le etichette dei pulsanti). */
  previewIntervals(id: string): Record<Grade, number>;
}

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
/** Intervalli finti, in millisecondi. */
const FAKE: Record<Grade, number> = { 1: MIN, 2: 6 * MIN, 3: 3 * DAY, 4: 8 * DAY };

export function dayKey(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "1 min", "6 min", "3 giorni"… per i pulsanti del voto. */
export function formatInterval(ms: number): string {
  if (ms < 60 * MIN) return `${Math.max(1, Math.round(ms / MIN))} min`;
  if (ms < DAY) return `${Math.round(ms / (60 * MIN))} h`;
  const days = Math.round(ms / DAY);
  if (days < 30) return days === 1 ? "1 giorno" : `${days} giorni`;
  const months = Math.round(days / 30);
  return months === 1 ? "1 mese" : `${months} mesi`;
}

export class MemoryStore implements ProgressStore {
  private cards = new Map<string, CardState>();
  private introduced = new Map<string, number>();

  get(id: string) {
    return this.cards.get(id);
  }
  all() {
    return [...this.cards.values()];
  }
  review(id: string, grade: Grade, outcome: Outcome | "unknown", now: number) {
    const prev = this.cards.get(id);
    if (!prev) {
      const k = dayKey(now);
      this.introduced.set(k, (this.introduced.get(k) ?? 0) + 1);
    }
    const next: CardState = {
      id,
      due: now + FAKE[grade],
      reps: (prev?.reps ?? 0) + 1,
      lapses: (prev?.lapses ?? 0) + (grade === 1 ? 1 : 0),
      toneErrors: (prev?.toneErrors ?? 0) + (outcome === "tone" ? 1 : 0),
    };
    this.cards.set(id, next);
    return next;
  }
  newIntroducedOn(day: string) {
    return this.introduced.get(day) ?? 0;
  }
  previewIntervals() {
    return { ...FAKE };
  }
}
