"""Passo 2: classifica di frequenza delle parole cinesi.

Fonte: wordfreq (dati CC BY-SA 4.0), che unisce sottotitoli, Wikipedia, notizie, web e social.
Tengo solo le "parole vere":
- fatte solo di caratteri cinesi;
- presenti in CC-CEDICT con almeno una voce comune (non solo nome proprio, cognome o variante);
- le parole dell'HSK passano sempre, se wordfreq le conosce.

La posizione nella lista filtrata è il campo `freq` (1 = la più frequente).
Produce build/frequenza.json e report/frequenza_scartate.md.
"""
import re
from collections import Counter

import wordfreq

from cedict_lib import carica
from comune import BUILD, leggi_json, scrivi_json, scrivi_report, solo_hanzi

# Segni che una voce di nome proprio indica una persona: "Mao Zedong (1893-1976)…",
# "John (name)", "surname Wu", "emperor…".
_PERSONA = re.compile(
    r"^[A-Z][\w'-]+( [A-Z][\w'-]+)+,? \(\d{3,4}"
    r"|\(name\)|\bsurname\b|\bgiven name\b|\bemperor\b|\bpoet\b|\bwriter\b|\bpresident of\b"
    r"|\bsinger\b|\bactor\b|\bactress\b|\bphilosopher\b|\bpolitician\b|\bnovelist\b")
_VARIANTE = re.compile(r"^(old |archaic |erhua |Japanese |Korean |unofficial )?variant of", re.I)

# Quante parole guardare in wordfreq: abbastanza per coprire tutto l'HSK 7–9.
LIMITE = 200_000


def motivo_scarto(w: str, cedict: dict, hsk: set) -> str | None:
    """None se la parola va tenuta, altrimenti il motivo dello scarto."""
    if not solo_hanzi(w):
        return "non solo caratteri cinesi"
    if w in hsk:
        return None
    voci = cedict.get(w)
    if not voci:
        return "non in CC-CEDICT"
    if any(v.comune for v in voci):
        return None
    # Tengo i nomi propri di luoghi, lingue, mesi, feste, organizzazioni (美国, 五月, 春节);
    # scarto le persone (毛泽东, 约翰) e i cognomi.
    propri = [v for v in voci if v.nome_proprio and not all(_VARIANTE.match(d) for d in v.defs)]
    if propri and not any(_PERSONA.search(d) for v in propri for d in v.defs):
        return None
    if propri:
        return "nome di persona"
    return "solo cognome, variante o rimando"


def main():
    cedict = carica()
    hsk = {p["simp"] for p in leggi_json(BUILD / "hsk.json")}

    classifica = []
    scarti = Counter()
    esempi: dict[str, list[str]] = {}
    for i, w in enumerate(wordfreq.iter_wordlist("zh", "large")):
        if i >= LIMITE:
            break
        m = motivo_scarto(w, cedict, hsk)
        if m:
            scarti[m] += 1
            if len(classifica) < 6000:  # mostro gli scarti della zona che finisce nei mazzi
                esempi.setdefault(m, []).append(w)
            continue
        classifica.append({"w": w, "zipf": wordfreq.zipf_frequency(w, "zh")})

    for n, x in enumerate(classifica, 1):
        x["freq"] = n
    scrivi_json(BUILD / "frequenza.json", classifica, compatto=True)

    presenti = {x["w"] for x in classifica}
    hsk_assenti = sorted(hsk - presenti)
    righe = ["# Classifica di frequenza (wordfreq filtrato su CC-CEDICT)", "",
             f"Parole tenute: {len(classifica)} (tra le prime {LIMITE} di wordfreq)", "",
             "## Scartate", "", "| Motivo | Quante |", "|---|---|"]
    righe += [f"| {k} | {v} |" for k, v in scarti.most_common()]
    righe += ["", "Esempi di parole scartate tra le prime 6.000 tenute (da controllare a occhio):", ""]
    for k, ws in esempi.items():
        righe += [f"- **{k}** ({len(ws)}): " + "、".join(ws[:300])]
    righe += ["", f"## Parole HSK assenti da wordfreq ({len(hsk_assenti)})", "",
              "Hanno `freq: null` e vanno in fondo quando si ordina l'HSK 7–9.", "",
              "、".join(hsk_assenti)]
    scrivi_report("frequenza.md", "\n".join(righe) + "\n")
    print(f"frequenza.json: {len(classifica)} parole; HSK assenti: {len(hsk_assenti)}")


if __name__ == "__main__":
    main()
