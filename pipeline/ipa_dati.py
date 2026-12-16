"""Passo 9: aggiunge l'IPA a public/data/words.json e sentences.json già prodotti.

Serve per aggiornare i JSON senza rifare tutta la pipeline (componi.py fa la stessa cosa
quando gira per intero). Si può lanciare più volte: il risultato è sempre lo stesso.
"""
from comune import DATA, leggi_json, scrivi_json, scrivi_report
from ipa import aggiungi_ipa


def main():
    w = leggi_json(DATA / "words.json")
    s = leggi_json(DATA / "sentences.json")
    r = aggiungi_ipa(w["words"], s["sentences"])
    scrivi_json(DATA / "words.json", w, compatto=True)
    scrivi_json(DATA / "sentences.json", s, compatto=True)
    righe = ["# IPA", "", f"- Parole: {r['parole']}, IPA da Wiktionary: {r['da_wiktionary']}, a regole: {r['a_regole']}",
             f"- Frasi: {r['frasi']}, senza IPA: {len(r['frasi_senza_ipa'])}", ""]
    righe += [f"- {i}" for i in r["frasi_senza_ipa"][:100]]
    scrivi_report("ipa.md", "\n".join(righe) + "\n")
    print(r["parole"], "parole (", r["da_wiktionary"], "da Wiktionary,", r["a_regole"], "a regole);", r["frasi"], "frasi, senza IPA:", len(r["frasi_senza_ipa"]))


if __name__ == "__main__":
    main()
