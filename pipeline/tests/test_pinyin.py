import pytest

from pinyin import (accenti_da_spaziato, chiave, numeri, parse_numeri, sillaba_ad_accenti,
                    sillaba_da_accenti, sillaba_valida, unisci_accenti)


@pytest.mark.parametrize("acc,atteso", [
    ("dōng", ("dong", 1)), ("xi", ("xi", 5)), ("nǚ", ("nü", 3)), ("lüè", ("lüe", 4)),
    ("ér", ("er", 2)), ("Zhōng", ("Zhong", 1)), ("ǹg", ("ng", 4)),
])
def test_da_accenti(acc, atteso):
    assert sillaba_da_accenti(acc) == atteso


@pytest.mark.parametrize("base,tono,atteso", [
    ("dong", 1, "dōng"), ("xi", 5, "xi"), ("hao", 3, "hǎo"), ("dou", 4, "dòu"),
    ("gui", 4, "guì"), ("liu", 2, "liú"), ("nü", 3, "nǚ"), ("lv", 4, "lǜ"), ("nu:e", 4, "nüè"),
    ("xue", 2, "xué"), ("er", 2, "ér"), ("m", 2, "ḿ"), ("r", 5, "r"), ("Zhong", 1, "Zhōng"),
])
def test_ad_accenti(base, tono, atteso):
    assert sillaba_ad_accenti(base, tono) == atteso


def test_andata_e_ritorno_tutte_le_sillabe():
    from pinyin import SILLABE
    for s in SILLABE - {"r"}:  # la r dell'erizzazione è sempre neutra
        for t in (1, 2, 3, 4, 5):
            assert sillaba_da_accenti(sillaba_ad_accenti(s, t)) == (s, t)


def test_numeri():
    s = parse_numeri("dong1 xi5")
    assert s == [("dong", 1), ("xi", 5)]
    assert numeri(s) == "dong1 xi5"
    assert parse_numeri("nu:3 er2") == [("nü", 3), ("er", 2)]
    assert parse_numeri("lv4") == [("lü", 4)]
    with pytest.raises(ValueError):
        parse_numeri("dong1-xi5")


def test_unisci():
    assert unisci_accenti(accenti_da_spaziato("dōng xi")) == "dōngxi"
    assert unisci_accenti(parse_numeri("Xi1 an1")) == "Xī'ān"
    assert unisci_accenti(parse_numeri("yi1 hui4 r5")) == "yīhuìr"
    assert unisci_accenti(parse_numeri("tian1 e2")) == "tiān'é"


def test_chiave_ignora_maiuscole_e_u():
    assert chiave(parse_numeri("Zhong1 guo2")) == chiave(accenti_da_spaziato("zhōng guó"))
    assert chiave(parse_numeri("lu:4")) == chiave(parse_numeri("lü4"))


def test_sillaba_valida():
    assert sillaba_valida("zhuang") and sillaba_valida("lv") and sillaba_valida("r")
    assert not sillaba_valida("zhuo1") and not sillaba_valida("dongx")


def test_dividi():
    from pinyin import dividi_accenti
    assert dividi_accenti("bàba", 2) == [("ba", 4), ("ba", 5)]
    assert dividi_accenti("xī'ān", 2) == [("xi", 1), ("an", 1)]
    assert dividi_accenti("Zhōngguó", 2) == [("Zhong", 1), ("guo", 2)]
    assert dividi_accenti("yīhuìr", 3) == [("yi", 1), ("hui", 4), ("r", 5)]
    # senza apostrofo, "fāngàn" si legge fān-gàn (fāng'àn avrebbe l'apostrofo)
    assert dividi_accenti("fāngàn", 2) == [("fan", 1), ("gan", 4)]
    assert dividi_accenti("kěnéng", 2) == [("ke", 3), ("neng", 2)]
