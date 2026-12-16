"""Passo 0: scarica le fonti in sources/ e ne registra versione e data.

Uso:  python pipeline/scarica.py            (scarica solo quello che manca)
      python pipeline/scarica.py --forza    (riscarica tutto)
"""
import argparse
import datetime as dt
import hashlib
import json
import sys
import urllib.request

from comune import SOURCES

# Lista HSK: fissata a un commit preciso, così la pipeline dà sempre lo stesso risultato.
BEZLANT_COMMIT = "19419bb16954930487a5a41ac8d36ac1ea953ac7"
URANBEK_COMMIT = "6859875bf3ba3b7209dee3b23171f893f7493776"
RAW = "https://raw.githubusercontent.com"
TATOEBA = "https://downloads.tatoeba.org/exports"

FONTI = {
    "hsk-bezlant.json": {
        "url": f"{RAW}/bezlant/hsk-3-vocabulary/{BEZLANT_COMMIT}/hsk-3.0-vocabulary.json",
        "nome": "bezlant/hsk-3-vocabulary (HSK 3.0, revisione 2026)",
        "licenza": "CC BY-SA 4.0",
        "versione": BEZLANT_COMMIT,
    },
    "hsk-uranbek.json": {
        "url": f"{RAW}/uranbekanarbaev/hsk-3.0-vocabulary-dataset/{URANBEK_COMMIT}/data/hsk-3.0-all.json",
        "nome": "uranbekanarbaev/hsk-3.0-vocabulary-dataset (solo categoria grammaticale)",
        "licenza": "contenuto del sillabo ufficiale CLEC; lavoro del repository CC BY 4.0",
        "versione": URANBEK_COMMIT,
    },
    "cedict.txt.gz": {
        "url": "https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz",
        "nome": "CC-CEDICT",
        "licenza": "CC BY-SA 4.0",
    },
    "tatoeba-cmn.tsv.bz2": {
        "url": f"{TATOEBA}/per_language/cmn/cmn_sentences_detailed.tsv.bz2",
        "nome": "Tatoeba, frasi in cinese",
        "licenza": "CC BY 2.0 FR",
    },
    "tatoeba-ita.tsv.bz2": {
        "url": f"{TATOEBA}/per_language/ita/ita_sentences_detailed.tsv.bz2",
        "nome": "Tatoeba, frasi in italiano",
        "licenza": "CC BY 2.0 FR",
    },
    "tatoeba-eng.tsv.bz2": {
        "url": f"{TATOEBA}/per_language/eng/eng_sentences_detailed.tsv.bz2",
        "nome": "Tatoeba, frasi in inglese",
        "licenza": "CC BY 2.0 FR",
    },
    "tatoeba-cmn-ita.tsv.bz2": {
        "url": f"{TATOEBA}/per_language/cmn/cmn-ita_links.tsv.bz2",
        "nome": "Tatoeba, collegamenti cinese-italiano",
        "licenza": "CC BY 2.0 FR",
    },
    "tatoeba-cmn-eng.tsv.bz2": {
        "url": f"{TATOEBA}/per_language/cmn/cmn-eng_links.tsv.bz2",
        "nome": "Tatoeba, collegamenti cinese-inglese",
        "licenza": "CC BY 2.0 FR",
    },
    "tatoeba-audio.tar.bz2": {
        "url": f"{TATOEBA}/sentences_with_audio.tar.bz2",
        "nome": "Tatoeba, elenco delle frasi con audio (autore e licenza)",
        "licenza": "licenza indicata per ogni registrazione",
    },
    # Dump di Wiktionary (cinese) di kaikki.org: 1,2 GB. Serve solo per rifare
    # pipeline/dati/wiktionary-ipa.json; si scarica con --kaikki.
    "kaikki-chinese.jsonl": {
        "url": "https://kaikki.org/dictionary/Chinese/kaikki.org-dictionary-Chinese.jsonl",
        "nome": "Wiktionary (cinese), dump di kaikki.org",
        "licenza": "CC BY-SA 4.0",
        "opzionale": True,
    },
    "hanzi-writer-data.tgz": {
        "url": "https://registry.npmjs.org/hanzi-writer-data/-/hanzi-writer-data-2.0.1.tgz",
        "nome": "hanzi-writer-data 2.0.1 (numero di tratti)",
        "licenza": "Arphic Public License",
        "versione": "2.0.1",
    },
}


def scarica(url: str, dest) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "hanzi-pipeline"})
    h = hashlib.sha256()
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
        while chunk := r.read(1 << 20):
            f.write(chunk)
            h.update(chunk)
    tmp.replace(dest)
    return h.hexdigest()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--forza", action="store_true", help="riscarica anche i file presenti")
    ap.add_argument("--kaikki", action="store_true", help="scarica anche il dump di Wiktionary (1,2 GB)")
    args = ap.parse_args()

    SOURCES.mkdir(exist_ok=True)
    reg_path = SOURCES / "VERSIONI.json"
    registro = json.loads(reg_path.read_text()) if reg_path.exists() else {}

    for nome, info in FONTI.items():
        if info.get("opzionale") and not args.kaikki:
            continue
        dest = SOURCES / nome
        if dest.exists() and not args.forza and nome in registro:
            print(f"  già presente: {nome}")
            continue
        print(f"  scarico {nome} …", flush=True)
        sha = scarica(info["url"], dest)
        registro[nome] = {
            **{k: v for k, v in info.items() if k != "opzionale"},
            "scaricato": dt.date.today().isoformat(),
            "byte": dest.stat().st_size,
            "sha256": sha,
        }
    reg_path.write_text(json.dumps(registro, ensure_ascii=False, indent=2) + "\n")
    print("Fatto. Versioni in sources/VERSIONI.json")


if __name__ == "__main__":
    sys.exit(main())
