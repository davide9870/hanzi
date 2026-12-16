/** Statistiche: valori, toni confusi, calendario e risposte giuste per esercizio. */
import { useEffect, useState } from "preact/hooks";
import { ToneMark } from "../components/ToneMark";
import type { Tone } from "../lib/pinyin";
import { toneName } from "../lib/pinyin";
import type { DeckRow } from "../lib/queue";
import {
  monthCalendar,
  exerciseAccuracy,
  headline,
  level,
  streak,
  toneConfusion,
  type Accuracy,
} from "../lib/stats";
import type { ProgressEvent } from "../store/events";
import type { EventStore } from "../store/progress";

interface StatProps {
  rows: DeckRow[];
  store: EventStore;
  /** Avvia un ripasso con queste parole (carta riconoscimento). */
  onReview: (words: string[]) => void;
}

const n = (v: number) => v.toLocaleString("it-IT");
const TONES: Tone[] = [1, 2, 3, 4, 5];
const SHORT = ["1°", "2°", "3°", "4°", "neutro"];

export function Statistiche({ rows, store, onReview }: StatProps) {
  const [events, setEvents] = useState<ProgressEvent[] | null>(null);
  const [shown, setShown] = useState(() => {
    const t = new Date();
    return { year: t.getFullYear(), month: t.getMonth() };
  });
  useEffect(() => {
    let live = true;
    void store.events().then((e) => live && setEvents(e));
    return () => {
      live = false;
    };
  }, [store]);

  if (!events) return <p class="caricamento nota">Calcolo le statistiche…</p>;

  const now = Date.now();
  const today = new Date(now);
  const isCurrent = shown.year === today.getFullYear() && shown.month === today.getMonth();
  const monthName = new Date(shown.year, shown.month, 1).toLocaleDateString("it-IT", { month: "long", year: "numeric" });
  const moveMonth = (delta: number) => {
    const d = new Date(shown.year, shown.month + delta, 1);
    setShown({ year: d.getFullYear(), month: d.getMonth() });
  };
  const h = headline(events, now);
  const s = streak(events, now);
  const conf = toneConfusion(events);
  const cal = monthCalendar(events, now, shown.year, shown.month);
  const acc = exerciseAccuracy(events);

  // Parole imparate: quelle iniziate (come nella tabella di Studia), tra i mazzi attivi.
  const inActive = new Set(rows.filter((r) => r.active).flatMap((r) => r.deck.words));
  const learned = [...inActive].filter((w) => store.get(w, "recognize")).length;

  const max = Math.max(0, ...conf.counts.flat());

  return (
    <div class="page">
      <h1>Statistiche</h1>

      <div class="valori">
        <div>
          <span class="valore__n num">{n(learned)}</span>
          <span class="nota">Parole imparate, su {n(inActive.size)}</span>
        </div>
        <div>
          <span class="valore__n num">{n(h.reviewsToday)}</span>
          <span class="nota">Ripassi oggi, {h.minutesToday} min</span>
        </div>
        <div>
          <span class="valore__n num">{h.tonePct === null ? "–" : `${h.tonePct}%`}</span>
          <span class="nota">Toni giusti, 30 giorni</span>
        </div>
        <div>
          <span class="valore__n num">{n(s.current)}</span>
          <span class="nota">Giorni di fila, record {n(s.record)}</span>
        </div>
      </div>

      <h2>Quali toni confondi</h2>
      {max === 0 ? (
        <p class="nota">
          Ancora nessun errore di tono registrato. Quando sbaglierai un tono, qui vedrai con quale lo scambi.
        </p>
      ) : (
        <>
          <table class="matrice">
            <caption class="solo-lettori">Righe: tono giusto. Colonne: tono scritto.</caption>
            <thead>
              <tr>
                <td class="matrice__angolo nota">giusto ↓ · scritto →</td>
                {TONES.map((t, i) => (
                  <th key={t} scope="col">
                    <ToneMark tone={t} size={22} />
                    <span class="nota">{SHORT[i]}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TONES.map((r, ri) => (
                <tr key={r}>
                  <th scope="row">
                    <ToneMark tone={r} size={22} />
                    <span class="nota">{SHORT[ri]}</span>
                  </th>
                  {TONES.map((c, ci) => {
                    const v = conf.counts[ri][ci];
                    return (
                      <td
                        key={c}
                        class={`cella cella-${ri === ci ? "diag" : level(v, max)}`}
                        title={ri === ci ? undefined : `${toneName(r)} scritto come ${toneName(c)}: ${v}`}
                      >
                        {ri === ci ? "" : v === 0 ? "" : v}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {conf.top && (
            <p class="confusione">
              La confusione più frequente: <strong>{toneName(conf.top.expected as Tone)}</strong> scritto come{" "}
              <strong>{toneName(conf.top.written as Tone)}</strong> ({conf.top.count}{" "}
              {conf.top.count === 1 ? "volta" : "volte"}).{" "}
              <button type="button" class="link" onClick={() => onReview(conf.top!.words)}>
                Ripassa {conf.top.words.length === 1 ? "la parola" : `le ${conf.top.words.length} parole`}
              </button>
            </p>
          )}
        </>
      )}

      <h2>Calendario</h2>
      <div class="mese">
        <div class="mese__testa">
          <button type="button" onClick={() => moveMonth(-1)} aria-label="Mese precedente">
            ‹
          </button>
          <strong class="mese__nome">{monthName}</strong>
          <button type="button" onClick={() => moveMonth(1)} aria-label="Mese successivo" disabled={isCurrent}>
            ›
          </button>
          {!isCurrent && (
            <button type="button" class="link" onClick={() => setShown({ year: today.getFullYear(), month: today.getMonth() })}>
              Oggi
            </button>
          )}
        </div>
        <table class="mese__griglia" aria-label={`Ripassi per giorno, ${monthName}`}>
          <thead>
            <tr>
              {["lun", "mar", "mer", "gio", "ven", "sab", "dom"].map((g) => (
                <th key={g} scope="col">
                  {g}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cal.map((week, wi) => (
              <tr key={wi}>
                {week.map((d) => (
                  <td
                    key={d.key}
                    class={`giorno giorno-${d.future ? "futuro" : d.level} ${d.inMonth ? "" : "giorno--fuori"} ${d.today ? "giorno--oggi" : ""}`}
                    title={d.future ? undefined : `${d.key}: ${d.count} ${d.count === 1 ? "ripasso" : "ripassi"}`}
                    aria-current={d.today ? "date" : undefined}
                  >
                    <span class="giorno__n">{d.day}</span>
                    {d.inMonth && !d.future && d.count > 0 && <span class="giorno__c num">{d.count}</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div class="legenda nota">
        Pochi ripassi
        {[0, 1, 2, 3, 4].map((l) => (
          <span key={l} class={`quadrato quadrato-${l}`} aria-hidden="true" />
        ))}
        molti
      </div>

      <h2>Risposte giuste per esercizio</h2>
      <div class="esiti-barre">
        <Barra nome="Riconosci il pinyin" a={acc.recognize} vuoto="Ancora nessuna risposta" />
        <Barra nome="Scrivi il carattere" a={acc.write} vuoto="Ancora nessuna risposta" />
        <Barra nome="Toni pronunciati" a={acc.pronunciation} vuoto="Arriva con la pronuncia" />
      </div>
    </div>
  );
}

function Barra({ nome, a, vuoto }: { nome: string; a: Accuracy; vuoto: string }) {
  return (
    <div class="esito-barra">
      <span>{nome}</span>
      <div class="barra" role="img" aria-label={a.pct === null ? vuoto : `${a.pct}% giuste`}>
        <div style={{ width: `${a.pct ?? 0}%` }} />
      </div>
      <span class="num nota">{a.pct === null ? vuoto : `${a.pct}% · ${n(a.correct)} su ${n(a.total)}`}</span>
    </div>
  );
}
