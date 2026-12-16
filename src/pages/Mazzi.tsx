/** Vista Mazzi: si attivano e si disattivano i mazzi che entrano nella coda di oggi. */
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import type { Dataset } from "../data/types";
import { isDeckActive, type DeckRow } from "../lib/queue";
import type { EventStore } from "../store/progress";
import { MazzoCustom } from "./MazzoCustom";

interface MazziProps {
  data: Dataset;
  rows: DeckRow[];
  store: EventStore;
  /** Chiamata dopo ogni modifica, per ricalcolare la coda. */
  onChange: () => void;
  /** Chiamata dopo una modifica ai mazzi o alle parole custom: va aggiornato anche il dataset. */
  onCustomChange: () => void;
  /** Parte alta della pagina (Studia), sopra i mazzi. */
  header?: ComponentChildren;
}

const n = (v: number) => v.toLocaleString("it-IT");

function pct(r: DeckRow) {
  return r.total ? Math.round((r.started / r.total) * 100) : 0;
}

export function Mazzi({ data, rows, store, onChange, onCustomChange, header }: MazziProps) {
  /** null = elenco; "new" = mazzo nuovo; altrimenti l'id del mazzo in modifica. */
  const [editing, setEditing] = useState<string | null>(null);

  if (editing) {
    return (
      <MazzoCustom
        data={data}
        store={store}
        deckId={editing === "new" ? null : editing}
        onChange={onCustomChange}
        onClose={(savedId) => {
          // Un mazzo nuovo parte attivo, come ci si aspetta.
          if (savedId && editing === "new") {
            const current = rows.filter((r) => isDeckActive(r.deck, store.settings)).map((r) => r.deck.id);
            void store.setSetting("activeDecks", [...current, savedId]).then(onChange);
          }
          setEditing(null);
        }}
      />
    );
  }

  async function toggle(id: string, on: boolean) {
    // La scelta esplicita parte dai mazzi attivi adesso, così non cambia gli altri.
    const current = rows.filter((r) => isDeckActive(r.deck, store.settings)).map((r) => r.deck.id);
    const next = on ? [...new Set([...current, id])] : current.filter((d) => d !== id);
    await store.setSetting("activeDecks", rows.map((r) => r.deck.id).filter((d) => next.includes(d)));
    onChange();
  }

  async function setAll(kind: "hsk" | "freq" | "custom", on: boolean) {
    const current = new Set(rows.filter((r) => isDeckActive(r.deck, store.settings)).map((r) => r.deck.id));
    for (const r of rows) if (r.deck.kind === kind) (on ? current.add(r.deck.id) : current.delete(r.deck.id));
    await store.setSetting("activeDecks", rows.map((r) => r.deck.id).filter((d) => current.has(d)));
    onChange();
  }

  const group = (kind: "hsk" | "freq" | "custom", titolo: string, nota: string) => {
    const list = rows.filter((r) => r.deck.kind === kind);
    return (
      <section>
        {titolo && (
          <h2 class="titolo-riga">
            {titolo} <span class="nota">{nota}</span>
          </h2>
        )}
        <div class="azioni-gruppo">
          <button type="button" onClick={() => setAll(kind, true)}>
            Attiva tutti
          </button>
          <button type="button" onClick={() => setAll(kind, false)}>
            Disattiva tutti
          </button>
        </div>
        <table class="tabella">
          <thead>
            <tr>
              <th>Mazzo</th>
              <th class="r">Parole</th>
              <th class="r">Ripassi</th>
              <th class="r">Nuove</th>
              <th colSpan={2}>Iniziate</th>
              <th class="r">Attivo</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.deck.id} class={r.active ? "" : "spento"}>
                <th scope="row">
                  {r.deck.name}
                  {kind === "custom" && (
                    <button type="button" class="link" onClick={() => setEditing(r.deck.id)} aria-label={`Modifica ${r.deck.name}`}>
                      Modifica
                    </button>
                  )}
                </th>
                <td class="r num">{n(r.total)}</td>
                <td class="r num">{r.active ? n(r.due) : "–"}</td>
                <td class="r num">{r.active ? n(r.newToday) : "–"}</td>
                <td class="barra-cella">
                  <div class="barra" role="img" aria-label={`${pct(r)}% iniziate`}>
                    <div style={{ width: `${pct(r)}%` }} />
                  </div>
                </td>
                <td class="r num pct">{pct(r)}%</td>
                <td class="r">
                  <label class="interruttore">
                    <input
                      type="checkbox"
                      checked={r.active}
                      aria-label={`Attiva ${r.deck.name}`}
                      onChange={(e) => toggle(r.deck.id, (e.currentTarget as HTMLInputElement).checked)}
                    />
                    <span aria-hidden="true" />
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  };

  return (
    <div class="page">
      {header}
      <h2>Mazzi</h2>
      <p class="nota">
        Le parole dei mazzi attivi entrano nella coda di oggi. Il progresso è della parola, non del mazzo: una parola che sta
        in più mazzi si studia una volta sola. HSK 7, 8 e 9 sono un'unica lista ufficiale, divisa in tre parti per frequenza. Al giorno entrano al massimo {store.settings.newPerDay} parole nuove.
      </p>
      <div class="colonne colonne--pari">
        {group("hsk", "HSK 3.0", "lista 2026, parole nuove per livello")}
        {group("freq", "Per frequenza", "da wordfreq, 500 parole per mazzo")}
      </div>
      <section>
        <h2 class="titolo-riga">
          I miei mazzi <span class="nota">parole scelte o scritte da te</span>
        </h2>
        {rows.some((r) => r.deck.kind === "custom") ? (
          group("custom", "", "")
        ) : (
          <p class="nota">Non hai ancora mazzi tuoi. Crea un mazzo e aggiungi parole che ci sono già o che scrivi tu.</p>
        )}
        <div class="azioni-gruppo">
          <button type="button" onClick={() => setEditing("new")}>
            Nuovo mazzo
          </button>
        </div>
      </section>
      <p class="nota piccola">
        Di base sono attivi i mazzi HSK. Quelli per frequenza si accendono qui quando vuoi studiare le parole più comuni.
      </p>
    </div>
  );
}
