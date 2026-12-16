/** Carica i JSON generati dalla pipeline (public/data), una volta sola. */
import type { Dataset, Deck, Sentence, Word } from "./types";

async function getJson<T>(name: string): Promise<T> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${name}`);
  if (!res.ok) throw new Error(`Non riesco a leggere ${name} (${res.status})`);
  return (await res.json()) as T;
}

let cache: Promise<Dataset> | null = null;

export function loadDataset(): Promise<Dataset> {
  cache ??= (async () => {
    const [w, s, d] = await Promise.all([
      getJson<{ words: Word[] }>("words.json"),
      getJson<{ sentences: Sentence[] }>("sentences.json"),
      getJson<{ decks: Deck[] }>("decks.json"),
    ]);
    return {
      words: new Map(w.words.map((x) => [x.id, x])),
      sentences: new Map(s.sentences.map((x) => [x.id, x])),
      decks: d.decks,
    };
  })();
  return cache;
}

let similarCache: Promise<Record<string, string[]>> | null = null;

/** Caratteri simili per forma o componenti (pipeline/simili.py), per "Scegli tra simili". */
export function loadSimilar(): Promise<Record<string, string[]>> {
  similarCache ??= getJson<Record<string, string[]>>("simili.json").catch(() => ({}));
  return similarCache;
}

export interface SourceInfo {
  name: string;
  license: string;
  url: string;
  version?: string;
  /** Autori da citare (per Tatoeba). */
  authors?: string[];
}

let sourcesCache: Promise<SourceInfo[]> | null = null;

/** Fonti dei dati e licenze (pipeline → public/data/sources.json), per la pagina "Fonti e licenze". */
export function loadSources(): Promise<SourceInfo[]> {
  sourcesCache ??= getJson<{ sources: SourceInfo[] }>("sources.json").then((d) => d.sources);
  return sourcesCache;
}
