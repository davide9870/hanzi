"""Passo 5: frasi d'esempio da Tatoeba.

Per ogni parola cerco le frasi cinesi che la contengono come parola intera (segmentazione jieba),
le filtro e scelgo fino a 3 frasi con questo punteggio:
- molto meglio se c'è una traduzione italiana umana di Tatoeba;
- meglio se le altre parole della frase sono di livello HSK uguale o più basso;
- meglio se la frase è corta (lunghezza ideale 6–14 caratteri);
- un po' meglio se ha un audio riutilizzabile.
Le frasi in caratteri tradizionali vengono convertite in semplificati (OpenCC).
Il pinyin delle frasi usa le letture del nostro lessico e, per le altre parole, pypinyin.

Produce build/frasi.json, report/frasi.md.
"""
import bz2
import re
import tarfile
from collections import defaultdict

import jieba
import opencc
from pypinyin import Style, lazy_pinyin

from comune import BUILD, SOURCES, leggi_json, scrivi_json, scrivi_report
from pinyin import accenti_da_spaziato, parse_numeri, unisci_accenti

MAX_FRASI = 3
MIN_LEN, MAX_LEN = 4, 24
# Licenze audio che permettono di riusare la registrazione fuori da Tatoeba.
LICENZE_AUDIO_OK = {"CC BY 4.0", "CC BY-SA 4.0", "CC0 1.0", "CC BY-NC 4.0", "CC BY-NC-SA 4.0"}
_PUNTEGGIATURA = "，。！？、；：“”‘’（）《》…—,.!?;:\"'()"
_LATINO = re.compile(r"[A-Za-z0-9０-９Ａ-Ｚａ-ｚ]")


_NUMERALI = set("一二三四五六七八九十两几百千万亿零半多每这那哪某整")


def _solo_numerale(s: str) -> bool:
    return bool(s) and all(c in _NUMERALI for c in s)


def leggi_tsv(nome):
    with bz2.open(SOURCES / nome, "rt", encoding="utf-8") as f:
        for riga in f:
            yield riga.rstrip("\n").split("\t")


def audio_tatoeba(ids_cmn: set) -> dict:
    """sentence_id -> (audio_id, autore, licenza) per le registrazioni riutilizzabili."""
    out = {}
    with tarfile.open(SOURCES / "tatoeba-audio.tar.bz2") as tf:
        f = tf.extractfile("sentences_with_audio.csv")
        for riga in f:
            p = riga.decode("utf-8").rstrip("\n").split("\t")
            if p[0] in ids_cmn and p[3] in LICENZE_AUDIO_OK:
                out[p[0]] = {"audio_id": p[1], "autore": p[2], "licenza": p[3]}
    return out


def pinyin_frase(tokens: list[str], letture: dict[str, str]) -> str:
    """Pinyin con accenti, una parola cinese per gruppo, punteggiatura attaccata."""
    parti = []
    for t in tokens:
        if t in letture:
            parti.append(unisci_accenti(parse_numeri(letture[t])))
        elif all(c in _PUNTEGGIATURA for c in t):
            p = t.translate(str.maketrans("，。！？、；：“”（）", ",.!?,;:\"\"()"))
            if parti:
                parti[-1] += p
            else:
                parti.append(p)
        else:
            sill = lazy_pinyin(t, style=Style.TONE)
            parti.append(unisci_accenti(accenti_da_spaziato(" ".join(sill))))
    testo = " ".join(parti)
    # maiuscola all'inizio e dopo . ! ?
    return re.sub(r"(^|[.!?] )(\w)", lambda m: m.group(1) + m.group(2).upper(), testo)


def main():
    t2s = opencc.OpenCC("t2s")
    lessico = leggi_json(BUILD / "lessico.json")
    livello = {p["id"]: (p["hsk"] or 10) for p in lessico}
    letture = {p["id"]: p["readings_ok"][0] for p in lessico}
    for w in letture:
        jieba.add_word(w)  # le nostre parole restano intere nella segmentazione

    # Frasi cinesi
    cmn = {}
    for p in leggi_tsv("tatoeba-cmn.tsv.bz2"):
        sid, _, testo, autore = p[0], p[1], p[2], p[3]
        testo = t2s.convert(testo.strip())
        if not (MIN_LEN <= len(testo) <= MAX_LEN) or _LATINO.search(testo):
            continue
        cmn[sid] = {"zh": testo, "autore": autore}

    # Traduzioni
    collegamenti = defaultdict(lambda: {"ita": [], "eng": []})
    for lingua in ("ita", "eng"):
        for a, b in leggi_tsv(f"tatoeba-cmn-{lingua}.tsv.bz2"):
            if a in cmn:
                collegamenti[a][lingua].append(b)
    serve = {lingua: {b for c in collegamenti.values() for b in c[lingua]} for lingua in ("ita", "eng")}
    testi = {"ita": {}, "eng": {}}
    for lingua in ("ita", "eng"):
        for p in leggi_tsv(f"tatoeba-{lingua}.tsv.bz2"):
            if p[0] in serve[lingua]:
                testi[lingua][p[0]] = (p[2], p[3])

    audio = audio_tatoeba(set(cmn))

    # Indice: parola -> frasi che la contengono
    indice = defaultdict(list)
    per_carattere = defaultdict(list)  # riserva: frasi che contengono la parola come sequenza
    token_frase = {}
    for sid, f in cmn.items():
        for c in set(f["zh"]):
            per_carattere[c].append(sid)
        toks = list(jieba.cut(f["zh"]))
        token_frase[sid] = toks
        for t in set(toks):
            if t in livello:
                indice[t].append(sid)

    def punteggio(sid, parola):
        f = cmn[sid]
        s = 0.0
        if collegamenti[sid]["ita"]:
            s += 10
        if collegamenti[sid]["eng"]:
            s += 2
        if sid in audio:
            s += 1
        liv = livello[parola]
        altre = [t for t in token_frase[sid] if t != parola and t in livello]
        sconosciute = sum(1 for t in token_frase[sid]
                          if t != parola and not all(c in _PUNTEGGIATURA for c in t)
                          and livello.get(t, 11) > max(liv, 3))
        s -= 2 * sconosciute
        n = len(f["zh"])
        s -= max(0, n - 14) * 0.3 + max(0, 6 - n) * 0.5
        return s + 0.01 * len(altre)

    scelte = {}
    usate = set()
    senza = []
    for p in lessico:
        w = p["id"]
        cand = indice.get(w, [])
        if not cand:
            # jieba a volte unisce la parola a quella vicina (一百, 两层): cerco la sequenza
            cand = [sid for sid in per_carattere.get(w[0], []) if w in cmn[sid]["zh"]
                    and any(t != w and w in t and _solo_numerale(t.replace(w, "", 1))
                            for t in token_frase[sid])]
        cand = sorted(cand, key=lambda sid: (-punteggio(sid, w), int(sid)))
        # evita frasi quasi uguali (stesso testo)
        visti, sel = set(), []
        for sid in cand:
            if cmn[sid]["zh"] in visti:
                continue
            visti.add(cmn[sid]["zh"])
            sel.append(sid)
            if len(sel) == MAX_FRASI:
                break
        scelte[w] = [f"t{sid}" for sid in sel]
        usate.update(sel)
        if not sel:
            senza.append(p)

    frasi = []
    for sid in sorted(usate, key=int):
        f = cmn[sid]
        ita = [testi["ita"][i] for i in collegamenti[sid]["ita"] if i in testi["ita"]]
        eng = [testi["eng"][i] for i in collegamenti[sid]["eng"] if i in testi["eng"]]
        voce = {
            "id": f"t{sid}",
            "zh": f["zh"],
            "pinyin": pinyin_frase(token_frase[sid], letture),
            "it": ita[0][0] if ita else None,
            "it_status": "tatoeba" if ita else None,
            "it_author": ita[0][1] if ita else None,
            "en": eng[0][0] if eng else None,
            "en_author": eng[0][1] if eng else None,
            "author": f["autore"],
            "license": "CC BY 2.0 FR",
        }
        if sid in audio:
            a = audio[sid]
            voce.update({"audio_id": a["audio_id"], "audio_author": a["autore"],
                         "audio_license": a["licenza"]})
        frasi.append(voce)

    scrivi_json(BUILD / "frasi.json", {"per_parola": scelte, "frasi": frasi})

    con_it = sum(1 for f in frasi if f["it"])
    con_audio = sum(1 for f in frasi if "audio_id" in f)
    per_liv = defaultdict(lambda: [0, 0])
    for p in lessico:
        k = p["hsk"] or "freq"
        per_liv[k][0] += 1
        per_liv[k][1] += bool(scelte[p["id"]])
    righe = ["# Frasi d'esempio (Tatoeba)", "",
             f"Frasi cinesi utilizzabili: {len(cmn)}; scelte: {len(frasi)}",
             f"- con traduzione italiana umana: {con_it}",
             f"- con audio riutilizzabile: {con_audio}", "",
             "| Gruppo | Parole | Con almeno una frase |", "|---|---|---|"]
    for k in [1, 2, 3, 4, 5, 6, 7, "freq"]:
        n, c = per_liv[k]
        righe.append(f"| {'HSK 7–9' if k == 7 else ('solo frequenza' if k == 'freq' else f'HSK {k}')} "
                     f"| {n} | {c} ({100 * c // max(n, 1)}%) |")
    righe += ["", f"## Parole senza frasi ({len(senza)})", "",
              "、".join(p["id"] for p in senza)]
    scrivi_report("frasi.md", "\n".join(righe) + "\n")
    print(f"frasi.json: {len(frasi)} frasi; con italiano {con_it}; con audio {con_audio}; "
          f"parole senza frasi {len(senza)}")


if __name__ == "__main__":
    main()
