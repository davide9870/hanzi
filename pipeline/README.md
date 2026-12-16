# Pipeline dei dati

Script Python che costruiscono i file in `public/data/` (parole, frasi, mazzi, fonti).
I JSON prodotti sono già in git: per usare l'app non serve lanciare niente.

## Preparare l'ambiente (una volta sola)

```bash
cd hanzi/pipeline
python3 -m venv .venv            # crea l'ambiente virtuale nella cartella .venv
source .venv/bin/activate        # lo attiva in questo terminale (il prompt mostra "(.venv)")
pip install -r requirements.txt  # installa le librerie
```

L'ambiente virtuale è una cartella con un Python e delle librerie solo per questo progetto,
così non tocca il Python del sistema. Con `deactivate` torni al Python normale.

## Lanciare la pipeline

Dalla cartella `pipeline/`, con l'ambiente attivo, in quest'ordine:

| # | Comando | Cosa fa | Produce |
|---|---|---|---|
| 0 | `python scarica.py` | scarica le fonti (circa 80 MB) | `sources/` |
| 1 | `python hsk.py` | lista HSK 2026, categoria grammaticale, letture alternative | `build/hsk.json`, `report/hsk.md` |
| 2 | `python frequenza.py` | classifica wordfreq filtrata su CC-CEDICT | `build/frequenza.json`, `report/frequenza.md` |
| 3 | `python lessico.py` | pinyin, toni, caratteri e tratti di ogni parola | `build/lessico.json`, `report/letture.md` |
| 4 | `python mazzi.py` | mazzi HSK 1–9 e di frequenza | `public/data/decks.json` |
| 5 | `python frasi.py` | frasi d'esempio da Tatoeba | `build/frasi.json`, `report/frasi.md` |
| 9 | `python wiktionary.py estrai` | (solo se serve rifare l'IPA; prima `scarica.py --kaikki`, 1,2 GB) IPA da Wiktionary per le nostre parole | `pipeline/dati/wiktionary-ipa.json` |
| 8 | `python componi.py` | unisce tutto, controlla la coerenza | `public/data/*.json`, `report/riepilogo.md` |

Le traduzioni italiane stanno in `traduzioni/parole_NNN.json` e `traduzioni/frasi_NNN.json`
(`{"id": "testo"}`) e vengono lette da `componi.py`. Per ora sono tradotte le parole HSK 1–3 e
tutte le loro frasi d'esempio. Dove manca l'italiano, `it` e `it_status` valgono `null` e l'app
mostra l'inglese (`en`). Valori di `it_status`: `tatoeba` (traduzione umana di Tatoeba),
`machine` (tradotta da Claude), `edited` (corretta nell'app).

`ids.json` è il registro degli id delle parole: cresce solo per aggiunta, e `componi.py`
si ferma con un errore se un id già usato sparisce (i progressi di studio dipendono dagli id).

## Test

```bash
python -m pytest tests
```
