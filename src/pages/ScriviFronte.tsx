/** Fronte dell'esercizio "Scrivi il carattere": pinyin + italiano → carattere. */
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Pinyin } from "../components/Pinyin";
import { DrawBoard } from "../components/Tratti";
import { loadSimilar } from "../data/load";
import type { Dataset, Word } from "../data/types";
import { meaning } from "../lib/queue";
import { loadWriteMode, saveWriteMode } from "../lib/prefs";
import {
  buildChoices,
  checkTyped,
  chooseOutcome,
  drawOutcome,
  WRITE_MODE_LABELS,
  WRITE_MODES,
  type StrokeStats,
  type WriteMode,
} from "../lib/scrivi";
import type { WriteOutcome } from "../store/events";
import { platform } from "../platform";

/** Quello che l'esercizio comunica alla sessione quando si gira la carta. */
export interface WriteAnswer {
  outcome: WriteOutcome;
  /** Frase per il riquadro dell'esito sul retro. */
  detail: string;
}

interface Props {
  word: Word;
  data: Dataset;
  onAnswer: (a: WriteAnswer) => void;
}

export function ScriviFronte({ word, data, onAnswer }: Props) {
  const [mode, setMode] = useState<WriteMode>(loadWriteMode);
  const m = meaning(word);
  const n = [...word.simp].length;

  function pick(next: WriteMode) {
    setMode(next);
    saveWriteMode(next);
  }

  return (
    <main class="sessione__centro scrivi">
      <header class="scrivi__intesta">
        <div class="scrivi__pinyin">
          <Pinyin reading={word.readings_ok[0]} size={44} />
          <button type="button" class="tondo" aria-label="Ascolta" onClick={() => void platform.speak(word.simp)}>
            ▶
          </button>
        </div>
        <div class="scrivi__it">{m.text}</div>
        <div class="nota piccola">
          {[m.lang === "it" ? word.en.slice(0, 2).join("; ") : "", `${n} ${n === 1 ? "carattere" : "caratteri"}`]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </header>

      <div class="selettore" role="radiogroup" aria-label="Come rispondere">
        {WRITE_MODES.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={k === mode}
            class={k === mode ? "selettore__attivo" : ""}
            onClick={() => pick(k)}
          >
            {WRITE_MODE_LABELS[k]}
          </button>
        ))}
      </div>

      {mode === "disegna" && <Disegna key={word.id} word={word} onAnswer={onAnswer} />}
      {mode === "scegli" && <Scegli key={word.id} word={word} data={data} onAnswer={onAnswer} />}
      {mode === "tastiera" && <Tastiera key={word.id} word={word} onAnswer={onAnswer} />}
    </main>
  );
}

// ---------------------------------------------------------------------------

function Disegna({ word, onAnswer }: { word: Word; onAnswer: (a: WriteAnswer) => void }) {
  const [stats, setStats] = useState<StrokeStats | null>(null);

  useEffect(() => {
    if (!stats) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        flip();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  function flip() {
    if (!stats) return;
    onAnswer({ outcome: drawOutcome(stats), detail: describeDraw(stats) });
  }

  return (
    <>
      <DrawBoard word={word.simp} onFinish={setStats} />
      {stats && (
        <div class="azioni">
          <button type="button" class="primario" onClick={flip} autoFocus>
            Gira la carta
          </button>
        </div>
      )}
    </>
  );
}

function describeDraw(s: StrokeStats): string {
  if (s.solutionShown) return "Hai guardato la soluzione.";
  const bits: string[] = [];
  if (s.hints) bits.push(`${s.hints} ${s.hints === 1 ? "suggerimento" : "suggerimenti"}`);
  if (s.mistakes) bits.push(`${s.mistakes} ${s.mistakes === 1 ? "tratto sbagliato" : "tratti sbagliati"}`);
  return bits.length ? `Hai usato ${bits.join(" e ")}.` : "Tutti i tratti giusti, senza aiuti.";
}

// ---------------------------------------------------------------------------

function Scegli({ word, data, onAnswer }: { word: Word; data: Dataset; onAnswer: (a: WriteAnswer) => void }) {
  const [similar, setSimilar] = useState<Record<string, string[]> | null>(null);
  useEffect(() => {
    void loadSimilar().then(setSimilar);
  }, []);

  const choices = useMemo(
    () => (similar ? buildChoices(word.simp, [...data.words.values()].map((w) => w.simp), similar) : null),
    [similar, word.simp, data],
  );

  function choose(i: number) {
    if (!choices) return;
    const ok = i === choices.correct;
    onAnswer({
      outcome: chooseOutcome(ok),
      detail: ok ? "Hai scelto la parola giusta." : `Hai scelto ${choices.options[i]}.`,
    });
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const k = Number(e.key);
      if (k >= 1 && k <= 6) choose(k - 1);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  if (!choices) return <p class="nota">Carico le opzioni…</p>;
  return (
    <>
      <div class="scelte" role="group" aria-label="Opzioni">
        {choices.options.map((o, i) => (
          <button key={o} type="button" class="scelta" onClick={() => choose(i)}>
            <span class="scelta__tasto nota">{i + 1}</span>
            <span class="hanzi scelta__parola" lang="zh-CN">
              {o}
            </span>
          </button>
        ))}
      </div>
      <p class="nota piccola">Scegli con il mouse o con i tasti 1–6.</p>
    </>
  );
}

// ---------------------------------------------------------------------------

function Tastiera({ word, onAnswer }: { word: Word; onAnswer: (a: WriteAnswer) => void }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  useEffect(() => input.current?.focus(), []);

  function submit(skip = false) {
    const ok = !skip && checkTyped(text, word);
    onAnswer({
      outcome: chooseOutcome(ok),
      detail: skip ? "Hai scelto «Non lo so»." : ok ? "Hai scritto la parola giusta." : `Hai scritto «${text.trim()}».`,
    });
  }

  return (
    <form
      class="risposta"
      onSubmit={(e) => {
        e.preventDefault();
        if (composing.current) return;
        submit();
      }}
    >
      <label for="tastiera">Scrivi la parola</label>
      <input
        id="tastiera"
        ref={input}
        class="hanzi"
        lang="zh-CN"
        type="text"
        value={text}
        onInput={(e) => setText((e.target as HTMLInputElement).value)}
        // Invio che conferma un candidato della tastiera cinese non deve inviare la risposta.
        onCompositionStart={() => (composing.current = true)}
        onCompositionEnd={() => setTimeout(() => (composing.current = false), 0)}
        autocomplete="off"
        spellcheck={false}
      />
      <p class="nota piccola">Usa la tastiera cinese del sistema (pinyin) e conferma con Invio.</p>
      <div class="azioni">
        <button type="submit" class="primario">
          Verifica
        </button>
        <button type="button" onClick={() => submit(true)}>
          Non lo so
        </button>
      </div>
    </form>
  );
}
