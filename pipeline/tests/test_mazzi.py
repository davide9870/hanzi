from mazzi import dividi_in_tre, mazzi_frequenza


def test_divisione_hsk79_per_frequenza():
    parole = [{"id": "a", "freq": None}, {"id": "b", "freq": 30}, {"id": "c", "freq": 10},
              {"id": "d", "freq": 20}, {"id": "e", "freq": None}, {"id": "f", "freq": 40}]
    assert dividi_in_tre(parole) == [["c", "d"], ["b", "f"], ["a", "e"]]


def test_divisione_dimensioni_simili():
    parole = [{"id": str(i), "freq": i} for i in range(5562)]
    parti = dividi_in_tre(parole)
    assert [len(p) for p in parti] == [1854, 1854, 1854]
    assert sum(parti, []) == [str(i) for i in range(5562)]


def test_mazzi_frequenza():
    parole = [{"id": f"w{i}", "freq": i} for i in range(1, 1201)] + [{"id": "x", "freq": None}]
    m = mazzi_frequenza(parole, n=1000, dim=500)
    assert [d["id"] for d in m] == ["freq-0001", "freq-0501"]
    assert m[0]["words"][0] == "w1" and m[1]["words"][-1] == "w1000"
    assert m[1]["name"] == "501 – 1.000"
