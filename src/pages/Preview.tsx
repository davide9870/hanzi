/**
 * Pagina di anteprima, solo per lo sviluppo: mostra i componenti grafici
 * e permette di provare la correzione del pinyin e il livello di piattaforma.
 * Le parole qui sotto sono esempi scritti a mano, non i dati dell'app.
 */
import { useState } from "preact/hooks";
import { MizigeWord } from "../components/Mizige";
import { Pinyin } from "../components/Pinyin";
import { ToneMark } from "../components/ToneMark";
import { checkPinyin, describeSyllable, GRADE_NAMES, suggestGrade, accentSyllable, type CheckResult, type Tone } from "../lib/pinyin";
import { platform } from "../platform";

const EXAMPLES = [
  { word: "东西", readings: ["dong1 xi5"], it: "cosa, roba" },
  { word: "你好", readings: ["ni3 hao3"], it: "ciao" },
  { word: "女", readings: ["nu:3"], it: "donna" },
  { word: "西安", readings: ["Xi1 an1"], it: "Xi'an" },
  { word: "先", readings: ["xian1"], it: "prima" },
  { word: "行", readings: ["xing2", "hang2"], it: "andare; fila" },
  { word: "一点儿", readings: ["yi1 dian3 r5"], it: "un po'" },
];

const TONES: Tone[] = [1, 2, 3, 4, 5];

export function Preview() {
  return (
    <div class="page">
      <h1>Anteprima componenti</h1>
      <p class="nota">Pagina temporanea per controllare caratteri, colori e componenti prima delle schermate vere.</p>
      <ToneSection />
      <MizigeSection />
      <PinyinCheckSection />
      <PlatformSection />
    </div>
  );
}

function ToneSection() {
  return (
    <section>
      <h2>Segno del tono</h2>
      <div class="row">
        {TONES.map((t) => (
          <figure class="tone-sample" key={t}>
            <ToneMark tone={t} size={44} />
            <figcaption class={`nota`}>{t === 5 ? "neutro" : `${t}° tono`}</figcaption>
          </figure>
        ))}
      </div>
      <p class="nota">Nei feedback: atteso tratteggiato, scritto pieno.</p>
      <div class="row">
        <figure class="tone-sample">
          <ToneMark expected={5} tone={1} size={44} />
          <figcaption class="nota">atteso neutro, scritto 1°</figcaption>
        </figure>
        <figure class="tone-sample">
          <ToneMark expected={3} tone={2} size={44} />
          <figcaption class="nota">atteso 3°, scritto 2°</figcaption>
        </figure>
        <figure class="tone-sample">
          <ToneMark expected={4} tone={4} size={44} />
          <figcaption class="nota">giusto</figcaption>
        </figure>
      </div>
      <p>
        <Pinyin reading="dong1 xi5" /> &nbsp; <Pinyin reading="zhong1 guo2 ren2" size={26} /> &nbsp;{" "}
        <Pinyin reading="nu:3 lu:e4" size={26} />
      </p>
    </section>
  );
}

function MizigeSection() {
  return (
    <section>
      <h2>Griglia 米字格</h2>
      <MizigeWord word="东西" size={166} />
    </section>
  );
}

function PinyinCheckSection() {
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [startedAt, setStartedAt] = useState(Date.now());
  const [ms, setMs] = useState(0);
  const ex = EXAMPLES[index];

  const verify = (e: Event) => {
    e.preventDefault();
    setMs(Date.now() - startedAt);
    setResult(checkPinyin(answer, ex.readings));
  };

  return (
    <section>
      <h2>Prova la correzione del pinyin</h2>
      <div class="row">
        {EXAMPLES.map((x, i) => (
          <button
            key={x.word}
            class={i === index ? "principale" : ""}
            onClick={() => {
              setIndex(i);
              setAnswer("");
              setResult(null);
              setStartedAt(Date.now());
            }}
          >
            <span class="hanzi">{x.word}</span>
          </button>
        ))}
      </div>
      <form class="check" onSubmit={verify}>
        <label for="risposta">Come si legge {ex.word}?</label>
        <input
          id="risposta"
          type="text"
          class="pinyin check__input"
          value={answer}
          autocomplete="off"
          spellcheck={false}
          onInput={(e) => setAnswer((e.target as HTMLInputElement).value)}
        />
        <p class="nota">
          Toni con i numeri (dong1 xi5) o con gli accenti (dōngxi). Senza numero vale come tono neutro.
        </p>
        <button class="principale" type="submit">
          Verifica
        </button>
      </form>
      {result && (
        <div class={`esito esito--${result.outcome}`}>
          {result.syllables.map((s, i) => (
            <div class="esito__riga" key={i}>
              <ToneMark expected={s.expected?.tone} tone={s.written?.tone} size={26} />
              <span class={`pinyin esito__sillaba tono-${s.expected?.tone ?? 5}`}>
                {s.expected ? accentSyllable(s.expected) : s.written ? accentSyllable(s.written) : ""}
              </span>
              <span class={`stato stato--${s.status}`}>{describeSyllable(s)}</span>
            </div>
          ))}
          <p>
            Voto proposto: <strong>{GRADE_NAMES[suggestGrade(result.outcome, ms)]}</strong>{" "}
            <span class="nota num">
              ({(ms / 1000).toFixed(1)} s, lettura {result.reading})
            </span>
          </p>
        </div>
      )}
    </section>
  );
}

function PlatformSection() {
  const [log, setLog] = useState<string>("");
  const run = async (fn: () => Promise<string>) => {
    try {
      setLog(await fn());
    } catch (err) {
      setLog("Errore: " + String(err));
    }
  };
  return (
    <section>
      <h2>Livello di piattaforma</h2>
      <p>
        Stai usando la versione <strong>{platform.kind === "tauri" ? "app per Mac (Tauri)" : "browser"}</strong>.
      </p>
      <div class="row">
        <button
          onClick={() =>
            run(async () => {
              const where = await platform.saveTextFile(
                "hanzi-prova.json",
                JSON.stringify({ prova: true, data: new Date().toISOString() }, null, 2),
              );
              return where ? `Salvato: ${where}` : "Annullato";
            })
          }
        >
          Salva un file di prova
        </button>
        <button
          onClick={() =>
            run(async () => {
              const f = await platform.openTextFile();
              return f ? `Aperto ${f.name}: ${f.contents.length} caratteri` : "Annullato";
            })
          }
        >
          Apri un file
        </button>
        <button
          onClick={() =>
            run(async () => {
              const ok = await platform.confirm("Ti piace il segno del tono?");
              return ok ? "Hai risposto sì" : "Hai risposto no";
            })
          }
        >
          Prova una domanda
        </button>
        <button
          onClick={() =>
            run(async () => {
              const stream = await platform.requestMicrophone();
              const name = stream.getAudioTracks()[0]?.label || "microfono";
              stream.getTracks().forEach((t) => t.stop());
              return `Microfono disponibile: ${name}`;
            })
          }
        >
          Prova il microfono
        </button>
      </div>
      {log && <p class="nota">{log}</p>}
    </section>
  );
}
