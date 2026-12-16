/** Sessione di studio: esercizio "Riconosci il pinyin" (fronte, retro, voto). */
import { useEffect, useRef, useState } from "preact/hooks";
import { MizigeWord } from "../components/Mizige";
import { Pinyin } from "../components/Pinyin";
import { ToneMark } from "../components/ToneMark";
import type { Dataset, Word } from "../data/types";
import { meaning, posLabel, type SessionItem } from "../lib/queue";
import {
  accentSyllable,
  accentedSyllables,
  parsePinyin,
  checkPinyin,
  describeSyllable,
  GRADE_NAMES,
  suggestGrade,
  toAccented,
  type CheckResult,
  type Grade,
} from "../lib/pinyin";
import { platform } from "../platform";
import { formatInterval, type CardKind, type ProgressStore } from "../store/progress";
import { MAX_COMMENT, type WriteOutcome } from "../store/events";
import { StrokeOrder } from "../components/Tratti";
import { suggestWriteGrade } from "../lib/scrivi";
import { loadAutoAudio } from "../lib/prefs";
import { ScriviFronte, type WriteAnswer } from "./ScriviFronte";

interface Props {
  data: Dataset;
  queue: SessionItem[];
  store: ProgressStore;
  onExit: () => void;
}

type Phase =
  | { kind: "front" }
  | { kind: "back"; card: "recognize"; result: CheckResult | null; answer: string; suggested: Grade; ms: number }
  | { kind: "back"; card: "write"; outcome: WriteOutcome; detail: string; suggested: Grade; ms: number };

type Back = Exclude<Phase, { kind: "front" }>;

export function Sessione({ data, queue: initial, store, onExit }: Props) {
  // La coda può allungarsi: un "Di nuovo" rimette la carta in fondo (una volta sola).
  const [queue, setQueue] = useState(initial);
  const [pos, setPos] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: "front" });
  const [stats, setStats] = useState({ correct: 0, tone: 0, helped: 0, wrong: 0 });
  const shownAt = useRef(Date.now());

  const item = pos < queue.length ? queue[pos] : undefined;
  const word = item ? data.words.get(item.word) : undefined;

  useEffect(() => {
    shownAt.current = Date.now();
    setPhase({ kind: "front" });
  }, [pos]);

  function grade(g: Grade) {
    if (!word || !item || phase.kind !== "back") return;
    if (phase.card === "recognize") {
      const outcome = phase.result?.outcome ?? "unknown";
      const tones = (phase.result?.syllables ?? []).flatMap((x) =>
        x.expected && x.written && (x.status === "ok" || x.status === "tone")
          ? [[x.expected.tone, x.written.tone] as [number, number]]
          : [],
      );
      store.review({ word: word.id, card: "recognize", grade: g, pinyin: outcome, ms: phase.ms, tones });
      setStats((s) => ({
        ...s,
        correct: s.correct + (outcome === "correct" ? 1 : 0),
        tone: s.tone + (outcome === "tone" ? 1 : 0),
        wrong: s.wrong + (outcome === "wrong" || outcome === "unknown" ? 1 : 0),
      }));
    } else {
      store.review({ word: word.id, card: "write", grade: g, write: phase.outcome, ms: phase.ms });
      setStats((s) => ({
        ...s,
        correct: s.correct + (phase.outcome === "clean" ? 1 : 0),
        helped: s.helped + (phase.outcome === "helped" ? 1 : 0),
        wrong: s.wrong + (phase.outcome === "failed" ? 1 : 0),
      }));
    }
    // "Di nuovo": la carta torna in fondo alla coda (una volta sola).
    if (g === 1 && !queue.slice(pos + 1).some((q) => q.word === item.word && q.card === item.card)) {
      setQueue((q) => [...q, item]);
    }
    setPos((p) => p + 1);
  }

  const total = queue.length;
  const header = (
    <header class="sessione__alto">
      <button type="button" class="link esci" onClick={onExit}>
        Esci
      </button>
      <div
        class="progresso"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Math.min(pos, total)}
      >
        <div style={{ width: `${total ? (Math.min(pos, total) / total) * 100 : 0}%` }} />
      </div>
      <span class="nota num">{Math.min(pos + 1, total)} di {total}</span>
    </header>
  );

  if (!word) {
    const n = stats.correct + stats.tone + stats.helped + stats.wrong;
    const parts = [
      `${stats.correct} giuste`,
      stats.tone ? `${stats.tone} con il tono sbagliato` : "",
      stats.helped ? `${stats.helped} con qualche aiuto` : "",
      `${stats.wrong} da rivedere`,
    ].filter(Boolean);
    return (
      <div class="sessione">
        {header}
        <main class="sessione__centro fine">
          <h1>Sessione finita</h1>
          <p>
            Hai ripassato {n} {n === 1 ? "carta" : "carte"}: {parts.join(", ")}.
          </p>
          <button type="button" class="primario" onClick={onExit} autoFocus>
            Torna a Studia
          </button>
        </main>
      </div>
    );
  }

  return (
    <div class="sessione">
      {header}
      {phase.kind === "front" && item!.card === "write" ? (
        <ScriviFronte
          key={`s${pos}`}
          word={word}
          data={data}
          onAnswer={(a: WriteAnswer) =>
            setPhase({
              kind: "back",
              card: "write",
              outcome: a.outcome,
              detail: a.detail,
              suggested: suggestWriteGrade(a.outcome),
              ms: Date.now() - shownAt.current,
            })
          }
        />
      ) : phase.kind === "front" ? (
        <Fronte
          key={`f${pos}`}
          word={word}
          deckName={deckLabel(data, word)}
          onAnswer={(answer) => {
            const result = answer.trim() ? checkPinyin(answer, word.readings_ok) : null;
            const ms = Date.now() - shownAt.current;
            setPhase({
              kind: "back",
              card: "recognize",
              result,
              answer,
              suggested: suggestGrade(result?.outcome ?? "unknown", ms),
              ms,
            });
          }}
        />
      ) : (
        <Retro
          key={`r${pos}`}
          word={word}
          data={data}
          store={store}
          phase={phase}
          onGrade={grade}
        />
      )}
    </div>
  );
}

function deckLabel(data: Dataset, w: Word) {
  return w.hsk ? `HSK ${w.hsk}` : data.decks.find((d) => d.words.includes(w.id))?.name ?? "";
}

// ---------------------------------------------------------------------------
// Fronte
// ---------------------------------------------------------------------------

function Fronte({ word, deckName, onAnswer }: { word: Word; deckName: string; onAnswer: (a: string) => void }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  // Spazio fuori dal campo = "Non lo so"; R = ascolta.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const inField = (e.target as HTMLElement)?.tagName === "INPUT";
      if (e.key === " " && !inField) {
        e.preventDefault();
        onAnswer("");
      } else if ((e.key === "r" || e.key === "R") && !inField) void platform.speak(word.simp);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [word, onAnswer]);

  const size = Math.max(70, Math.min(140, Math.floor(520 / [...word.simp].length)));
  return (
    <>
      <main class="sessione__centro fronte">
        <div class="meta">
          <span>{deckName}</span>
          <span>{word.freq ? `n. ${word.freq} per frequenza` : ""}</span>
          <span>{posLabel(word)}</span>
        </div>
        <MizigeWord word={word.simp} size={size} />
        <form
          class="risposta"
          onSubmit={(e) => {
            e.preventDefault();
            onAnswer(text);
          }}
        >
          <label for="risposta">Come si legge?</label>
          <input
            id="risposta"
            ref={input}
            class="pinyin"
            type="text"
            value={text}
            onInput={(e) => setText((e.target as HTMLInputElement).value)}
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
          />
          <p class="nota piccola">
            Toni con i numeri (dong1 xi5) o con gli accenti (dōngxi). Senza numero vale come tono neutro.
          </p>
          <div class="azioni">
            <button type="submit" class="primario">
              Verifica
            </button>
            <button type="button" onClick={() => onAnswer("")}>
              Non lo so
            </button>
          </div>
        </form>
      </main>
      <Hints items={[["Invio", "verifica"], ["Spazio", "non lo so"], ["R", "ascolta"]]} />
    </>
  );
}

function Hints({ items }: { items: [string, string][] }) {
  return (
    <footer class="suggerimenti nota">
      {items.map(([k, t]) => (
        <span key={k}>
          <strong>{k}</strong> {t}
        </span>
      ))}
    </footer>
  );
}

// ---------------------------------------------------------------------------
// Retro
// ---------------------------------------------------------------------------

const GRADES: Grade[] = [1, 2, 3, 4];

function Retro({
  word,
  data,
  store,
  phase,
  onGrade,
}: {
  word: Word;
  data: Dataset;
  store: ProgressStore;
  phase: Back;
  onGrade: (g: Grade) => void;
}) {
  const [selected, setSelected] = useState<Grade>(phase.suggested);
  const [showPinyin, setShowPinyin] = useState(false);
  const intervals = store.previewIntervals(word.id, phase.card as CardKind);
  const [showStrokes, setShowStrokes] = useState(false);

  useEffect(() => {
    // Se l'audio automatico è acceso (Dati > Voce), si ascolta la parola appena girata la carta.
    if (loadAutoAudio() && platform.canSpeak) void platform.speak(word.simp);
  }, [word]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      // Mentre scrivi il commento, i tasti non danno il voto.
      if ((e.target as HTMLElement | null)?.closest?.("textarea, input")) return;
      if (e.key >= "1" && e.key <= "4") onGrade(Number(e.key) as Grade);
      else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onGrade(selected);
      } else if (e.key === "r" || e.key === "R") void platform.speak(word.simp);
      else if (e.key === "ArrowLeft") setSelected((g) => Math.max(1, g - 1) as Grade);
      else if (e.key === "ArrowRight") setSelected((g) => Math.min(4, g + 1) as Grade);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onGrade, selected, word]);

  const m = meaning(word);
  const sentences = word.sentences.map((id) => data.sentences.get(id)).filter((s) => !!s);
  const shown = word.readings_ok[0];
  const others = word.readings_ok.slice(1);
  const levelBits = [
    word.hsk ? `HSK ${word.hsk}` : null,
    posLabel(word) || null,
    word.freq ? `n. ${word.freq} per frequenza` : null,
  ].filter(Boolean);

  return (
    <>
      <main class="retro">
        <section class="foglio" aria-label="La parola">
          <Banner phase={phase} />
          <div class="hanzi foglio__parola" lang="zh-CN">
            {word.simp}
          </div>
          <div class="foglio__lettura">
            <Pinyin reading={shown} size={30} />
            <span class="foglio__audio">
              <button type="button" class="tondo" aria-label="Ascolta" onClick={() => void platform.speak(word.simp)}>
                ▶
              </button>
              <button type="button" onClick={() => void platform.speak(word.simp, 0.6)}>
                Lento
              </button>
            </span>
          </div>
          {others.length > 0 && (
            <p class="nota piccola">
              Altre letture accettate: {others.map((r) => toAccented(r)).join(", ")}
            </p>
          )}
          {!platform.canSpeak && <p class="nota piccola">Su questo computer non c&apos;è una voce di sistema.</p>}

          <dl class="dati">
            <dt>{m.lang === "it" ? "Italiano" : "Inglese"}</dt>
            <dd>
              <strong>{m.text}</strong>
              {m.machine && <div class="nota piccola">Tradotto automaticamente.</div>}
              {m.lang === "en" && <div class="nota piccola">Manca la traduzione italiana.</div>}
            </dd>
            {m.lang === "it" && word.en.length > 0 && (
              <>
                <dt>Inglese</dt>
                <dd>{word.en.slice(0, 4).join("; ")}</dd>
              </>
            )}
            <dt>Livello</dt>
            <dd>{levelBits.join(", ")}</dd>
          </dl>

          {[...word.simp].length > 1 && word.chars.length > 1 && (
            <div class="caratteri">
              <h3>
                <span>I {word.chars.length > 2 ? `${word.chars.length} ` : "due "}caratteri</span>
                <button type="button" onClick={() => setShowStrokes((v) => !v)} aria-expanded={showStrokes}>
                  Ordine dei tratti
                </button>
              </h3>
              {showStrokes && <StrokeOrder word={word.simp} onClose={() => setShowStrokes(false)} />}
              <ul>
                {word.chars.map((c, i) => (
                  <li key={i}>
                    <span class="hanzi caratteri__c" lang="zh-CN">
                      {c.c}
                    </span>
                    <span class="pinyin">
                      <span class={`tono-${c.tone}`}>{c.pinyin}</span>
                      <span class="nota piccola">
                        {c.strokes ? ` ${c.strokes} tratti` : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <div class="colonna-destra">
          <Commento word={word.id} store={store} />

          <section>
            <h2 class="titolo-riga">
              Pronuncia
              <span class="azioni">
                <button type="button" class="primario" disabled title="Arriva nella fase 4">
                  Registra la voce
                </button>
                <button type="button" disabled title="Arriva nella fase 4">
                  Riascoltati
                </button>
              </span>
            </h2>
            <p class="nota piccola">La registrazione e l&apos;analisi dei toni arrivano in una fase successiva.</p>
          </section>

          {sentences.length > 0 && (
            <section>
              <h2 class="titolo-riga">
                Esempi
                <button type="button" class="link" onClick={() => setShowPinyin((v) => !v)}>
                  {showPinyin ? "Nascondi il pinyin" : "Mostra il pinyin"}
                </button>
              </h2>
              <ul class="esempi">
                {sentences.map((s) => (
                  <li key={s.id}>
                    <button type="button" class="tondo" aria-label="Ascolta la frase" onClick={() => void platform.speak(s.zh)}>
                      ▶
                    </button>
                    <div>
                      <div class="hanzi esempi__zh" lang="zh-CN">
                        {s.zh}
                      </div>
                      {showPinyin && <SentencePinyin text={s.pinyin} />}
                      <div>{s.it ?? s.en}</div>
                      {s.it && s.en && <div class="nota piccola">{s.en}</div>}
                    </div>
                    <span class="nota piccola">voce sintetica</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>

      <footer class="voti" role="group" aria-label="Voto">
        {GRADES.map((g) => (
          <button
            key={g}
            type="button"
            class={`voto ${g === selected ? "proposto" : ""}`}
            onClick={() => onGrade(g)}
          >
            <strong>{GRADE_NAMES[g]}</strong>
            <span class="nota piccola">
              tasto {g}, tra {formatInterval(intervals[g])}
            </span>
          </button>
        ))}
      </footer>
    </>
  );
}

/** Commento personale sulla parola: si salva quando si esce dal campo; vuoto = cancellato. */
function Commento({ word, store }: { word: string; store: ProgressStore }) {
  const [text, setText] = useState(() => store.comment(word));
  const [saved, setSaved] = useState(false);
  const save = () => {
    store.setComment(word, text);
    const t = store.comment(word);
    setText(t);
    setSaved(true);
  };
  return (
    <section class="commento">
      <h2 class="titolo-riga">
        Il mio commento
        {saved && <span class="nota piccola" role="status">Salvato</span>}
      </h2>
      <textarea
        value={text}
        rows={3}
        maxLength={MAX_COMMENT}
        placeholder="Un trucco per ricordarla, un esempio tuo… (vale in tutti i mazzi)"
        aria-label="Il mio commento su questa parola"
        onKeyDown={(e) => e.stopPropagation()}
        onInput={(e) => {
          setText((e.currentTarget as HTMLTextAreaElement).value);
          setSaved(false);
        }}
        onBlur={save}
      />
    </section>
  );
}

/** Riquadro con l'esito della verifica: cosa hai scritto e dove sta l'errore. */
function Banner({ phase }: { phase: Back }) {
  if (phase.card === "write") {
    const cls = phase.outcome === "clean" ? "ok" : phase.outcome === "helped" ? "tone" : "wrong";
    const title =
      phase.outcome === "clean" ? "Giusto." : phase.outcome === "helped" ? "Giusto, ma con qualche aiuto." : "Da rivedere.";
    return (
      <div class={`banner banner--${cls}`}>
        <div>
          {title} <span class="nota-banner">{phase.detail}</span>
        </div>
      </div>
    );
  }
  const r = phase.result;
  if (!r) return <div class="banner banner--info">Non lo so: ecco la risposta.</div>;
  const cls = r.outcome === "correct" ? "ok" : r.outcome === "tone" ? "tone" : "wrong";
  const title =
    r.outcome === "correct" ? "Giusto." : r.outcome === "tone" ? "Sillabe giuste, ma c'è un errore di tono." : "Non è questa la lettura.";
  const bad = r.syllables.filter((s) => s.status !== "ok");
  return (
    <div class={`banner banner--${cls}`}>
      <div>
        {title} <span class="nota-banner">Hai scritto «{phase.answer.trim()}».</span>
      </div>
      {bad.length > 0 && (
        <ul class="banner__righe">
          {bad.map((s, i) => (
            <li key={i}>
              <span class="pinyin">
                {s.expected ? accentSyllable(s.expected) : "—"}
              </span>
              {s.expected && s.written && (
                <ToneMark expected={s.expected.tone} tone={s.written.tone} size={20} />
              )}
              <span>{describeSyllable(s)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Pinyin di una frase con le sillabe colorate per tono; ciò che non si riesce a leggere resta nero. */
function SentencePinyin({ text }: { text: string }) {
  const parts = text.split(/([\p{L}\p{M}]+)/u);
  return (
    <div class="pinyin esempi__py">
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        try {
          const syl = parsePinyin(part);
          const txt = accentedSyllables(part);
          if (syl.length === 0) return part;
          return (
            <span key={i}>
              {syl.map((s, j) => (
                <span key={j} class={`tono-${s.tone}`}>
                  {txt[j]}
                </span>
              ))}
            </span>
          );
        } catch {
          return part;
        }
      })}
    </div>
  );
}
