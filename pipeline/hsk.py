"""Passo 1: legge la lista HSK 3.0 (revisione 2026) e la normalizza.

Base: bezlant/hsk-3-vocabulary (una voce per parola, con tradizionale, pinyin e inglese).
Da uranbekanarbaev prendiamo solo la categoria grammaticale e le letture alternative
(per esempio 地 come "de" e come "dì").

Produce build/hsk.json e report/hsk.md.
"""
from collections import Counter, defaultdict

from comune import BUILD, SOURCES, leggi_json, scrivi_json, scrivi_report, solo_hanzi
from pinyin import accenti_da_spaziato, chiave, dividi_accenti, numeri

LIVELLI = {"1": 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7-9": 7}

# Categorie grammaticali del sillabo -> codici brevi usati nell'app.
POS = {
    "名": "n", "动": "v", "形": "adj", "副": "adv", "量": "cl", "连": "conj", "代": "pron",
    "助": "part", "数": "num", "介": "prep", "叹": "intj", "后缀": "suf", "前缀": "pref",
    "拟声": "onom", "数量": "numcl", "助动": "aux", "能愿": "aux",
}


def pos_da_sillabo(s: str) -> list[str]:
    """'动、名' -> ['v', 'n'];  '名、（量）' -> ['n', 'cl']."""
    out = []
    for p in s.replace("（", "").replace("）", "").replace("(", "").replace(")", "").split("、"):
        p = p.strip()
        if p and POS.get(p) and POS[p] not in out:
            out.append(POS[p])
    return out


def main():
    bez = leggi_json(SOURCES / "hsk-bezlant.json")
    ura = leggi_json(SOURCES / "hsk-uranbek.json")

    # Dati di uranbek raggruppati per parola.
    ura_pos: dict[str, list[str]] = defaultdict(list)
    ura_letture: dict[str, list[str]] = defaultdict(list)
    ura_sconosciute = Counter()
    for x in ura:
        h = x["hanzi"]
        for p in x["part_of_speech"].replace("（", "").replace("）", "").split("、"):
            p = p.strip()
            if p and p not in POS:
                ura_sconosciute[p] += 1
        for c in pos_da_sillabo(x["part_of_speech"]):
            if c not in ura_pos[h]:
                ura_pos[h].append(c)
        for alt in x["pinyin"].split("/"):
            s = dividi_accenti(alt.strip(), len(h))
            if s and numeri(s) not in ura_letture[h]:
                ura_letture[h].append(numeri(s))

    parole = []
    problemi = []
    for x in bez:
        simp = x["simplified"]
        sill = accenti_da_spaziato(x["pinyin"])
        if not solo_hanzi(simp) or len(sill) != len(simp):
            problemi.append(f"- `{simp}` `{x['pinyin']}`: forma non valida, scartata")
            continue
        lettura = numeri(sill)
        altre = []
        for l in ura_letture.get(simp, []):
            if chiave_num(l) == chiave_num(lettura) or l in altre:
                continue
            # Accetto la lettura alternativa solo se è in CC-CEDICT o se cambia solo il tono
            # (per esempio il cambio di tono di 一 e 不): così scarto le divisioni sbagliate.
            if chiave_num(l) in letture_cedict(simp) or lettere(l) == lettere(lettura):
                altre.append(l)
            else:
                problemi.append(f"- `{simp}` {lettura}: lettura alternativa `{l}` non in CC-CEDICT, ignorata")
        parole.append({
            "simp": simp,
            "trad": x["traditional"],
            "lettura": lettura,
            "altre_letture": altre,
            "livello": LIVELLI[x["level"]],
            "en": x["definitions"],
            "pos": ura_pos.get(simp, []),
        })

    scrivi_json(BUILD / "hsk.json", parole)

    per_livello = Counter(p["livello"] for p in parole)
    senza_pos = [p["simp"] for p in parole if not p["pos"]]
    con_altre = [p for p in parole if p["altre_letture"]]
    righe = ["# Lista HSK 3.0 (revisione 2026)", "",
             f"Parole: {len(parole)}", "",
             "| Livello | Parole nuove |", "|---|---|"]
    righe += [f"| {'7–9' if l == 7 else l} | {n} |" for l, n in sorted(per_livello.items())]
    righe += ["", f"## Senza categoria grammaticale ({len(senza_pos)})", "",
              "Non sono nella lista di uranbekanarbaev, oppure lì la categoria è vuota.", "",
              "、".join(senza_pos), "",
              f"## Letture alternative dal sillabo ({len(con_altre)})", "",
              "Accettate anche nell'esercizio, oltre alla lettura principale.", ""]
    righe += [f"- {p['simp']}: {p['lettura']} → anche {', '.join(p['altre_letture'])}" for p in con_altre]
    if ura_sconosciute:
        righe += ["", "## Categorie del sillabo non riconosciute", ""]
        righe += [f"- {k}: {v}" for k, v in ura_sconosciute.most_common()]
    if problemi:
        righe += ["", "## Avvisi", ""] + problemi
    scrivi_report("hsk.md", "\n".join(righe) + "\n")
    print(f"hsk.json: {len(parole)} parole; senza categoria {len(senza_pos)}; "
          f"con letture alternative {len(con_altre)}")


def letture_cedict(simp: str) -> set[str]:
    from cedict_lib import carica
    return {v.chiave for v in carica().get(simp, [])}


def lettere(l: str) -> str:
    return "".join(c for c in l if not c.isdigit())


def chiave_num(l: str) -> str:
    from pinyin import parse_numeri
    return chiave(parse_numeri(l))


if __name__ == "__main__":
    main()
