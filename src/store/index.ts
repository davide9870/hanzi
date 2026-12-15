import { MemoryStore, type ProgressStore } from "./progress";

/** Archivio in uso. Provvisorio: in memoria, si perde chiudendo l'app. */
export const store: ProgressStore = new MemoryStore();
