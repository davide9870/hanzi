"""Trascrizione IPA del mandarino standard, derivata dal pinyin con regole fisse.

Fonte delle regole: la tabella "Standard Chinese phonology" / "Pinyin" di Wikipedia
(https://en.wikipedia.org/wiki/Pinyin e .../Standard_Chinese_phonology), che è anche la
convenzione di Wiktionary (zh-pron). Le tabelle sono trascritte qui sotto; nessun dato è copiato.

Cosa fa: per ogni sillaba scrive l'IPA della forma di citazione (la sillaba letta da sola) con
le lettere di tono di Chao: 1 ˥  2 ˧˥  3 ˨˩˦  4 ˥˩  5 (tono neutro) nessuna lettera.
Cosa NON fa: non applica le regole del parlato (3+3 → 2+3, bù/yī che cambiano tono, tono neutro
con altezza che dipende dal tono prima, erizzazione che cambia la rima: l'-r finale è solo "ɻ").
"""
from pinyin import normalizza_u, parse_numeri, sillaba_valida

TONI = {1: "˥", 2: "˧˥", 3: "˨˩˦", 4: "˥˩", 5: ""}

INIZIALI = {
    "b": "p", "p": "pʰ", "m": "m", "f": "f", "d": "t", "t": "tʰ", "n": "n", "l": "l",
    "g": "k", "k": "kʰ", "h": "x", "j": "tɕ", "q": "tɕʰ", "x": "ɕ",
    "zh": "ʈʂ", "ch": "ʈʂʰ", "sh": "ʂ", "r": "ɻ", "z": "ts", "c": "tsʰ", "s": "s",
}
# Finali normali (dopo la ricostruzione di y/w e di u→ü dopo j q x).
FINALI = {
    "a": "a", "o": "wo", "e": "ɤ", "ê": "ɛ", "ai": "aɪ̯", "ei": "eɪ̯", "ao": "ɑʊ̯", "ou": "oʊ̯",
    "an": "an", "en": "ən", "ang": "ɑŋ", "eng": "ɤŋ", "ong": "ʊŋ", "er": "ɚ",
    "io": "jo", "i": "i", "ia": "ja", "ie": "jɛ", "iao": "jɑʊ̯", "iu": "joʊ̯", "ian": "jɛn", "in": "in",
    "iang": "jɑŋ", "ing": "iŋ", "iong": "jʊŋ",
    "u": "u", "ua": "wa", "uo": "wo", "uai": "waɪ̯", "ui": "weɪ̯", "uan": "wan", "un": "wən",
    "uang": "wɑŋ", "ueng": "wɤŋ",
    "ü": "y", "üe": "ɥɛ", "üan": "ɥɛn", "ün": "yn",
}
# Sillabe senza vocale e interiezioni rare.
SPECIALI = {"m": "m̩", "n": "n̩", "ng": "ŋ̍", "hm": "hm̩", "hng": "hŋ̍", "o": "wo", "io": "jo"}


def _scomponi(base: str) -> tuple[str, str]:
    """'xue' -> ('x', 'üe'); 'yan' -> ('', 'ian'); 'wu' -> ('', 'u'). Ritorna (iniziale, finale)."""
    b = normalizza_u(base).lower()
    # ortografia di y e w (zero iniziale)
    if b.startswith("y"):
        r = b[1:]
        if r.startswith("u"):
            return "", "ü" + r[1:]            # yu, yue, yuan, yun
        if r.startswith("i"):
            return "", r                       # yi, yin, ying
        return "", "i" + r                     # ya, ye, yao, you, yan, yang, yong
    if b.startswith("w"):
        r = b[1:]
        if r.startswith("u"):
            return "", r                       # wu
        return "", "u" + r                     # wa, wo, wai, wei, wan, wen, wang, weng
    for n in ("zh", "ch", "sh"):
        if b.startswith(n):
            return n, b[2:]
    if b[0] in INIZIALI:
        return b[0], b[1:]
    return "", b


def sillaba_ipa(base: str, tono: int) -> str:
    """('xue', 4) -> 'ɕɥɛ˥˩'."""
    b = normalizza_u(base).lower()
    if b == "r":
        return "ɻ"
    if not sillaba_valida(b):
        raise ValueError(f"sillaba non valida: {base!r}")
    if b in SPECIALI:
        return SPECIALI[b] + TONI[tono]
    ini, fin = _scomponi(b)
    if ini in ("j", "q", "x") and fin.startswith("u"):
        fin = "ü" + fin[1:]                    # ju, que, xuan, jun = jü, qüe...
    if fin == "iou":
        fin = "iu"
    if fin == "uei":
        fin = "ui"
    if fin == "uen":
        fin = "un"
    if fin == "i" and ini in ("z", "c", "s"):
        f = "ɹ̩"                               # zi ci si: vocale sillabica apicale
    elif fin == "i" and ini in ("zh", "ch", "sh", "r"):
        f = "ɻ̩"                               # zhi chi shi ri
    elif fin == "o" and ini not in ("b", "p", "m", "f"):
        f = "wo" if not ini else "o"           # dopo altre consonanti non esiste; sicurezza
    elif fin == "o":
        f = "wo"                               # bo po mo fo = [pwo]...
    elif fin == "e" and ini == "" and b == "e":
        f = "ɤ"
    else:
        f = FINALI.get(fin)
        if f is None:
            raise ValueError(f"finale non prevista: {fin!r} in {base!r}")
    # j q x + ü: la ü si scrive u; l'IPA è già y
    if b == "ri":
        return "ɻ̩" + TONI[tono]                 # ri: la consonante stessa è sillabica
    return INIZIALI.get(ini, "") + f + TONI[tono]


def ipa_da_sillabe(sillabe: list[tuple[str, int]]) -> str:
    """Sillabe separate da spazio; l'-r finale (erizzazione) si attacca alla sillaba prima."""
    out: list[str] = []
    for base, tono in sillabe:
        if normalizza_u(base).lower() == "r" and out:
            out[-1] = _inserisci_r(out[-1])
        else:
            out.append(sillaba_ipa(base, tono))
    return " ".join(out)


def _inserisci_r(sill: str) -> str:
    """Mette ɻ prima delle lettere di tono: 'wan˧˥' -> 'wanɻ˧˥'."""
    i = len(sill)
    while i > 0 and sill[i - 1] in "˥˧˨˩˦":
        i -= 1
    return sill[:i] + "ɻ" + sill[i:]


def ipa_da_numeri(pinyin_num: str) -> str:
    return ipa_da_sillabe(parse_numeri(pinyin_num))


def ipa_frase(pinyin: str) -> str | None:
    """IPA di una frase dal suo pinyin con gli accenti ('Wǒ gāi qù shuìjiào le.').

    Le parole sono lette una per una; la punteggiatura è lasciata fuori. Se anche una sola
    parola non si riesce a dividere in sillabe valide, ritorna None (meglio niente che sbagliato).
    """
    import re

    from pinyin import dividi_accenti
    out = []
    for tok in re.findall(r"[^\W\d_]+(?:['’][^\W\d_]+)*", pinyin):
        sill = dividi_accenti(tok)
        if not sill:
            return None
        out.append(ipa_da_sillabe(sill))
    return " ".join(out) if out else None


def carica_wiktionary() -> dict:
    """{id parola: {chiave pinyin: ipa}} da pipeline/dati/wiktionary-ipa.json (vuoto se manca)."""
    from comune import PIPELINE, leggi_json
    p = PIPELINE / "dati" / "wiktionary-ipa.json"
    return leggi_json(p)["voci"] if p.exists() else {}


def aggiungi_ipa(parole: list[dict], frasi: list[dict], wikt: dict | None = None) -> dict:
    """Scrive "ipa" e "ipa_status" in ogni parola e "ipa" in ogni frase. Ritorna un riepilogo.

    ipa_status: "wiktionary" = trascrizione a mano di Wiktionary per la lettura che mostriamo
    (stesso pinyin); "rules" = calcolata dal pinyin con le regole di questo file, perché la
    parola non ha voce, o la sua voce non ha quella lettura. Le frasi sono sempre a regole.
    """
    from pinyin import chiave
    if wikt is None:
        wikt = carica_wiktionary()
    senza = []
    n_w = 0
    for w in parole:
        voce = wikt.get(w["id"], {}).get(chiave(parse_numeri(w["pinyin_num"])))
        if voce:
            w["ipa"], w["ipa_status"] = voce, "wiktionary"
            n_w += 1
        else:
            w["ipa"], w["ipa_status"] = ipa_da_numeri(w["pinyin_num"]), "rules"
    for f in frasi:
        f["ipa"] = ipa_frase(f["pinyin"])
        if f["ipa"] is None:
            senza.append(f["id"])
    return {"parole": len(parole), "da_wiktionary": n_w, "a_regole": len(parole) - n_w,
            "frasi": len(frasi), "frasi_senza_ipa": senza}
