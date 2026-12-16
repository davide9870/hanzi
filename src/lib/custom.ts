/**
 * Mazzi e parole creati a mano: controllo di quello che scrive l'utente,
 * costruzione della parola nella stessa forma dei dati della pipeline,
 * ricerca tra le parole già presenti e unione con il dataset.
 */
import type { CharInfo, Dataset, Deck, Word } from "../data/types";
import type { CustomWord } from "../store/progress";
import { accentSyllable, parsePinyinDetailed, toAccented, type Syllable } from "./pinyin";
import { SYLLABLES } from "./syllables";

/** Quanti caratteri al massimo ha una parola custom (c'è anche spazio per le espressioni). */
export const MAX_CUSTOM_CHARS = 8;

export interface CustomWordInput {
  simp: string;
  /** Pinyin scritto come vuole l'utente: numeri o accenti, con o senza spazi. */
  pinyin: string;
  it: string;
  en: string;
}

/** Una sillaba del pinyin scritto, per l'anteprima "una sillaba, un tono". */
export interface CheckedSyllable {
  syllable: Syllable;
  /** Sillaba con l'accento di tono ("dōng"). */
  text: string;
  /** Il tono è stato scritto (numero o accento); altrimenti è assunto neutro. */
  explicit: boolean;
  /** La sillaba esiste nel mandarino standard. */
  valid: boolean;
}

export interface CustomCheck {
  /** Se ci sono errori la parola non si può salvare. */
  errors: string[];
  /** Avvisi: si può salvare, ma meglio controllare. */
  warnings: string[];
  chars: string[];
  syllables: CheckedSyllable[];
  ok: boolean;
}

const HAN = /^\p{Script=Han}$/u;

export function checkCustomWord(input: CustomWordInput): CustomCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const simp = input.simp.trim();
  const chars = [...simp];

  if (!simp) errors.push("Scrivi il carattere o i caratteri.");
  else if (!chars.every((c) => HAN.test(c))) errors.push("Nel campo dei caratteri vanno solo caratteri cinesi (niente spazi, lettere o numeri).");
  else if (chars.length > MAX_CUSTOM_CHARS) errors.push(`Al massimo ${MAX_CUSTOM_CHARS} caratteri.`);

  const pinyin = input.pinyin.trim();
  const syllables: CheckedSyllable[] = pinyin
    ? parsePinyinDetailed(pinyin).map(({ syllable, explicit }) => ({
        syllable,
        text: accentSyllable(syllable),
        explicit,
        valid: SYLLABLES.has(syllable.syl),
      }))
    : [];
  if (!pinyin) errors.push("Scrivi il pinyin.");
  else {
    const bad = syllables.filter((s) => !s.valid).map((s) => s.syllable.syl);
    if (bad.length) errors.push(`«${bad.join("», «")}» non ${bad.length === 1 ? "è una sillaba" : "sono sillabe"} del mandarino. Controlla l'ortografia.`);
    else if (chars.length && chars.every((c) => HAN.test(c)) && syllables.length !== chars.length) {
      errors.push(
        `Hai ${chars.length} ${chars.length === 1 ? "carattere" : "caratteri"} ma ${syllables.length} ${syllables.length === 1 ? "sillaba" : "sillabe"}: serve una sillaba per carattere. Per separare due sillabe attaccate usa lo spazio o l'apostrofo (xi'an).`,
      );
    }
    const noTone = syllables.filter((s) => !s.explicit).map((s) => s.syllable.syl);
    if (!errors.length && noTone.length) {
      warnings.push(`Senza tono scritto per ${noTone.map((s) => `«${s}»`).join(", ")}: lo leggo come tono neutro. Se non è giusto, aggiungi il numero (ma1, ma2, ma3, ma4).`);
    }
  }

  if (!input.it.trim() && !input.en.trim()) errors.push("Scrivi il significato (in italiano, o almeno in inglese).");
  return { errors, warnings, chars, syllables, ok: errors.length === 0 };
}

/** Costruisce la parola nella forma dei dati della pipeline. Restituisce null se i dati non sono validi. */
export function buildCustomWord(cw: CustomWord): Word | null {
  const check = checkCustomWord(cw);
  if (!check.ok) return null;
  const syls = check.syllables.map((s) => s.syllable);
  const chars: CharInfo[] = check.chars.map((c, i) => ({ c, pinyin: accentSyllable(syls[i]), tone: syls[i].tone }));
  const numbered = syls.map((s) => s.syl.replace("ü", "u:") + s.tone).join(" ");
  return {
    id: cw.id,
    simp: cw.simp.trim(),
    trad: cw.simp.trim(),
    pinyin: toAccented(numbered),
    pinyin_num: numbered,
    tones: syls.map((s) => s.tone),
    readings_ok: [numbered],
    chars,
    en: cw.en
      .split(/[;；]/)
      .map((x) => x.trim())
      .filter(Boolean),
    it: cw.it.trim() || null,
    it_status: cw.it.trim() ? "edited" : null,
    hsk: null,
    freq: null,
    pos: null,
    sentences: [],
    custom: true,
  };
}

/**
 * Unisce i mazzi e le parole creati a mano ai dati. Si può chiamare più volte
 * (dopo ogni modifica o importazione): toglie prima quelli messi la volta prima.
 */
export function applyCustom(
  data: Dataset,
  source: { customWords(): CustomWord[]; customDecks(): { id: string; name: string; words: string[] }[] },
): void {
  for (const [id, w] of data.words) if (w.custom) data.words.delete(id);
  for (const cw of source.customWords()) {
    const w = buildCustomWord(cw);
    if (w) data.words.set(w.id, w);
  }
  const custom: Deck[] = source.customDecks().map((d) => ({
    id: d.id,
    kind: "custom",
    name: d.name,
    words: d.words.filter((id) => data.words.has(id)),
  }));
  // I mazzi tuoi vengono prima: le loro parole nuove entrano in coda prima di quelle dei mazzi HSK.
  data.decks = [...custom, ...data.decks.filter((d) => d.kind !== "custom")];
}

/** Toglie gli accenti e le maiuscole, per cercare "ni hao" anche se la parola è "nǐ hǎo". */
function plain(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ü/g, "v")
    .toLowerCase();
}

/**
 * Cerca tra le parole già presenti: per carattere (anche una parte), per
 * pinyin (con o senza toni, con o senza spazi) o per significato.
 * Prima i risultati che iniziano con la ricerca, poi per livello HSK e frequenza.
 */
export function searchWords(words: Iterable<Word>, query: string, limit = 30): Word[] {
  const q = query.trim();
  if (!q) return [];
  const qp = plain(q).replace(/[\s']/g, "").replace(/[0-5]/g, "");
  const ql = q.toLowerCase();
  const scored: { w: Word; score: number }[] = [];
  for (const w of words) {
    let score = 0;
    if (w.simp === q || w.trad === q) score = 100;
    else if (w.simp.includes(q)) score = w.simp.startsWith(q) ? 80 : 60;
    else if (qp && /^[a-zv]+$/.test(qp)) {
      const py = plain(w.pinyin_num).replace(/[\s'0-5]/g, "");
      if (py === qp) score = 90;
      else if (py.startsWith(qp)) score = 70;
    }
    if (!score && ql.length >= 2) {
      const text = [w.it ?? "", ...w.en].join(" ; ").toLowerCase();
      if (text.includes(ql)) score = 30;
    }
    if (score) scored.push({ w, score });
  }
  const rank = (w: Word) => (w.custom ? -1 : (w.hsk ?? 99) * 100000 + (w.freq ?? 99999));
  scored.sort((a, b) => b.score - a.score || rank(a.w) - rank(b.w));
  return scored.slice(0, limit).map((s) => s.w);
}
