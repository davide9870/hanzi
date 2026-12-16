"""Passo 4: costruisce i mazzi.

- HSK 1–6: un mazzo per livello, solo le parole nuove di quel livello, nell'ordine del sillabo.
- HSK 7–9: la lista unica divisa in tre mazzi di dimensioni simili, ordinati per frequenza
  (le più frequenti in HSK 7; quelle assenti dalla classifica in fondo all'HSK 9).
- Frequenza: le prime 5.000 parole della classifica, in 10 mazzi da 500.

Produce public/data/decks.json.
"""
from comune import BUILD, DATA, leggi_json, scrivi_json
from lessico import N_FREQUENZA

DIMENSIONE_FREQ = 500


def dividi_in_tre(parole: list[dict]) -> list[list[str]]:
    """Ordina per frequenza (None in fondo, a parità resta l'ordine del sillabo) e divide in 3."""
    ordinate = sorted(enumerate(parole),
                      key=lambda ip: (ip[1]["freq"] is None, ip[1]["freq"] or 0, ip[0]))
    ids = [p["id"] for _, p in ordinate]
    n = len(ids)
    tagli = [0, round(n / 3), round(2 * n / 3), n]
    return [ids[tagli[i]:tagli[i + 1]] for i in range(3)]


def mazzi_frequenza(parole: list[dict], n: int = N_FREQUENZA, dim: int = DIMENSIONE_FREQ):
    per_freq = sorted((p for p in parole if p["freq"] and p["freq"] <= n), key=lambda p: p["freq"])
    out = []
    for inizio in range(0, n, dim):
        ws = [p["id"] for p in per_freq[inizio:inizio + dim]]
        out.append({"id": f"freq-{inizio + 1:04d}", "kind": "freq",
                    "name": f"{inizio + 1:,} – {inizio + len(ws):,}".replace(",", "."), "words": ws})
    return out


def main():
    parole = leggi_json(BUILD / "lessico.json")
    mazzi = []
    for liv in range(1, 7):
        mazzi.append({"id": f"hsk{liv}", "kind": "hsk", "name": f"HSK {liv}",
                      "words": [p["id"] for p in parole if p["hsk"] == liv]})
    for i, ws in enumerate(dividi_in_tre([p for p in parole if p["hsk"] == 7])):
        mazzi.append({"id": f"hsk{7 + i}", "kind": "hsk", "name": f"HSK {7 + i}",
                      "note": f"parte {i + 1} di 3 della lista HSK 7–9, divisa per frequenza",
                      "words": ws})
    mazzi += mazzi_frequenza(parole)
    scrivi_json(DATA / "decks.json", {"decks": mazzi}, compatto=True)
    for m in mazzi:
        print(f"  {m['id']:10} {m['name']:14} {len(m['words']):5} parole")


if __name__ == "__main__":
    main()
