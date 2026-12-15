/**
 * Griglia 米字格: un quadrato con le due mediane e le due diagonali tratteggiate,
 * molto chiare, e il carattere centrato. Ogni carattere ha il suo quadrato.
 */
import type { ComponentChildren } from "preact";

interface MizigeProps {
  /** Lato del quadrato in px. */
  size?: number;
  /** Contenuto centrato: di solito un carattere, oppure il quiz di Hanzi Writer. */
  children?: ComponentChildren;
  /** Bordo del quadrato: normale, attivo (inchiostro) o completato (verde chiaro). */
  state?: "normal" | "active" | "done";
}

export function Mizige({ size = 160, children, state = "normal" }: MizigeProps) {
  return (
    <div class={`mizige mizige--${state}`} style={{ width: size, height: size }}>
      <svg class="mizige__grid" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <g stroke="var(--griglia)" stroke-width="0.6" stroke-dasharray="2 2" vector-effect="non-scaling-stroke">
          <line x1="50" y1="0" x2="50" y2="100" vector-effect="non-scaling-stroke" />
          <line x1="0" y1="50" x2="100" y2="50" vector-effect="non-scaling-stroke" />
          <line x1="0" y1="0" x2="100" y2="100" vector-effect="non-scaling-stroke" />
          <line x1="100" y1="0" x2="0" y2="100" vector-effect="non-scaling-stroke" />
        </g>
      </svg>
      <div class="mizige__content hanzi" style={{ fontSize: size * 0.78 }}>
        {children}
      </div>
    </div>
  );
}

/** Una parola: un quadrato per carattere, attaccati come nelle bozze. */
export function MizigeWord({ word, size = 160 }: { word: string; size?: number }) {
  return (
    <div class="mizige-word" lang="zh-CN">
      {[...word].map((c, i) => (
        <Mizige key={i} size={size}>
          {c}
        </Mizige>
      ))}
    </div>
  );
}
