/** Fonti e licenze: elenco con le attribuzioni richieste dalle licenze. */
import { useEffect, useState } from "preact/hooks";
import { EXTRA_SOURCES, FONTS, SOFTWARE, type Attribution } from "../data/fonti";
import { loadSources, type SourceInfo } from "../data/load";

function Voce({ a }: { a: Attribution | SourceInfo }) {
  const note = "note" in a ? a.note : undefined;
  const file = "licenseFile" in a ? a.licenseFile : undefined;
  const authors = "authors" in a ? a.authors : undefined;
  return (
    <li>
      <div>
        <strong>{a.name}</strong> <span class="nota">· {a.license}</span>
        {"version" in a && a.version && <span class="nota"> · versione {a.version.slice(0, 10)}</span>}
      </div>
      <div class="piccola">
        <a href={a.url} target="_blank" rel="noreferrer">
          {a.url.replace(/^https?:\/\//, "")}
        </a>
        {file && (
          <>
            {" · "}
            <a href={`${import.meta.env.BASE_URL}${file}`} target="_blank" rel="noreferrer">
              testo della licenza
            </a>
          </>
        )}
      </div>
      {note && <div class="nota piccola">{note}</div>}
      {authors && authors.length > 0 && (
        <details class="autori">
          <summary>Autori delle frasi e delle registrazioni ({authors.length.toLocaleString("it-IT")})</summary>
          <p class="nota piccola">{authors.join(", ")}</p>
        </details>
      )}
    </li>
  );
}

export function Fonti() {
  const [sources, setSources] = useState<SourceInfo[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    loadSources().then(setSources, () => setError(true));
  }, []);

  return (
    <section>
      <h2>Fonti e licenze</h2>
      <p class="nota">
        Hanzi non esisterebbe senza il lavoro di tante persone. Qui trovi da dove vengono i dati e con quale licenza si
        possono usare. Le parole, le traduzioni inglesi e le frequenze sono condivise con licenza CC BY-SA: se riusi i
        dati di questa app, devi citarne le fonti e mantenere la stessa licenza.
      </p>

      <h3>Dati: parole, frasi, frequenze</h3>
      {error && <p class="errore">Non riesco a leggere l&apos;elenco delle fonti.</p>}
      {!sources && !error && <p class="nota">Carico l&apos;elenco…</p>}
      {sources && (
        <ul class="fonti">
          {sources.map((s) => (
            <Voce key={s.name} a={s} />
          ))}
        </ul>
      )}

      <h3>Tratti dei caratteri</h3>
      <ul class="fonti">
        {EXTRA_SOURCES.map((s) => (
          <Voce key={s.name} a={s} />
        ))}
      </ul>

      <h3>Caratteri tipografici</h3>
      <ul class="fonti">
        {FONTS.map((s) => (
          <Voce key={s.name} a={s} />
        ))}
      </ul>

      <h3>Programmi</h3>
      <ul class="fonti">
        {SOFTWARE.map((s) => (
          <Voce key={s.name} a={s} />
        ))}
      </ul>
      <p class="nota piccola">Il codice di Hanzi è con licenza MIT.</p>
    </section>
  );
}
