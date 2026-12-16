/**
 * Correzione del pinyin.
 *
 * Accetta la risposta scritta in molti modi:
 *   - con i numeri:   "dong1 xi5", "dong1xi5", "dong1 xi" (senza numero = tono neutro)
 *   - con gli accenti: "dōngxi", "Dōng xī"
 *   - con o senza spazi, apostrofi, maiuscole
 *   - la ü come "ü", "v" o "u:" (nü3 = nv3 = nu:3)
 *
 * Poi confronta sillaba per sillaba con le letture del dizionario e distingue:
 *   giusto · tono sbagliato · sillaba sbagliata.
 *
 * Il confronto usa il pinyin del dizionario, senza i cambi di tono del parlato:
 * per 你好 la risposta giusta è ni3 hao3, non ni2 hao3.
 */
import { MAX_SYLLABLE_LENGTH, SYLLABLES } from "./syllables";

/** 1–4 sono i quattro toni, 5 è il tono neutro. */
export type Tone = 1 | 2 | 3 | 4 | 5;

export interface Syllable {
  /** Sillaba senza tono, minuscola, con "ü" dove serve (lü, nüe). */
  syl: string;
  tone: Tone;
}

/** Esito di una sillaba. */
export type SyllableStatus = "ok" | "tone" | "syllable" | "missing" | "extra";

export interface SyllableResult {
  /** Sillaba attesa (null se l'utente ha scritto una sillaba in più). */
  expected: Syllable | null;
  /** Sillaba scritta (null se manca). */
  written: Syllable | null;
  status: SyllableStatus;
}

/** Esito complessivo della risposta. */
export type Outcome = "correct" | "tone" | "wrong";

export interface CheckResult {
  outcome: Outcome;
  /** Lettura con cui è stata confrontata la risposta (la più vicina tra quelle valide). */
  reading: string;
  syllables: SyllableResult[];
}

// ---------------------------------------------------------------------------
// Lettura del testo scritto
// ---------------------------------------------------------------------------

/** Segni diacritici dei toni, nella forma "staccata" di Unicode (NFD). */
const TONE_MARKS: Record<string, Tone> = {
  "\u0304": 1, // macron      ā
  "\u0301": 2, // acuto       á
  "\u030c": 3, // caron       ǎ
  "\u0300": 4, // grave       à
};

interface Letter {
  ch: string;
  tone: Tone | null;
}

interface Chunk {
  letters: Letter[];
  /** Tono scritto con un numero subito dopo il pezzo (vale per l'ultima sillaba). */
  digitTone: Tone | null;
}

function digitToTone(d: string): Tone {
  const n = Number(d);
  return (n >= 1 && n <= 4 ? n : 5) as Tone; // 0 e 5 = neutro
}

/**
 * Divide il testo in pezzi separati da spazi, apostrofi, trattini o numeri.
 * Ogni lettera ricorda l'eventuale accento di tono che porta.
 */
function toChunks(input: string): Chunk[] {
  const text = input.normalize("NFD").toLowerCase().replace(/u:/g, "ü").replace(/v/g, "ü");
  const chunks: Chunk[] = [];
  let current: Letter[] = [];

  const close = (digitTone: Tone | null) => {
    if (current.length > 0) chunks.push({ letters: current, digitTone });
    else if (digitTone !== null && chunks.length > 0 && chunks[chunks.length - 1].digitTone === null) {
      // "dong 1": il numero staccato vale per il pezzo precedente.
      chunks[chunks.length - 1].digitTone = digitTone;
    }
    current = [];
  };

  for (const ch of text) {
    const last = current[current.length - 1];
    if (ch in TONE_MARKS) {
      if (last && last.tone === null) last.tone = TONE_MARKS[ch];
    } else if (ch === "\u0308") {
      if (last && last.ch === "u") last.ch = "ü"; // u + dieresi = ü
    } else if (ch === "\u0302") {
      if (last && last.ch === "e") last.ch = "ê";
    } else if (/[a-zü]/.test(ch)) {
      current.push({ ch, tone: null });
    } else if (/[0-5]/.test(ch)) {
      close(digitToTone(ch));
    } else {
      close(null); // spazi, apostrofi, trattini, punteggiatura
    }
  }
  close(null);
  return chunks;
}

/** Ortografia canonica di una sillaba, o null se non esiste. */
function canonical(s: string): string | null {
  // Dopo j, q, x, y la ü si scrive u.
  const t = s.replace(/^([jqxy])ü/, "$1u");
  if (SYLLABLES.has(t)) return t;
  // "lue" e "nue" non esistono con la u semplice: sono lüe e nüe.
  if (t === "lue" || t === "nue") return t[0] + "üe";
  return null;
}

/**
 * Tutti i modi di dividere un pezzo in sillabe valide, dal preferito al meno probabile.
 * Si provano prima le sillabe più lunghe: "xian" diventa una sillaba sola,
 * come vuole l'ortografia del pinyin (le due sillabe si scrivono xi'an).
 */
function segmentations(s: string, limit = 64): string[][] {
  const out: string[][] = [];
  const walk = (start: number, acc: string[]) => {
    if (out.length >= limit) return;
    if (start === s.length) {
      out.push([...acc]);
      return;
    }
    const maxLen = Math.min(MAX_SYLLABLE_LENGTH, s.length - start);
    for (let len = maxLen; len >= 1; len--) {
      if (canonical(s.slice(start, start + len)) !== null) {
        acc.push(s.slice(start, start + len));
        walk(start + len, acc);
        acc.pop();
      }
    }
  };
  walk(0, []);
  // L'ortografia mette un apostrofo davanti alle sillabe che iniziano con a, o, e:
  // senza apostrofo è più probabile che non ci sia un confine lì
  // ("keneng" è ke+neng, non ken+eng). L'ordinamento è stabile.
  const vowelStarts = (parts: string[]) => parts.slice(1).filter((p) => /^[aoeê]/.test(p)).length;
  return out.sort((a, b) => vowelStarts(a) - vowelStarts(b));
}

/** Sillaba con l'indicazione se il tono è stato scritto (accento o numero) o assunto neutro. */
interface Detailed {
  syllable: Syllable;
  explicit: boolean;
}

/** Applica una divisione in sillabe a un pezzo, recuperando i toni. */
function toSyllables(chunk: Chunk, parts: string[]): Detailed[] {
  const result: Detailed[] = [];
  let pos = 0;
  parts.forEach((part, i) => {
    const letters = chunk.letters.slice(pos, pos + part.length);
    pos += part.length;
    let tone: Tone = letters.find((l) => l.tone !== null)?.tone ?? 5;
    let explicit = letters.some((l) => l.tone !== null);
    if (i === parts.length - 1 && chunk.digitTone !== null) {
      tone = chunk.digitTone;
      explicit = true;
    }
    result.push({ syllable: { syl: canonical(part) ?? part, tone }, explicit });
  });
  return result;
}

/** Possibili divisioni di ogni pezzo; un pezzo non divisibile resta una "sillaba" non valida. */
function chunkOptions(chunk: Chunk): Detailed[][] {
  const s = chunk.letters.map((l) => l.ch).join("");
  const segs = segmentations(s);
  if (segs.length === 0) return [toSyllables(chunk, [s])];
  return segs.map((parts) => toSyllables(chunk, parts));
}

/** Legge un testo in pinyin e lo divide in sillabe con tono, nel modo più probabile. */
export function parsePinyin(input: string): Syllable[] {
  return toChunks(input).flatMap((c) => chunkOptions(c)[0].map((d) => d.syllable));
}

/** Come `parsePinyin`, ma dice per ogni sillaba se il tono era scritto oppure assunto neutro. */
export function parsePinyinDetailed(input: string): { syllable: Syllable; explicit: boolean }[] {
  return toChunks(input).flatMap((c) => chunkOptions(c)[0]);
}

/**
 * Tutte le letture possibili di un testo scritto attaccato (al massimo `limit`),
 * dalla più probabile. Servono per il confronto: "xian" per 西安 (scritto senza
 * apostrofo) può essere letto anche xi+an.
 */
function parseAlternatives(input: string, limit = 256): Syllable[][] {
  const options = toChunks(input).map(chunkOptions);
  let combos: Syllable[][] = [[]];
  for (const opts of options) {
    const next: Syllable[][] = [];
    for (const combo of combos) {
      for (const opt of opts) {
        if (next.length >= limit) break;
        next.push([...combo, ...opt.map((d) => d.syllable)]);
      }
    }
    combos = next;
  }
  return combos;
}

// ---------------------------------------------------------------------------
// Confronto
// ---------------------------------------------------------------------------

function compareSyllables(written: Syllable[], expected: Syllable[]): SyllableResult[] {
  const n = Math.max(written.length, expected.length);
  const out: SyllableResult[] = [];
  for (let i = 0; i < n; i++) {
    const w = written[i] ?? null;
    const e = expected[i] ?? null;
    let status: SyllableStatus;
    if (!w) status = "missing";
    else if (!e) status = "extra";
    else if (w.syl !== e.syl) status = "syllable";
    else if (w.tone !== e.tone) status = "tone";
    else status = "ok";
    out.push({ expected: e, written: w, status });
  }
  return out;
}

function outcomeOf(results: SyllableResult[]): Outcome {
  if (results.every((r) => r.status === "ok")) return "correct";
  if (results.every((r) => r.status === "ok" || r.status === "tone")) return "tone";
  return "wrong";
}

const OUTCOME_RANK: Record<Outcome, number> = { correct: 0, tone: 1, wrong: 2 };

/**
 * Corregge una risposta rispetto a tutte le letture valide della parola
 * (per esempio ["dong1 xi5"], oppure ["hang2", "xing2"] per 行)
 * e restituisce il confronto con la lettura più vicina.
 */
export function checkPinyin(input: string, readings: readonly string[]): CheckResult {
  if (readings.length === 0) throw new Error("checkPinyin: nessuna lettura valida");
  let best: CheckResult | null = null;
  let bestErrors = Infinity;
  for (const reading of readings) {
    const expected = parsePinyin(reading);
    const candidates = input.trim() === "" ? [[]] : parseAlternatives(input);
    for (const written of candidates) {
      const syllables = compareSyllables(written, expected);
      const outcome = outcomeOf(syllables);
      const errors = syllables.filter((r) => r.status !== "ok").length;
      if (
        !best ||
        OUTCOME_RANK[outcome] < OUTCOME_RANK[best.outcome] ||
        (outcome === best.outcome && errors < bestErrors)
      ) {
        best = { outcome, reading, syllables };
        bestErrors = errors;
      }
    }
  }
  return best!;
}

// ---------------------------------------------------------------------------
// Voto proposto
// ---------------------------------------------------------------------------

/** I quattro voti, con i numeri dei tasti (1–4) e di ts-fsrs. */
export type Grade = 1 | 2 | 3 | 4;
export const GRADE_NAMES: Record<Grade, string> = {
  1: "Di nuovo",
  2: "Difficile",
  3: "Bene",
  4: "Facile",
};

/**
 * Tutto giusto → Bene (Facile se in meno di 3 secondi).
 * Solo errori di tono → Difficile. Sillaba sbagliata o "Non lo so" → Di nuovo.
 */
export function suggestGrade(outcome: Outcome | "unknown", answerMs: number): Grade {
  if (outcome === "correct") return answerMs < 3000 ? 4 : 3;
  if (outcome === "tone") return 2;
  return 1;
}

// ---------------------------------------------------------------------------
// Scrittura con gli accenti
// ---------------------------------------------------------------------------

const COMBINING: Record<Tone, string> = { 1: "\u0304", 2: "\u0301", 3: "\u030c", 4: "\u0300", 5: "" };

/** Mette l'accento di tono sulla vocale giusta: a/e, poi la o di "ou", altrimenti l'ultima vocale. */
export function accentSyllable({ syl, tone }: Syllable): string {
  const mark = COMBINING[tone];
  if (!mark) return syl;
  let idx = syl.search(/[ae]/);
  if (idx < 0) idx = syl.indexOf("ou");
  if (idx < 0) {
    const vowels = [...syl].map((c, i) => (/[iouüê]/.test(c) ? i : -1)).filter((i) => i >= 0);
    idx = vowels.length ? vowels[vowels.length - 1] : 0; // m, n, ng: sulla prima lettera
  }
  return (syl.slice(0, idx + 1) + mark + syl.slice(idx + 1)).normalize("NFC");
}

/** "dong1 xi5" → ["dōng", "xi"]: una stringa per sillaba, per colorarle una per una. */
export function accentedSyllables(reading: string): string[] {
  return parsePinyin(reading).map(accentSyllable);
}

/** "dong1 xi5" → "dōngxi"; "Xi1 an1" → "xī'ān" (apostrofo davanti a a, o, e). */
export function toAccented(reading: string): string {
  return accentedSyllables(reading)
    .map((s, i) => (i > 0 && /^[aoeāáǎàōóǒòēéěè]/.test(s) ? "'" + s : s))
    .join("");
}

/** "dōngxi" → "dong1 xi5". */
export function toNumbered(input: string): string {
  return parsePinyin(input)
    .map((s) => s.syl.replace("ü", "u:") + s.tone)
    .join(" ");
}

// ---------------------------------------------------------------------------
// Testi per l'interfaccia
// ---------------------------------------------------------------------------

export function toneName(tone: Tone): string {
  return tone === 5 ? "tono neutro" : `${tone}° tono`;
}

/** Breve spiegazione dell'esito di una sillaba, come nel riquadro dopo la verifica. */
export function describeSyllable(r: SyllableResult): string {
  switch (r.status) {
    case "ok":
      return "giusto";
    case "tone":
      return `hai scritto ${toneName(r.written!.tone)}`;
    case "syllable":
      return "sillaba diversa";
    case "missing":
      return "manca questa sillaba";
    case "extra":
      return "sillaba in più";
  }
}
