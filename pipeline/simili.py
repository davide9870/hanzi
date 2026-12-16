"""Caratteri simili per forma o componenti, per l'esercizio "Scegli tra simili".

Fonte: Make Me a Hanzi (dictionary.txt, scomposizione dei caratteri).
Licenza dei dati: Arphic Public License (font) / LGPL per il resto; vedi sources.json.

Per ogni carattere che compare nelle parole dell'app trova fino a 8 caratteri
(tra quelli dell'app) che hanno componenti in comune o la stessa radice.
Scrive public/data/simili.json: {"东": ["乐", ...], ...}, dal più al meno simile.

Uso:  python pipeline/simili.py
"""
import hashlib
import json
import urllib.request

from comune import DATA, SOURCES, leggi_json, scrivi_json

URL = "https://raw.githubusercontent.com/skishore/makemeahanzi/master/dictionary.txt"
FILE = SOURCES / "makemeahanzi-dictionary.txt"
# Operatori di composizione (⿰⿱…) e tratti troppo comuni per dire "simile".
OPERATORI = set("⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻？")
BANALI = set("一丨丿乛、亅乚丶")
MAX_SIMILI = 8


def scarica() -> str:
    if not FILE.exists():
        SOURCES.mkdir(exist_ok=True)
        with urllib.request.urlopen(URL, timeout=60) as r:
            FILE.write_bytes(r.read())
    testo = FILE.read_text(encoding="utf-8")
    print(f"dictionary.txt: sha256 {hashlib.sha256(testo.encode()).hexdigest()[:16]}…")
    return testo


def componenti(voce: dict) -> tuple[set, str, str]:
    scomp = voce.get("decomposition", "")
    foglie = {c for c in scomp if c not in OPERATORI and c not in BANALI}
    struttura = scomp[0] if scomp and scomp[0] in OPERATORI else ""
    return foglie, voce.get("radical", ""), struttura


def main() -> None:
    parole = leggi_json(DATA / "words.json")
    lista = parole if isinstance(parole, list) else parole.get("words", list(parole.values()))
    usati = sorted({c for p in lista for c in p["simp"]})
    dizionario = {}
    for riga in scarica().splitlines():
        v = json.loads(riga)
        dizionario[v["character"]] = componenti(v)

    # Indice: componente → caratteri che lo contengono (solo tra quelli dell'app).
    per_comp: dict[str, set] = {}
    per_radice: dict[str, set] = {}
    for c in usati:
        if c not in dizionario:
            continue
        foglie, radice, _ = dizionario[c]
        for f in foglie | {c}:
            per_comp.setdefault(f, set()).add(c)
        per_radice.setdefault(radice, set()).add(c)

    simili = {}
    for c in usati:
        if c not in dizionario:
            continue
        foglie, radice, struttura = dizionario[c]
        punti: dict[str, float] = {}
        for f in foglie | {c}:
            for altro in per_comp.get(f, ()):
                if altro != c:
                    punti[altro] = punti.get(altro, 0) + 2
        for altro in per_radice.get(radice, ()):
            if altro != c:
                punti[altro] = punti.get(altro, 0) + 1
        for altro in list(punti):
            if dizionario[altro][2] == struttura:
                punti[altro] += 0.5
            # Stesso solo per la radice: troppo debole.
            if punti[altro] < 2:
                del punti[altro]
        ordine = sorted(punti, key=lambda a: (-punti[a], a))[:MAX_SIMILI]
        if ordine:
            simili[c] = ordine
    scrivi_json(DATA / "simili.json", simili, compatto=True)
    print(f"{len(simili)} caratteri su {len(usati)} hanno almeno un simile.")


if __name__ == "__main__":
    main()
