/**
 * Dove si conservano gli eventi dei progressi: interfaccia comune
 * più una versione in memoria (per i test e come ripiego).
 *
 * Sul Mac (e nel browser durante lo sviluppo) l'implementazione vera è
 * `DexieEventLog` (IndexedDB). Su Android si potrà usare la stessa, perché
 * anche lì l'interfaccia gira in una webview con IndexedDB.
 */
import { compareEvents, sortKey, uuidv7, type ProgressEvent } from "../store/events";
import type { Snapshot } from "../store/scheduler";

export interface EventLog {
  /** Id di questo dispositivo, creato al primo avvio e poi sempre uguale. */
  deviceId(): Promise<string>;
  /** Aggiunge un evento nuovo. */
  add(e: ProgressEvent): Promise<void>;
  /** Aggiunge gli eventi con id che ancora non c'è; restituisce quelli aggiunti davvero. */
  merge(events: readonly ProgressEvent[]): Promise<ProgressEvent[]>;
  /** Tutti gli eventi, in ordine. */
  all(): Promise<ProgressEvent[]>;
  /** Gli eventi dopo la chiave `upto` (vedi `sortKey`), in ordine. */
  after(upto: string): Promise<ProgressEvent[]>;
  count(): Promise<number>;
  /** Cache dello stato calcolato (null se non c'è). */
  loadCache(): Promise<Snapshot | null>;
  saveCache(s: Snapshot): Promise<void>;
  /** Cancella tutto (solo per i test e per "Azzera i progressi"). */
  clear(): Promise<void>;
}

export class MemoryEventLog implements EventLog {
  private events = new Map<string, ProgressEvent>();
  private cache: Snapshot | null = null;
  private device = uuidv7();

  async deviceId() {
    return this.device;
  }
  async add(e: ProgressEvent) {
    if (this.events.has(e.id)) throw new Error(`Evento già presente: ${e.id}`);
    this.events.set(e.id, structuredClone(e));
  }
  async merge(events: readonly ProgressEvent[]) {
    const added: ProgressEvent[] = [];
    for (const e of events) {
      if (this.events.has(e.id)) continue;
      this.events.set(e.id, structuredClone(e));
      added.push(e);
    }
    return added;
  }
  async all() {
    return [...this.events.values()].sort(compareEvents).map((e) => structuredClone(e));
  }
  async after(upto: string) {
    return (await this.all()).filter((e) => sortKey(e) > upto);
  }
  async count() {
    return this.events.size;
  }
  async loadCache() {
    return this.cache ? structuredClone(this.cache) : null;
  }
  async saveCache(s: Snapshot) {
    this.cache = structuredClone(s);
  }
  async clear() {
    this.events.clear();
    this.cache = null;
  }
}
