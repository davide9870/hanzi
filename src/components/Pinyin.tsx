/** Pinyin colorato per tono, con il segno del tono accanto a ogni sillaba. */
import { accentedSyllables, parsePinyin } from "../lib/pinyin";
import { ToneMark } from "./ToneMark";

interface PinyinProps {
  /** Lettura con i numeri, come nei dati: "dong1 xi5". */
  reading: string;
  /** Dimensione del testo in px. */
  size?: number;
  /** Mostra i segni del tono (di base sì). */
  marks?: boolean;
}

export function Pinyin({ reading, size = 34, marks = true }: PinyinProps) {
  const syllables = parsePinyin(reading);
  const texts = accentedSyllables(reading);
  return (
    <span class="pinyin pinyin-word" style={{ fontSize: size }} lang="zh-Latn-pinyin">
      {syllables.map((s, i) => (
        <span key={i} class={`pinyin-syllable tono-${s.tone}`}>
          {texts[i]}
          {marks && <ToneMark tone={s.tone} size={Math.round(size * 0.7)} />}
        </span>
      ))}
    </span>
  );
}
