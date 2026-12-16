/**
 * Attribuzioni che non vengono dalla pipeline: programmi, font e dati dei
 * tratti che sono dentro l'app. (Le fonti delle parole e delle frasi stanno
 * in public/data/sources.json e le scrive la pipeline.)
 */
export interface Attribution {
  name: string;
  license: string;
  url: string;
  note?: string;
  /** File della licenza completa, dentro l'app (public/licenses). */
  licenseFile?: string;
}

export const EXTRA_SOURCES: Attribution[] = [
  {
    name: "Make Me a Hanzi (dati dei tratti e scomposizione dei caratteri)",
    license: "Arphic Public License, per i dati dei tratti; LGPL per il resto",
    url: "https://github.com/skishore/makemeahanzi",
    note: "Usato per l'ordine dei tratti (tramite hanzi-writer-data) e per i caratteri simili.",
  },
  {
    name: "Trascrizione fonetica IPA: Wiktionary (tramite kaikki.org)",
    license: "CC BY-SA 4.0",
    url: "https://kaikki.org/dictionary/Chinese/",
    note:
      "L'IPA delle parole viene dalle voci di Wiktionary (mandarino standard), nel formato del dump di kaikki.org, " +
      "con le cifre di tono di Chao (per esempio ⁵¹) e i cambi di tono che Wiktionary indica. Per le parole senza una voce adatta " +
      "l'IPA è calcolata dal pinyin con regole nostre (Wikipedia: Pinyin; Standard Chinese phonology) e sulla carta è in rosso, " +
      "con la scritta \"calcolata con regole\"; ha le lettere di tono (˥ ˧˥ ˨˩˦ ˥˩), niente per il tono neutro, e non applica i cambi di tono del parlato. " +
      "Anche l'IPA delle frasi d'esempio è calcolata con regole. Codice: pipeline/wiktionary.py e pipeline/ipa.py.",
  },
  {
    name: "Hanzi Writer",
    license: "MIT",
    url: "https://hanziwriter.org",
    note: "Animazione dell'ordine dei tratti e disegno a mano.",
  },
];

export const FONTS: Attribution[] = [
  {
    name: "Source Sans 3 (interfaccia)",
    license: "SIL Open Font License 1.1",
    url: "https://github.com/adobe-fonts/source-sans",
    licenseFile: "licenses/OFL-source-sans-3.txt",
  },
  {
    name: "Source Serif 4 (pinyin)",
    license: "SIL Open Font License 1.1",
    url: "https://github.com/adobe-fonts/source-serif",
    licenseFile: "licenses/OFL-source-serif-4.txt",
  },
  {
    name: "Noto Serif SC (caratteri cinesi)",
    license: "SIL Open Font License 1.1",
    url: "https://github.com/notofonts/noto-cjk",
    licenseFile: "licenses/OFL-noto-serif-sc.txt",
  },
];

export const SOFTWARE: Attribution[] = [
  { name: "Tauri", license: "MIT o Apache 2.0", url: "https://tauri.app" },
  { name: "Preact", license: "MIT", url: "https://preactjs.com" },
  { name: "Dexie", license: "Apache 2.0", url: "https://dexie.org" },
  { name: "ts-fsrs (ripetizione dilazionata FSRS)", license: "MIT", url: "https://github.com/open-spaced-repetition/ts-fsrs" },
  { name: "pypinyin e jieba (solo nella pipeline dei dati)", license: "MIT", url: "https://github.com/mozillazg/python-pinyin" },
];
