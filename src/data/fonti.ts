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
    name: "Trascrizione fonetica IPA",
    license: "regole scritte da noi (nessun dato copiato)",
    url: "https://en.wikipedia.org/wiki/Standard_Chinese_phonology",
    note:
      "L'IPA non viene da un dizionario: è calcolata dal pinyin con le regole di Wikipedia (Pinyin; Standard Chinese phonology), " +
      "la stessa convenzione di Wiktionary. Mostra la sillaba letta da sola, con le lettere di tono di Chao (˥ ˧˥ ˨˩˦ ˥˩); " +
      "il tono neutro non ha lettere. Non applica i cambi di tono del parlato (per esempio 3+3 → 2+3). Il codice è in pipeline/ipa.py.",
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
