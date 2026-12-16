/** Vista Mazzi: si attivano e si disattivano i mazzi che entrano nella coda di oggi. */
import { isDeckActive, type DeckRow } from "../lib/queue";
import type { EventStore } from "../store/progress";

interface MazziProps {
  rows: DeckRow[];
  store: EventStore;
  /** Chiamata dopo ogni modifica, per ricalcolare la coda. */
  onChange: () => void;
}

const n = (v: number) => v.toLocaleString("it-IT");

function pct(r: DeckRow) {
  return r.total ? Math.round((r.started / r.total) * 100) : 0;
}

export function Mazzi({ rows, store, onChange }: MazziProps) {
  async function toggle(id: string, on: boolean) {
    // La scelta esplicita parte dai mazzi attivi adesso, così non cambia gli altri.
    const current = rows.filter((r) => isDeckActive(r.deck, store.settings)).map((r) => r.deck.id);
    const next = on ? [...new Set([...current, id])] : current.filter((d) => d !== id);
    await store.setSetting("activeDecks", rows.map((r) => r.deck.id).filter((d) => next.includes(d)));
    onChange();
  }

  async function setAll(kind: "hsk" | "freq", on: boolean) {
    const current = new Set(rows.filter((r) => isDeckActive(r.deck, store.settings)).map((r) => r.deck.id));
    for (const r of rows) if (r.deck.kind === kind) (on ? current.add(r.deck.id) : current.delete(r.deck.id));
    await store.setSetting("activeDecks", rows.map((r) => r.deck.id).filter((d) => current.has(d)));
    onChange();
  }

  const group = (kind: "hsk" | "freq", titolo: string, nota: string) => {
    const list = rows.filter((r) => r.deck.kind === kind);
    return (
      <section>
        <h2 class="titolo-riga">
          {titolo} <span class="nota">{nota}</span>
        </h2>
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
              <th colSpan={2}>Iniziate</th>
              <th class="r">Attivo</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.deck.id} class={r.active ? "" : "spento"}>
                <th scope="row">{r.deck.name}</th>
                <td class="r num">{n(r.total)}</td>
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
      <h1>Mazzi</h1>
      <p class="nota">
        Le parole dei mazzi attivi entrano nella coda di oggi. Il progresso è della parola, non del mazzo: una parola che sta
        in più mazzi si studia una volta sola.
      </p>
      {group("hsk", "HSK 3.0", "lista 2026, parole nuove per livello")}
      {group("freq", "Per frequenza", "da wordfreq, 500 parole per mazzo")}
      <p class="nota piccola">
        Di base sono attivi i mazzi HSK. Quelli per frequenza si accendono qui quando vuoi studiare le parole più comuni.
      </p>
    </div>
  );
}
