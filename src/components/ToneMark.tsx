/**
 * Segno del tono nella notazione di Chao a cinque livelli: un mini pentagramma
 * con la linea di riferimento a destra e la curva del tono.
 * Livello 5 in alto, 1 in basso. viewBox 16×22, si ridimensiona con `size`.
 */
import type { Tone } from "../lib/pinyin";

/** Percorsi di riferimento (viewBox 0 0 16 22). */
export const TONE_PATHS: Record<Tone, string> = {
  1: "M2 2.5 L12 2.5", // 55
  2: "M2 11 L12 2.5", // 35
  3: "M2 15 L6.5 19.5 L12 7", // 214
  4: "M2 2.5 L12 19.5", // 51
  5: "M6 15 L7.6 15", // neutro: un punto breve
};

export const TONE_COLORS: Record<Tone, string> = {
  1: "var(--tono-1)",
  2: "var(--tono-2)",
  3: "var(--tono-3)",
  4: "var(--tono-4)",
  5: "var(--tono-5)",
};

const STROKE = 1.8;
const NEUTRAL_STROKE = 3.2;

function Curve({ tone, color, dashed }: { tone: Tone; color: string; dashed?: boolean }) {
  return (
    <path
      d={TONE_PATHS[tone]}
      fill="none"
      stroke={color}
      stroke-width={tone === 5 ? NEUTRAL_STROKE : STROKE}
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-dasharray={dashed && tone !== 5 ? "2 2" : undefined}
    />
  );
}

interface ToneMarkProps {
  /** Tono scritto o pronunciato (pieno, nel colore del tono). */
  tone?: Tone;
  /** Tono atteso, sovrapposto tratteggiato in inchiostro (per i feedback). */
  expected?: Tone;
  /** Altezza in px; la larghezza segue la proporzione 16:22. */
  size?: number;
  /** Testo per i lettori di schermo; di base "1° tono" ecc. */
  title?: string;
}

export function ToneMark({ tone, expected, size = 22, title }: ToneMarkProps) {
  const label =
    title ??
    [expected && `atteso ${toneLabel(expected)}`, tone && (expected ? `scritto ${toneLabel(tone)}` : toneLabel(tone))]
      .filter(Boolean)
      .join(", ");
  return (
    <svg
      class="tone-mark"
      viewBox="0 0 16 22"
      width={(size * 16) / 22}
      height={size}
      role="img"
      aria-label={label}
    >
      <line x1="14.5" y1="1" x2="14.5" y2="21" stroke="var(--bordo)" stroke-width="1" />
      {expected && <Curve tone={expected} color="var(--inchiostro)" dashed />}
      {tone && <Curve tone={tone} color={TONE_COLORS[tone]} />}
    </svg>
  );
}

function toneLabel(t: Tone) {
  return t === 5 ? "tono neutro" : `${t}° tono`;
}
