# Hanzi

Flashcard di cinese per Mac: caratteri, pinyin e toni, con ripetizione dilazionata (FSRS).
Codice con licenza MIT; i dati generati hanno le licenze delle loro fonti (CC BY-SA, CC BY).

> Lavori in corso. Questo file verrà completato alla fine del progetto.

## Provare l'interfaccia nel browser

Serve solo [Node.js](https://nodejs.org) (versione 22 o più recente).

```bash
npm install      # la prima volta: scarica le librerie in node_modules/
npm run dev      # avvia l'interfaccia su http://localhost:1420
```

Apri <http://localhost:1420> nel browser. Ogni modifica ai file in `src/` si vede subito.
Per fermare il server: `Ctrl+C` nel terminale.

## Test

```bash
npm test             # test della logica (correzione del pinyin, …)
npm run typecheck    # controllo dei tipi TypeScript
```

## Hanzi.app e .dmg

L'app si compila sui server di GitHub (workflow `.github/workflows/mac.yml`), così non servono
Xcode e Rust sul Mac. Ogni push che tocca l'app avvia la compilazione; si può anche avviare a mano
da **Actions › Mac › Run workflow**. Alla fine, nella pagina dell'esecuzione, sotto **Artifacts**,
c'è `Hanzi-mac` con il `.dmg` e `Hanzi.app.zip`.

L'app non è firmata con un account sviluppatore Apple. La prima volta macOS la blocca:

1. Apri il `.dmg` e trascina Hanzi in Applicazioni.
2. Fai doppio clic su Hanzi: macOS dice che non può verificarla. Premi **Fine**.
3. Apri **Impostazioni di Sistema › Privacy e sicurezza**, scorri in basso e premi **Apri comunque**
   accanto al messaggio su Hanzi, poi conferma con la password.

Se macOS dice invece che l'app "è danneggiata", nel Terminale:

```bash
xattr -dr com.apple.quarantine /Applications/Hanzi.app
```

## Struttura

```
pipeline/      script Python che costruiscono i dati
public/data/   JSON generati, inclusi nell'app
src/           interfaccia (Preact + TypeScript)
  lib/         logica pura, con i test in tests/
  components/  componenti grafici (segno del tono, griglia 米字格, …)
  platform/    livello di adattamento: browser, Tauri (e più avanti Android)
src-tauri/     parte nativa di Tauri (finestra, permessi, icona)
design/        bozze e sorgente dell'icona
tests/         test dell'interfaccia (Vitest)
```

App per Mac di flashcard per imparare il cinese mandarino: parole dell'HSK 3.0 (revisione 2026) e delle parole più frequenti, ripetizione dilazionata (FSRS), esercizi su carattere, pinyin e toni.

## Licenze

- **Codice**: MIT (vedi `LICENSE`).
- **Dati** in `public/data/`: CC BY-SA 4.0, perché derivano da fonti CC BY-SA (CC-CEDICT, wordfreq, lista HSK di bezlant). Le frasi di Tatoeba sono CC BY 2.0 FR; gli audio hanno la licenza indicata per ciascuno. L'elenco completo delle fonti è in `public/data/sources.json`.

## Pipeline dei dati

Vedi [`pipeline/README.md`](pipeline/README.md).

## Schermata Studia e primo esercizio (fase 2, parte 1)

- `npm run dev` apre l'app nel browser; la schermata **Studia** legge i dati veri di `public/data`.
- **Riconosci il pinyin**: si vede il carattere, si scrive il pinyin (numeri o accenti), si preme Invio. Sul retro compaiono esito, significato (italiano, o inglese dove manca), esempi e i quattro voti. Tasti: Invio verifica, Spazio "non lo so", 1–4 voto, R ascolta.
- L'audio usa la voce cinese di sistema (`speechSynthesis`, zh-CN).
- **Provvisorio**: i progressi stanno solo in memoria (`src/store/progress.ts`) e gli intervalli dei voti sono finti. Si sostituiscono quando si sceglie l'archivio (IndexedDB o SQLite) e si collega ts-fsrs.
- Pronuncia (Registra/Riascoltati) e Ordine dei tratti sono segnaposto disattivati.

## Scrivi il carattere (fase 3, parte 2)

Esercizio «pinyin + italiano → carattere», con tre modi (l'app ricorda l'ultimo):

- **Disegna**: quiz tratto per tratto con Hanzi Writer. I dati dei tratti stanno in `public/data/strokes/`
  (solo i caratteri che servono; si rigenerano con `node scripts/copia-tratti.mjs` dopo aver aggiornato le parole).
- **Scegli tra simili**: sei parole; le sbagliate hanno caratteri simili per forma o componenti. L'elenco dei simili
  (`public/data/simili.json`) si rigenera con `python pipeline/simili.py` (usa la scomposizione di Make Me a Hanzi).
- **Tastiera cinese**: si scrive con la tastiera cinese del sistema.

Voto proposto: senza aiuti → Bene; suggerimenti o tratti sbagliati → Difficile; soluzione mostrata o scelta sbagliata → Di nuovo.
Le risposte si salvano come eventi con carta `write` (campo `write`: `clean`, `helped`, `failed`).
La logica sta in `src/lib/scrivi.ts` (test in `tests/scrivi.test.ts`).
