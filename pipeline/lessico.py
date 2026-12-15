"""Passo 3: costruisce il lessico, cioè una scheda per ogni parola dei mazzi.

Parole: tutte quelle dell'HSK più le prime N della classifica di frequenza.
Per ogni parola: lettura principale, letture accettate, pinyin con accenti e con numeri,
toni per sillaba, caratteri (lettura nella parola, tono, numero di tratti), inglese,
categoria grammaticale, livello HSK, posizione in classifica.

Produce build/lessico.json e report/letture.md.
"""
import io
import json
import tarfile

import jieba
import jieba.posseg
from pypinyin import Style, lazy_pinyin

from cedict_lib import carica
from comune import BUILD, SOURCES, leggi_json, scrivi_json, scrivi_report
from pinyin import chiave, numeri, parse_numeri, unisci_accenti

N_FREQUENZA = 5000  # parole dei mazzi di frequenza (10 mazzi da 500)

# Categorie di jieba -> codici dell'app (solo per le parole senza categoria dal sillabo).
POS_JIEBA = {
    "n": "n", "nr": "n", "ns": "n", "nt": "n", "nz": "n", "ng": "n", "s": "n", "f": "n", "t": "n",
    "v": "v", "vn": "v", "vd": "v", "vg": "v", "a": "adj", "ad": "adj", "an": "adj", "ag": "adj",
    "b": "adj", "z": "adj", "d": "adv", "dg": "adv", "m": "num", "q": "cl", "r": "pron", "rr": "pron",
    "rz": "pron", "p": "prep", "c": "conj", "u": "part", "uj": "part", "ul": "part", "uz": "part",
    "ud": "part", "ug": "part", "uv": "part", "y": "part", "e": "intj", "o": "onom",
    "i": "idiom", "l": "phrase",
}


def tratti() -> dict[str, int]:
    """Numero di tratti di ogni carattere, dai dati di hanzi-writer."""
    out = {}
    with tarfile.open(SOURCES / "hanzi-writer-data.tgz") as tf:
        for m in tf:
            nome = m.name.rsplit("/", 1)[-1]
            if m.isfile() and nome.endswith(".json") and len(nome) == 6:  # "东.json"
                dati = json.load(io.TextIOWrapper(tf.extractfile(m), encoding="utf-8"))
                out[nome[0]] = len(dati["strokes"])
    return out


def lettura_pypinyin(w: str) -> str:
    s = lazy_pinyin(w, style=Style.TONE3, neutral_tone_with_five=True)
    s = ["r5" if x == "er5" and c == "儿" and i > 0 else x for i, (x, c) in enumerate(zip(s, w))]
    return " ".join(s)


def scegli_voce(w: str, voci):
    """Sceglie la voce CC-CEDICT di una parola fuori dall'HSK. Ritorna (voce, ambigua)."""
    comuni = [v for v in voci if v.comune] or [v for v in voci if not v.solo_rimandi] or voci
    letture = {v.chiave for v in comuni}
    if len(letture) == 1:
        return comuni[0], False
    py = chiave(parse_numeri(lettura_pypinyin(w)))
    for v in comuni:
        if v.chiave == py:
            return v, True
    return max(comuni, key=lambda v: len(v.defs)), True


def main():
    cedict = carica()
    n_tratti = tratti()
    jieba.initialize()
    tag_jieba = jieba.posseg.dt.word_tag_tab

    hsk = leggi_json(BUILD / "hsk.json")
    classifica = leggi_json(BUILD / "frequenza.json")
    freq = {x["w"]: x["freq"] for x in classifica}

    parole = []
    ambigue, diverse_da_cedict, senza_tratti = [], [], set()

    def scheda(simp, trad, lettura, altre, en, pos, pos_auto, livello):
        sill = parse_numeri(lettura)
        if not pos:
            tag = tag_jieba.get(simp)
            pos = [POS_JIEBA[tag]] if tag in POS_JIEBA else []
            pos_auto = bool(pos)
        chars = []
        for c, (b, t) in zip(simp, sill):
            if c not in n_tratti:
                senza_tratti.add(c)
            chars.append({"c": c, "pinyin": unisci_accenti([(b, t)]), "tone": t,
                          "strokes": n_tratti.get(c)})
        return {
            "id": simp,
            "simp": simp,
            "trad": trad,
            "pinyin": unisci_accenti(sill),
            "pinyin_num": numeri(sill),
            "tones": [t for _, t in sill],
            "readings_ok": [lettura] + altre,
            "chars": chars,
            "en": en,
            "hsk": livello,
            "freq": freq.get(simp),
            "pos": pos,
            "pos_status": "auto" if pos_auto else ("syllabus" if pos else None),
        }

    for p in hsk:
        voci = cedict.get(p["simp"], [])
        if voci and chiave(parse_numeri(p["lettura"])) not in {v.chiave for v in voci}:
            diverse_da_cedict.append(f"- {p['simp']}: HSK `{p['lettura']}`, CC-CEDICT "
                                     + ", ".join(f"`{v.chiave}`" for v in voci))
        parole.append(scheda(p["simp"], p["trad"], p["lettura"], p["altre_letture"], p["en"],
                             p["pos"], False, p["livello"]))

    nell_hsk = {p["simp"] for p in hsk}
    aggiunte = 0
    for x in classifica:
        if aggiunte >= N_FREQUENZA:
            break
        w = x["w"]
        if x["freq"] > N_FREQUENZA:
            break
        if w in nell_hsk:
            continue
        v, amb = scegli_voce(w, cedict[w])
        if amb:
            altre = sorted({u.chiave for u in cedict[w] if u.comune} - {v.chiave})
            ambigue.append(f"- {w} (#{x['freq']}): scelta `{v.chiave}` ({'; '.join(v.defs[:2])}); "
                           f"altre: {', '.join(f'`{a}`' for a in altre)}")
        parole.append(scheda(w, v.trad, numeri(v.sillabe).lower(), [], v.defs, [], False, None))
        aggiunte += 1

    scrivi_json(BUILD / "lessico.json", parole)

    righe = ["# Letture", "",
             f"Parole nel lessico: {len(parole)} ({len(hsk)} HSK + {aggiunte} solo nei mazzi di frequenza)", "",
             f"## Parole fuori dall'HSK con più letture ({len(ambigue)})", "",
             "Ho scelto la lettura con pypinyin (o quella con più significati). Da controllare.", ""]
    righe += ambigue
    righe += ["", f"## Parole HSK con una lettura diversa da CC-CEDICT ({len(diverse_da_cedict)})", "",
              "Vale la lettura del sillabo HSK. Di solito la differenza è il tono neutro.", ""]
    righe += diverse_da_cedict
    righe += ["", f"## Caratteri senza dati di tratti ({len(senza_tratti)})", "", "、".join(sorted(senza_tratti))]
    scrivi_report("letture.md", "\n".join(righe) + "\n")
    print(f"lessico.json: {len(parole)} parole ({aggiunte} fuori dall'HSK); ambigue {len(ambigue)}; "
          f"HSK diverse da CEDICT {len(diverse_da_cedict)}; caratteri senza tratti {len(senza_tratti)}")


if __name__ == "__main__":
    main()
