"""IPA del mandarino da Wiktionary (dump di kaikki.org, CC BY-SA 4.0).

Due passi:
  python pipeline/wiktionary.py estrai   legge sources/kaikki-chinese.jsonl (1,2 GB, scaricato da
                                         scarica.py --kaikki) e scrive pipeline/dati/wiktionary-ipa.json,
                                         un piccolo file con le sole parole nostre (va in git).
  aggiungi_ipa (in ipa.py) usa quel file: non serve riscaricare il dump.

Dal dump prendiamo solo le voci in cinese con pronuncia "Standard-Chinese" (mandarino standard,
trascrizione "Sinological-IPA") e la coppia pinyin + IPA che le sta davanti nello stesso elenco.
Il pinyin serve per scegliere la lettura giusta (行 xíng / háng): l'IPA va con il pinyin che
mostriamo sulla carta. Le varianti "dated" (antiquate) e "variant" non si usano.
"""
import json
import re
import sys

from comune import DATA, PIPELINE, SOURCES, leggi_json, scrivi_json
from pinyin import chiave, dividi_accenti

DUMP = SOURCES / "kaikki-chinese.jsonl"
FILE_IPA = PIPELINE / "dati" / "wiktionary-ipa.json"


def chiave_pinyin(testo: str) -> str | None:
    """'nǐ hǎo' -> chiave confrontabile con quella del nostro pinyin_num ('ni3 hao3')."""
    sill = []
    for tok in re.findall(r"[^\W\d_]+(?:['’][^\W\d_]+)*", testo):
        s = dividi_accenti(tok)
        if not s:
            return None
        sill += s
    return chiave(sill) if sill else None


def pulisci_ipa(s: str) -> str:
    return s.strip().strip("/[]").strip()


def _grado(tags: list[str]) -> int:
    """0 = forma normale; 1 = variante (anche "toneless-final-syllable-variant"), usata solo se
    manca la forma normale per quella lettura; 2 = antiquata, rara o non standard: mai usata."""
    if any(t in ("dated", "rare", "obsolete", "archaic", "nonstandard") for t in tags):
        return 2
    return 1 if any("variant" in t for t in tags) else 0


def estrai_da_voce(d: dict) -> list[tuple[str, str, int]]:
    """Terne (pinyin, ipa, grado) del mandarino standard in una voce del dump.

    Nel dump i suoni di una lettura stanno in fila: uno o più pinyin, poi uno o più IPA (per
    esempio la forma normale e quella con l'ultima sillaba neutra). Si abbinano per posizione,
    e si scartano le coppie antiquate o rare (vedi _grado).
    """
    gruppi: list[tuple[list, list]] = []
    ultimo_ipa = True
    for s in d.get("sounds", []):
        tags = s.get("tags", [])
        if "Mandarin" not in tags or "Standard-Chinese" not in tags:
            continue
        if "Pinyin" in tags and "zh_pron" in s:
            if "phonetic" in tags:
                continue                      # pinyin con i cambi di tono: serve quello normale
            if ultimo_ipa:
                gruppi.append(([], []))
                ultimo_ipa = False
            gruppi[-1][0].append((s["zh_pron"], _grado(tags)))
        elif "ipa" in s and "Sinological-IPA" in tags and gruppi:
            ultimo_ipa = True
            gruppi[-1][1].append((pulisci_ipa(s["ipa"]), _grado(tags)))
    out = []
    for pinyin, ipa in gruppi:
        for p, i in zip(pinyin, ipa):
            g = max(p[1], i[1])
            if g < 2 and i[0]:
                out.append((p[0], i[0], g))
    return out


def estrai(parole: list[dict]) -> dict:
    """{id parola: {chiave pinyin: ipa}} dal dump.

    Una forma semplificata che nel dump è solo un rinvio ("redirects": ["從"]) usa le voci della
    forma a cui rinvia. Si legge il file due volte: prima i rinvii, poi le pronunce.
    """
    per_forma: dict[str, list[dict]] = {}
    for w in parole:
        for f in {w["simp"], w.get("trad") or w["simp"]}:
            per_forma.setdefault(f, []).append(w)
    with open(DUMP, encoding="utf-8") as fh:
        for riga in fh:
            if '"soft-redirect"' not in riga or '"lang_code": "zh"' not in riga:
                continue
            d = json.loads(riga)
            if d.get("word") in per_forma and d.get("pos") == "soft-redirect":
                for t in d.get("redirects", []):
                    for w in per_forma[d["word"]]:
                        if w not in per_forma.setdefault(t, []):
                            per_forma[t].append(w)
    trovati: dict[str, dict[str, tuple[str, int]]] = {}
    with open(DUMP, encoding="utf-8") as fh:
        for riga in fh:
            if '"lang_code": "zh"' not in riga or "Sinological-IPA" not in riga:
                continue
            d = json.loads(riga)
            if d.get("word") not in per_forma or d.get("lang_code") != "zh" or not d.get("sounds"):
                continue
            for py, ipa, grado in estrai_da_voce(d):
                k = chiave_pinyin(py)
                if k is None:
                    continue
                for w in per_forma[d["word"]]:
                    voci = trovati.setdefault(w["id"], {})
                    if k not in voci or grado < voci[k][1]:
                        voci[k] = (ipa, grado)
    return {i: {k: v[0] for k, v in d.items()} for i, d in trovati.items()}


def main():
    if len(sys.argv) < 2 or sys.argv[1] != "estrai":
        sys.exit(__doc__)
    parole = leggi_json(DATA / "words.json")["words"]
    t = estrai(parole)
    scrivi_json(FILE_IPA, {"fonte": "Wiktionary via kaikki.org", "licenza": "CC BY-SA 4.0", "voci": t},
                compatto=True)
    print(len(t), "parole con almeno una lettura")


if __name__ == "__main__":
    main()
