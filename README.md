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

## Dati

I file in `public/data/` (parole, frasi, mazzi, fonti) sono generati dalla pipeline Python in
`pipeline/`: istruzioni in [`pipeline/README.md`](pipeline/README.md). L'elenco delle fonti e delle
licenze è in `public/data/sources.json`.
