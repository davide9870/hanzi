# Hanzi

App per Mac di flashcard per imparare il cinese: associare carattere e pinyin (e viceversa), con i
toni, e ripetizione dilazionata vera (FSRS). Funziona tutta in locale, senza internet.
Codice con licenza MIT; i dati generati hanno le licenze delle loro fonti (CC BY-SA, CC BY),
elencate nella pagina **Dati › Fonti e licenze** dell'app.

## Cosa c'è e cosa manca

- Fatto: parole HSK 3.0 (mazzi 1–9) e mazzi di frequenza, schermata Studia, esercizi
  **Riconosci il pinyin** e **Scrivi il carattere** (disegna, scegli tra simili, tastiera cinese),
  FSRS, Statistiche, Dati e sincronizzazione (backup), Mazzi, mazzi personalizzati.
- Non ancora fatto: la **fase 4, Pronuncia** (registrazione della voce, pentagramma dei toni,
  riconoscimento vocale). Il tasto "P" e la sezione Pronuncia sul retro sono segnaposto.
- Traduzioni italiane: fatte solo per HSK 1–3 (parole e frasi); per il resto l'app mostra l'inglese.
- Android e sincronizzazione tra dispositivi: rimandati (il formato a eventi è già pronto).

## Provare l'interfaccia nel browser

Serve solo [Node.js](https://nodejs.org) (versione 22 o più recente).

```bash
npm install      # la prima volta: scarica le librerie in node_modules/
npm run dev      # avvia l'interfaccia su http://localhost:1420
```

Apri <http://localhost:1420>. Ogni modifica ai file in `src/` si vede subito. Per fermare il
server: `Ctrl+C`. Nel browser i progressi stanno in IndexedDB del browser (non in quella dell'app).

## Test

```bash
npm test             # test della logica (pinyin, FSRS, archivio, backup, statistiche…)
npm run typecheck    # controllo dei tipi TypeScript
```

## Creare Hanzi.app e il .dmg

### Metodo consigliato: GitHub Actions (non serve installare nulla)

La compilazione avviene sui server di GitHub, il workflow è `.github/workflows/mac.yml`.

1. Su GitHub apri il repository, scheda **Actions**, workflow **Mac**.
2. Premi **Run workflow** (oppure basta un push che tocchi l'app: parte da solo).
3. Aspetta 10–20 minuti. Nella pagina dell'esecuzione, in fondo, sotto **Artifacts**, scarica
   `Hanzi-mac`: contiene il `.dmg` e `Hanzi.app.zip`.

L'app è "universale": funziona sui Mac con processore Apple e su quelli Intel. Il build usa un
Mac Intel di GitHub (`macos-15-intel`) perché quelli con processore Apple spesso sono in coda;
se un giorno servisse, si può tornare a `macos-latest` cambiando una riga.

### Metodo alternativo: sul tuo Mac

Servono gli strumenti a riga di comando di Xcode (`xcode-select --install`), Rust
(<https://rustup.rs>) e Node. Poi:

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm install
npx tauri build --target universal-apple-darwin
```

Il risultato è in `src-tauri/target/universal-apple-darwin/release/bundle/` (cartelle `macos/` e `dmg/`).

## Aprire l'app la prima volta (non firmata)

L'app non è firmata con un account sviluppatore Apple (99 $ l'anno), quindi macOS la blocca:

1. Apri il `.dmg` e trascina Hanzi in **Applicazioni**.
2. Doppio clic su Hanzi: macOS dice che non può verificarla. Premi **Fine**.
3. **Impostazioni di Sistema › Privacy e sicurezza**, scorri in basso, premi **Apri comunque**
   accanto al messaggio su Hanzi e conferma con la password. Dalla volta dopo si apre normalmente.

Se invece dice che l'app "è danneggiata" (succede con lo zip scaricato dal browser), nel Terminale:

```bash
xattr -dr com.apple.quarantine /Applications/Hanzi.app
```

**Cosa cambierebbe firmandola** (e "notarizzandola") con un account Apple Developer: nessun
avviso al primo avvio, né il passaggio da Privacy e sicurezza; servirebbero il certificato
"Developer ID" e le credenziali Apple come segreti di GitHub, e due righe nel workflow.
Per un'app personale non è necessario.

## Aggiornare l'app, senza perdere i progressi

Per ora basta ricompilare e sostituire Hanzi in Applicazioni. I progressi **non stanno dentro
l'app**: sono nella cartella dati di macOS dell'app (`~/Library/WebKit/io.github.davide9870.hanzi`
e `~/Library/Application Support/io.github.davide9870.hanzi`), identificata da
`io.github.davide9870.hanzi`. Finché quell'identificatore (in `src-tauri/tauri.conf.json`) non
cambia, sostituire l'app non cancella niente. Anche i backup automatici stanno fuori dall'app.
Per sicurezza, prima di sostituire fai **Dati › Esporta un backup**.

**Aggiornamento automatico (più avanti).** Tauri ha il plugin `tauri-plugin-updater`: l'app
controlla un file `latest.json` su internet e scarica la versione nuova. Servirebbe: aggiungere il
plugin, generare una coppia di chiavi (`npx tauri signer generate`, è una firma per gli
aggiornamenti, diversa dalla firma Apple), mettere la chiave privata tra i segreti di GitHub e
far pubblicare al workflow un "release" con `latest.json`. Non serve un account a pagamento.
Lo si può aggiungere quando vuoi.

## Fare un backup

Nell'app: **Dati e sincronizzazione**.

- **Esporta un backup** salva un file JSON con tutti i ripassi e le correzioni.
- **Importa un backup** *unisce* il file ai dati che hai già: non sovrascrive niente, quindi puoi
  importare più volte o da un altro dispositivo senza perdere dati.
- **Backup automatico**: una volta al giorno (all'avvio) salva `hanzi-auto-AAAA-MM-GG-HHMM.json`
  nella cartella scelta, tenendo gli ultimi 30. Di base la cartella è quella dei dati dell'app;
  con **Cambia cartella** puoi scegliere per esempio iCloud Drive › Hanzi › Backup.

## Aggiornare i dati (parole, frasi, traduzioni)

I JSON in `public/data/` sono già in git: per usare l'app non serve rifarli. Per rigenerarli
serve Python 3 (vedi [`pipeline/README.md`](pipeline/README.md), con l'ambiente virtuale passo
passo). In breve:

```bash
cd pipeline
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python scarica.py && python hsk.py && python frequenza.py && python lessico.py \
  && python mazzi.py && python frasi.py && python componi.py
```

Per aggiungere traduzioni italiane: scrivi `pipeline/traduzioni/parole_NNN.json` (`{"id": "testo"}`)
e rilancia `python componi.py`. I controlli da fare a mano sono in `report/`. Gli id delle parole
non vanno mai cambiati: i progressi dipendono da loro (`componi.py` si ferma se ne sparisce uno).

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
- **Dati** in `public/data/`: CC BY-SA 4.0, perché derivano da fonti CC BY-SA (CC-CEDICT, wordfreq, lista HSK di bezlant, Wiktionary per l'IPA). Le frasi di Tatoeba sono CC BY 2.0 FR; gli audio hanno la licenza indicata per ciascuno. L'elenco completo delle fonti è in `public/data/sources.json`.

## Pipeline dei dati

**IPA**: per 11.659 parole su 11.822 viene da Wiktionary (dump di kaikki.org, CC BY-SA 4.0), per le altre 163 è calcolata dal pinyin con regole (`ipa_status: "rules"`) e nell'app è in rosso con la scritta "calcolata con regole". Il file piccolo `pipeline/dati/wiktionary-ipa.json` è in git; per rifarlo: `python scarica.py --kaikki && python wiktionary.py estrai && python ipa_dati.py`.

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
