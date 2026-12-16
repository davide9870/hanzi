"""Passo 8: unisce tutto, controlla la coerenza e scrive i JSON finali in public/data/.

- words.json:     una scheda per parola
- sentences.json: le frasi d'esempio
- sources.json:   fonti e licenze, con gli autori Tatoeba usati
Produce anche report/riepilogo.md. Si ferma con un errore se trova incoerenze.
"""
import datetime as dt
import sys
from collections import Counter

from comune import BUILD, DATA, PIPELINE, SOURCES, leggi_json, scrivi_json, scrivi_report
from ipa import aggiungi_ipa
from pinyin import parse_numeri, unisci_accenti

TRADUZIONI = PIPELINE / "traduzioni"


def carica_traduzioni(prefisso: str) -> dict:
    """Legge traduzioni/<prefisso>_*.json: {id: testo italiano}."""
    out = {}
    for f in sorted(TRADUZIONI.glob(f"{prefisso}_*.json")):
        out.update(leggi_json(f))
    return out


def registro_id(parole: list[dict]) -> list[str]:
    """Gli id già usati non devono sparire: il registro cresce solo per aggiunta."""
    p = PIPELINE / "ids.json"
    vecchi = leggi_json(p) if p.exists() else []
    nuovi = [w["id"] for w in parole]
    persi = set(vecchi) - set(nuovi)
    tutti = vecchi + [i for i in nuovi if i not in set(vecchi)]
    scrivi_json(p, tutti, compatto=False)
    return sorted(persi)


def main():
    lessico = leggi_json(BUILD / "lessico.json")
    frasi = leggi_json(BUILD / "frasi.json")
    mazzi = leggi_json(DATA / "decks.json")["decks"]
    it_parole = carica_traduzioni("parole")
    it_frasi = carica_traduzioni("frasi")
    errori = []

    # Livello HSK finale: per 7–9 vale il mazzo (7, 8 o 9).
    livello = {}
    for m in mazzi:
        if m["kind"] == "hsk":
            for w in m["words"]:
                livello[w] = int(m["id"][3:])

    parole = []
    for p in lessico:
        w = dict(p)
        w["hsk"] = livello.get(p["id"])
        w["it"] = it_parole.get(p["id"])
        w["it_status"] = "machine" if w["it"] else None
        w["sentences"] = frasi["per_parola"].get(p["id"], [])
        parole.append(w)

    frasi_out = []
    for f in frasi["frasi"]:
        g = dict(f)
        if not g["it"] and f["id"] in it_frasi:
            g["it"], g["it_status"] = it_frasi[f["id"]], "machine"
        if "audio_id" in g:
            g["audio"] = f"audio/{g['audio_id']}.mp3"
        frasi_out.append(g)

    # Controlli
    ids = [w["id"] for w in parole]
    for i, n in Counter(ids).items():
        if n > 1:
            errori.append(f"id ripetuto: {i}")
    insieme = set(ids)
    for m in mazzi:
        for w in m["words"]:
            if w not in insieme:
                errori.append(f"il mazzo {m['id']} cita una parola assente: {w}")
    id_frasi = {f["id"] for f in frasi_out}
    for w in parole:
        sill = parse_numeri(w["pinyin_num"])
        if len(sill) != len(w["simp"]) or len(w["tones"]) != len(w["simp"]):
            errori.append(f"{w['id']}: sillabe e caratteri non corrispondono")
        if unisci_accenti(sill) != w["pinyin"]:
            errori.append(f"{w['id']}: pinyin incoerente")
        if [t for _, t in sill] != w["tones"]:
            errori.append(f"{w['id']}: toni incoerenti")
        for s in w["sentences"]:
            if s not in id_frasi:
                errori.append(f"{w['id']}: frase assente {s}")
    riepilogo_ipa = aggiungi_ipa(parole, frasi_out)
    persi = registro_id(parole)
    errori += [f"id sparito rispetto al registro: {i}" for i in persi]

    oggi = dt.date.today().isoformat()
    scrivi_json(DATA / "words.json", {"version": oggi, "words": parole}, compatto=True)
    scrivi_json(DATA / "sentences.json", {"version": oggi, "sentences": frasi_out}, compatto=True)

    versioni = leggi_json(SOURCES / "VERSIONI.json")
    autori_frasi = sorted({f["author"] for f in frasi_out} | {f["it_author"] for f in frasi_out if f.get("it_author")}
                          | {f["en_author"] for f in frasi_out if f.get("en_author")})
    autori_audio = sorted({(f["audio_author"], f["audio_license"]) for f in frasi_out if "audio_author" in f})
    fonti = [
        {"name": "HSK 3.0 vocabulary (revisione 2026), bezlant/hsk-3-vocabulary", "license": "CC BY-SA 4.0",
         "url": "https://github.com/bezlant/hsk-3-vocabulary", "version": versioni["hsk-bezlant.json"]["versione"]},
        {"name": "Categorie grammaticali del sillabo HSK 3.0, uranbekanarbaev/hsk-3.0-vocabulary-dataset",
         "license": "contenuto del sillabo ufficiale (CLEC)",
         "url": "https://github.com/uranbekanarbaev/hsk-3.0-vocabulary-dataset",
         "version": versioni["hsk-uranbek.json"]["versione"]},
        {"name": "CC-CEDICT", "license": "CC BY-SA 4.0", "url": "https://cc-cedict.org/",
         "version": versioni["cedict.txt.gz"]["scaricato"]},
        {"name": "wordfreq (Robyn Speer)", "license": "CC BY-SA 4.0 (dati), Apache 2.0 (codice)",
         "url": "https://github.com/rspeer/wordfreq", "version": "3.1.1"},
        {"name": "Tatoeba", "license": "CC BY 2.0 FR", "url": "https://tatoeba.org",
         "version": versioni["tatoeba-cmn.tsv.bz2"]["scaricato"], "authors": autori_frasi},
        {"name": "Tatoeba, registrazioni audio", "license": "per registrazione",
         "url": "https://tatoeba.org", "authors": [{"user": u, "license": l} for u, l in autori_audio]},
        {"name": "Wiktionary (IPA del mandarino), tramite il dump di kaikki.org", "license": "CC BY-SA 4.0",
         "url": "https://kaikki.org/dictionary/Chinese/",
         "version": versioni.get("kaikki-chinese.jsonl", {}).get("scaricato", "2026-10-30")},
        {"name": "hanzi-writer-data (Make Me a Hanzi)", "license": "Arphic Public License",
         "url": "https://github.com/chanind/hanzi-writer-data", "version": "2.0.1"},
    ]
    scrivi_json(DATA / "sources.json", {"version": oggi, "sources": fonti})

    senza_it = sum(1 for w in parole if not w["it"])
    righe = ["# Riepilogo dei dati", "", f"Versione: {oggi}", "",
             f"- Parole: {len(parole)}", f"- Frasi: {len(frasi_out)}",
             f"- Mazzi: {len(mazzi)}",
             f"- Parole senza traduzione italiana: {senza_it}",
             f"- Frasi senza italiano: {sum(1 for f in frasi_out if not f['it'])}",
             f"- Frasi con audio: {sum(1 for f in frasi_out if 'audio' in f)}", "",
             "| Mazzo | Parole |", "|---|---|"]
    righe += [f"| {m['name']} | {len(m['words'])} |" for m in mazzi]
    righe += ["", f"## Errori ({len(errori)})", ""] + [f"- {e}" for e in errori[:200]]
    scrivi_report("riepilogo.md", "\n".join(righe) + "\n")
    print(f"words.json {len(parole)}, sentences.json {len(frasi_out)}, errori {len(errori)}")
    if errori:
        print("\n".join(errori[:20]))
        sys.exit(1)


if __name__ == "__main__":
    main()
