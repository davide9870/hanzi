/**
 * Archivio dei progressi in IndexedDB, con Dexie.
 *
 * IndexedDB è il database integrato nel motore web: c'è nel browser, nella
 * finestra di Tauri sul Mac (WebKit) e nelle webview di Android. Sul Mac i
 * dati stanno nella cartella dell'app dentro ~/Library, legata
 * all'identificatore io.github.davide9870.hanzi: sostituire Hanzi.app con
 * una versione nuova non li tocca.
 *
 * Tabelle:
 * - events: gli eventi, uno per riga, con la chiave d'ordine `k`;
 * - meta:   id del dispositivo e cache dello stato calcolato.
 */
import Dexie, { type Table } from "dexie";
import { sortKey, uuidv7, type ProgressEvent } from "../store/events";
import type { Snapshot } from "../store/scheduler";
import type { EventLog } from "./eventlog";

type StoredEvent = ProgressEvent & { k: string };
interface Meta {
  key: string;
  value: unknown;
}

class HanziDb extends Dexie {
  events!: Table<StoredEvent, string>;
  meta!: Table<Meta, string>;
  constructor(name: string) {
    super(name);
    // Versione 1 dello schema. Se un giorno cambia, si aggiunge version(2)
    // con la migrazione: i dati esistenti restano.
    this.version(1).stores({
      events: "id, k, at, type",
      meta: "key",
    });
  }
}

function strip(e: StoredEvent): ProgressEvent {
  const { k: _k, ...rest } = e;
  return rest as ProgressEvent;
}

export class DexieEventLog implements EventLog {
  private db: HanziDb;

  constructor(name = "hanzi-progressi") {
    this.db = new HanziDb(name);
  }

  async deviceId() {
    return this.db.transaction("rw", this.db.meta, async () => {
      const found = await this.db.meta.get("deviceId");
      if (found) return found.value as string;
      const id = uuidv7();
      await this.db.meta.put({ key: "deviceId", value: id });
      return id;
    });
  }

  async add(e: ProgressEvent) {
    await this.db.events.add({ ...e, k: sortKey(e) });
  }

  async merge(events: readonly ProgressEvent[]) {
    return this.db.transaction("rw", this.db.events, async () => {
      const existing = await this.db.events.bulkGet(events.map((e) => e.id));
      const seen = new Set<string>();
      const fresh = events.filter((e, i) => {
        if (existing[i] || seen.has(e.id)) return false;
        seen.add(e.id);
        return true;
      });
      await this.db.events.bulkAdd(fresh.map((e) => ({ ...e, k: sortKey(e) })));
      return fresh;
    });
  }

  async all() {
    return (await this.db.events.orderBy("k").toArray()).map(strip);
  }

  async after(upto: string) {
    return (await this.db.events.where("k").above(upto).toArray()).map(strip);
  }

  async count() {
    return this.db.events.count();
  }

  async loadCache() {
    return ((await this.db.meta.get("cache"))?.value as Snapshot | undefined) ?? null;
  }

  async saveCache(s: Snapshot) {
    await this.db.meta.put({ key: "cache", value: s });
  }

  async clear() {
    await this.db.transaction("rw", this.db.events, this.db.meta, async () => {
      await this.db.events.clear();
      await this.db.meta.delete("cache");
    });
  }

  close() {
    this.db.close();
  }
}

/**
 * Apre l'archivio e chiede al sistema di non cancellarlo quando lo spazio
 * scarseggia (nel browser, senza questa richiesta, IndexedDB può essere
 * svuotato; dentro l'app Tauri è comunque persistente).
 */
export async function openDexieLog(): Promise<DexieEventLog> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Non tutte le piattaforme lo supportano: non è un problema.
  }
  return new DexieEventLog();
}
