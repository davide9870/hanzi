import { MemoryEventLog } from "../src/platform/eventlog";
import { EventStore } from "../src/store/progress";

/** 15 dicembre 2026, ore 10 (ora locale). */
export const NOW = new Date(2026, 11, 15, 10).getTime();
export const MIN = 60_000;
export const DAY = 86_400_000;

export async function memStore(log = new MemoryEventLog()) {
  return { log, store: await EventStore.open(log) };
}
