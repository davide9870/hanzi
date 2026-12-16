/** Schermata Studia: coda di oggi, scelta dell'esercizio, tabelle dei mazzi. */
import type { Dataset } from "../data/types";
import { estimateMinutes, sessionItems, type DeckRow, type ExerciseMode, type Plan } from "../lib/queue";
import type { ProgressStore } from "../store/progress";

interface StudiaProps {
  data: Dataset;
  plan: Plan;
  store: ProgressStore;
  onStart: (mode: ExerciseMode) => void;
  /** Chiede altre parole nuove oltre il limite di oggi. */
  onMoreNew?: (n: number) => void;
}

function pct(r: DeckRow) {
  return r.total ? Math.round((r.started / r.total) * 100) : 0;
}

function n(v: number) {
  return v.toLocaleString("it-IT");
}

function Cell({ v, cls }: { v: number; cls?: string }) {
  return <span class={`num ${v === 0 ? "zero" : cls ?? ""}`}>{n(v)}</span>;
}

function HskTable({ rows }: { rows: DeckRow[] }) {
  return (
    <table class="tabella">
      <thead>
        <tr>
          <th>Livello</th>
          <th class="r">Parole</th>
          <th class="r">Ripassi</th>
          <th class="r">Nuove</th>
          <th colSpan={2}>Imparate</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.deck.id}>
            <th scope="row">{r.deck.name}</th>
            <td class="r num">{n(r.total)}</td>
            <td class="r">
              <Cell v={r.due} cls="rosso" />
            </td>
            <td class="r">
              <Cell v={r.newToday} cls="blu" />
            </td>
            <td class="barra-cella">
              <div class="barra" role="img" aria-label={`${pct(r)}% imparate`}>
                <div style={{ width: `${pct(r)}%` }} />
              </div>
            </td>
            <td class="r num pct">{pct(r)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function FreqTable({ rows }: { rows: DeckRow[] }) {
  return (
    <table class="tabella">
      <tbody>
        {rows.map((r) => (
          <tr key={r.deck.id}>
            <th scope="row">{r.deck.name}</th>
            <td class="r">
              <Cell v={r.due} cls="rosso" />
            </td>
            <td class="r num pct">{pct(r)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Studia({ data, plan, store, onStart, onMoreNew }: StudiaProps) {
  const all = sessionItems(plan, "mix");
  const nRecognize = sessionItems(plan, "recognize").length;
  const nWrite = sessionItems(plan, "write").length;
  const queue = all.map((i) => i.word).filter((w, i, a) => a.indexOf(w) === i);
  const hsk = plan.rows.filter((r) => r.deck.kind === "hsk");
  const freq = plan.rows.filter((r) => r.deck.kind === "freq");
  const toneErrors = store.recentToneErrors(Date.now()).length;
  const forgotten = store.oftenForgotten().length;
  const preview = queue.slice(0, 7).map((id) => data.words.get(id)!);
  const dueNow = plan.dueCards.length;
  const newNow = plan.newIds.length;
  // Parole mai viste nei mazzi attivi che oggi non entrano per il limite giornaliero.
  const unseen = plan.rows.filter((r) => r.active).reduce((a, r) => a + (r.total - r.started - r.newToday), 0);

  return (
    <div class="page">
      <h1>
        {queue.length === 0
          ? "Per oggi hai finito"
          : `Oggi hai ${dueNow} ${dueNow === 1 ? "ripasso" : "ripassi"} e ${newNow} ${newNow === 1 ? "parola nuova" : "parole nuove"}`}
      </h1>

      {newNow === 0 && unseen > 0 && onMoreNew && (
        <p class="nota">
          Hai raggiunto il limite di {store.settings.newPerDay} {store.settings.newPerDay === 1 ? "parola nuova" : "parole nuove"} al giorno (lo cambi in Dati), ma i mazzi attivi
          hanno ancora parole mai viste.{" "}
          <button type="button" class="link" onClick={() => onMoreNew(Math.min(10, unseen))}>
            Studia {Math.min(10, unseen)} {Math.min(10, unseen) === 1 ? "parola nuova" : "parole nuove"} in più
          </button>
        </p>
      )}

      <section class="coda" aria-label="Coda di oggi">
        <div class="coda__parole" lang="zh-CN">
          {preview.map((w, i) => (
            <span key={w.id} class={`hanzi coda__parola ${i === 0 ? "prima" : ""}`}>
              {w.simp}
            </span>
          ))}
          {queue.length > preview.length && <span class="coda__altre">…</span>}
        </div>
        {all.length > 0 && <span class="nota coda__tempo">circa {estimateMinutes(all.length)} minuti</span>}
      </section>

      <div class="esercizi" role="group" aria-label="Esercizio">
        <button type="button" class="primario esercizio" disabled={nRecognize === 0} onClick={() => onStart("recognize")}>
          <strong>Riconosci il pinyin</strong>
          <span>carattere, poi suono</span>
        </button>
        <button
          type="button"
          class="esercizio"
          disabled={nWrite === 0}
          title={nWrite === 0 ? "Si sblocca dopo il primo ripasso riuscito di una parola" : undefined}
          onClick={() => onStart("write")}
        >
          <strong>Scrivi il carattere</strong>
          <span>suono, poi carattere</span>
        </button>
        <button type="button" class="esercizio" disabled={all.length === 0} onClick={() => onStart("mix")}>
          <strong>Alterna</strong>
        </button>
      </div>

      <div class="colonne">
        <section>
          <h2 class="titolo-riga">
            HSK 3.0 <span class="nota">lista 2026, parole nuove per livello</span>
          </h2>
          <HskTable rows={hsk} />
          <p class="nota piccola">
            HSK 7, 8 e 9 sono un&apos;unica lista ufficiale, divisa qui in tre parti per frequenza. Al giorno entrano al
            massimo {store.settings.newPerDay} parole nuove.
          </p>
        </section>
        <section>
          <h2 class="titolo-riga">
            Per frequenza <span class="nota">{n(freq.reduce((s, r) => s + r.total, 0))} parole</span>
          </h2>
          <FreqTable rows={freq} />
          <h2>Da rinforzare</h2>
          <table class="tabella">
            <tbody>
              <tr>
                <th scope="row">Toni sbagliati di recente</th>
                <td class="r">
                  <Cell v={toneErrors} cls="rosso" />
                </td>
              </tr>
              <tr>
                <th scope="row">Parole che dimentichi spesso</th>
                <td class="r">
                  <Cell v={forgotten} cls="rosso" />
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
