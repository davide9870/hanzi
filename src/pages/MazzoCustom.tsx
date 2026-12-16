/** Editor di un mazzo creato a mano: nome, parole, ricerca tra quelle esistenti e nuove parole. */
import { useMemo, useState } from "preact/hooks";
import { Pinyin } from "../components/Pinyin";
import type { Dataset, Word } from "../data/types";
import { checkCustomWord, searchWords, type CustomWordInput } from "../lib/custom";
import { meaning } from "../lib/queue";
import { MAX_COMMENT } from "../store/events";
import type { EventStore } from "../store/progress";

interface Props {
  data: Dataset;
  store: EventStore;
  /** Id del mazzo da modificare; null = mazzo nuovo. */
  deckId: string | null;
  /** Dopo ogni modifica salvata (le parole nuove si salvano subito, il mazzo con "Salva"). */
  onChange: () => void;
  /** Esce dall'editor. `savedId` è l'id del mazzo se è stato salvato o creato. */
  onClose: (savedId?: string) => void;
}

const EMPTY: CustomWordInput = { simp: "", pinyin: "", it: "", en: "" };

function WordLine({ w, extra }: { w: Word; extra?: preact.ComponentChildren }) {
  const m = meaning(w);
  return (
    <div class="riga-parola">
      <span class="hanzi riga-parola__hanzi" lang="zh-CN">
        {w.simp}
      </span>
      <span class="riga-parola__testo">
        <Pinyin reading={w.pinyin_num} size={16} marks={false} />
        <span class="nota">{m.text}</span>
      </span>
      <span class="riga-parola__azioni">{extra}</span>
    </div>
  );
}

export function MazzoCustom({ data, store, deckId, onChange, onClose }: Props) {
  const existing = deckId ? store.customDecks().find((d) => d.id === deckId) : undefined;
  const [name, setName] = useState(existing?.name ?? "");
  const [words, setWords] = useState<string[]>(existing?.words.filter((id) => data.words.has(id)) ?? []);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<CustomWordInput>(EMPTY);
  /** Commento personale della parola in scrittura (si salva insieme alla parola). */
  const [comment, setComment] = useState("");
  /** Parola custom in modifica (null = se ne sta scrivendo una nuova). */
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [confirm, setConfirm] = useState<"deck" | "word" | null>(null);

  const results = useMemo(() => searchWords(data.words.values(), query), [query, data]);
  const check = checkCustomWord(form);
  const inDeck = new Set(words);
  const nameOk = name.trim().length > 0;

  const set = (k: keyof CustomWordInput) => (e: Event) => setForm({ ...form, [k]: (e.currentTarget as HTMLInputElement).value });

  function save() {
    if (!nameOk) return;
    const id = store.saveDeck({ id: deckId ?? undefined, name, words });
    onChange();
    onClose(id);
  }

  function remove() {
    if (deckId) store.deleteDeck(deckId);
    onChange();
    onClose();
  }

  function saveWord() {
    if (!check.ok) return;
    const id = store.saveCustomWord({ id: editing ?? undefined, ...form });
    store.setComment(id, comment);
    onChange(); // data.words ha già la parola aggiornata dopo onChange
    if (!inDeck.has(id)) setWords([...words, id]);
    setForm(EMPTY);
    setComment("");
    setEditing(null);
    setShowForm(false);
  }

  function editWord(w: Word) {
    const cw = store.customWords().find((x) => x.id === w.id);
    if (!cw) return;
    setForm({ simp: cw.simp, pinyin: cw.pinyin, it: cw.it, en: cw.en });
    setComment(store.comment(cw.id));
    setEditing(w.id);
    setShowForm(true);
    setConfirm(null);
  }

  function removeWord() {
    if (!editing) return;
    store.deleteCustomWord(editing);
    setWords(words.filter((id) => id !== editing));
    onChange();
    setForm(EMPTY);
    setComment("");
    setEditing(null);
    setShowForm(false);
    setConfirm(null);
  }

  const valid = check.syllables.length > 0 && check.syllables.every((s) => s.valid);
  const numbered = check.syllables.map((s) => s.syllable.syl.replace("ü", "u:") + s.syllable.tone).join(" ");

  return (
    <div class="page">
      <h1>{deckId ? "Modifica mazzo" : "Nuovo mazzo"}</h1>
      <p class="nota">
        Una parola ha un solo progresso, anche se sta in più mazzi: se la studi in un mazzo, risulta studiata in tutti.
      </p>

      <label class="campo">
        Nome del mazzo
        <input type="text" value={name} placeholder="Per esempio: Viaggio a Pechino" maxLength={80} onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
      </label>

      <h2>Parole nel mazzo ({words.length})</h2>
      {words.length === 0 && <p class="nota">Ancora nessuna parola. Cercane una qui sotto o scrivine una nuova.</p>}
      <div class="elenco-parole">
        {words.map((id) => {
          const w = data.words.get(id);
          if (!w) return null;
          return (
            <WordLine
              key={id}
              w={w}
              extra={
                <>
                  {w.custom && (
                    <button type="button" class="link" onClick={() => editWord(w)}>
                      Modifica
                    </button>
                  )}
                  <button type="button" class="link" onClick={() => setWords(words.filter((x) => x !== id))} aria-label={`Togli ${w.simp} dal mazzo`}>
                    Togli
                  </button>
                </>
              }
            />
          );
        })}
      </div>

      <h2>Aggiungi una parola che c&apos;è già</h2>
      <label class="campo">
        Cerca per carattere, pinyin o significato
        <input type="search" value={query} placeholder="你好, nihao, ciao…" onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)} />
      </label>
      {query.trim() && results.length === 0 && <p class="nota">Nessuna parola trovata. Puoi scriverla qui sotto.</p>}
      <div class="elenco-parole">
        {results.map((w) => (
          <WordLine
            key={w.id}
            w={w}
            extra={
              inDeck.has(w.id) ? (
                <span class="nota">già nel mazzo</span>
              ) : (
                <button type="button" onClick={() => setWords([...words, w.id])}>
                  Aggiungi
                </button>
              )
            }
          />
        ))}
      </div>

      <h2>{editing ? "Modifica la parola" : "Scrivi una parola nuova"}</h2>
      {!showForm ? (
        <button type="button" onClick={() => setShowForm(true)}>
          Scrivi una parola nuova
        </button>
      ) : (
        <div class="modulo">
          <div class="campi">
            <label>
              Carattere o caratteri
              <input class="hanzi" lang="zh-CN" type="text" value={form.simp} placeholder="你好" onInput={set("simp")} />
            </label>
            <label>
              Pinyin (con numeri o accenti)
              <input type="text" value={form.pinyin} placeholder="ni3 hao3" onInput={set("pinyin")} autocapitalize="off" spellcheck={false} />
            </label>
          </div>
          <div class="campi">
            <label>
              Significato in italiano
              <input type="text" value={form.it} placeholder="ciao" onInput={set("it")} />
            </label>
            <label>
              In inglese (facoltativo)
              <input type="text" value={form.en} placeholder="hello" onInput={set("en")} />
            </label>
          </div>
          <label class="campo campo--largo">
            Commento (facoltativo, solo tuo)
            <textarea
              rows={2}
              value={comment}
              maxLength={MAX_COMMENT}
              placeholder="Un trucco per ricordarla, dove l'hai sentita…"
              onInput={(e) => setComment((e.currentTarget as HTMLTextAreaElement).value)}
            />
          </label>
          {valid && (
            <div class="anteprima-pinyin" aria-label="Anteprima del pinyin">
              <Pinyin reading={numbered} size={26} />
              <ul class="nota">
                {check.syllables.map((s, i) => (
                  <li key={i}>
                    {check.chars[i] ?? "?"} → {s.text}: {s.syllable.tone === 5 ? "tono neutro" : `${s.syllable.tone}° tono`}
                    {s.explicit ? "" : " (non scritto)"}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(form.simp || form.pinyin) && check.errors.map((e) => <p class="errore" key={e}>{e}</p>)}
          {check.ok && check.warnings.map((w) => <p class="nota avviso" key={w}>{w}</p>)}
          <div class="azioni-gruppo">
            <button type="button" class="primario" disabled={!check.ok} onClick={saveWord}>
              {editing ? "Salva la parola" : "Aggiungi al mazzo"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditing(null);
                setForm(EMPTY);
                setComment("");
    setComment("");
                setConfirm(null);
              }}
            >
              Annulla
            </button>
            {editing &&
              (confirm === "word" ? (
                <button type="button" class="pericolo" onClick={removeWord}>
                  Sicuro? Elimina da tutti i mazzi
                </button>
              ) : (
                <button type="button" onClick={() => setConfirm("word")}>
                  Elimina la parola
                </button>
              ))}
          </div>
          {editing && <p class="nota piccola">La modifica vale in tutti i mazzi che contengono questa parola. Il progresso resta.</p>}
        </div>
      )}

      <div class="azioni-gruppo azioni-fine">
        <button type="button" class="primario" disabled={!nameOk} onClick={save}>
          {deckId ? "Salva il mazzo" : "Crea il mazzo"}
        </button>
        <button type="button" onClick={() => onClose()}>
          Annulla
        </button>
        {deckId &&
          (confirm === "deck" ? (
            <button type="button" class="pericolo" onClick={remove}>
              Sicuro? Elimina il mazzo
            </button>
          ) : (
            <button type="button" onClick={() => setConfirm("deck")}>
              Elimina il mazzo
            </button>
          ))}
      </div>
      {!nameOk && <p class="nota piccola">Dai un nome al mazzo per salvarlo.</p>}
    </div>
  );
}
