/** Forma dei JSON in public/data (vedi pipeline/componi.py). */
export interface CharInfo {
  c: string;
  pinyin: string;
  tone: 1 | 2 | 3 | 4 | 5;
  strokes?: number;
  it?: string;
}

export interface Word {
  id: string;
  simp: string;
  trad?: string;
  pinyin: string;
  pinyin_num: string;
  tones: number[];
  /** Tutte le letture valide; la prima è quella mostrata. */
  readings_ok: string[];
  chars: CharInfo[];
  en: string[];
  it: string | null;
  it_status: "machine" | "edited" | null;
  hsk: number | null;
  freq: number | null;
  pos: string[] | null;
  /** IPA della forma di citazione, sillabe separate da spazio. Assente nelle parole inserite a mano. */
  ipa?: string;
  /** "wiktionary" = trascrizione di Wiktionary; "rules" = calcolata dal pinyin con le regole
   *  della pipeline (pipeline/ipa.py), quando la parola non ha una voce adatta su Wiktionary. */
  ipa_status?: "wiktionary" | "rules";
  sentences: string[];
  /** Parola inserita a mano (non viene dai dati della pipeline). */
  custom?: boolean;
  /** Mancano i dati dei tratti di qualche carattere: niente esercizio "Scrivi". */
  noStrokes?: boolean;
}

export interface Sentence {
  id: string;
  zh: string;
  pinyin: string;
  /** IPA derivata dal pinyin; null se la frase contiene simboli non leggibili. */
  ipa?: string | null;
  it: string | null;
  it_status: string | null;
  en: string | null;
}

export interface Deck {
  id: string;
  kind: "hsk" | "freq" | "custom";
  name: string;
  note?: string;
  words: string[];
}

export interface Dataset {
  words: Map<string, Word>;
  sentences: Map<string, Sentence>;
  decks: Deck[];
}
