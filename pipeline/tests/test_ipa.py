import pytest

from ipa import ipa_da_numeri, ipa_frase, sillaba_ipa
from pinyin import SILLABE


@pytest.mark.parametrize("pinyin,atteso", [
    ("ni3 hao3", "ni˨˩˦ xɑʊ̯˨˩˦"),
    ("xue2", "ɕɥɛ˧˥"), ("ju1", "tɕy˥"), ("yu3", "y˨˩˦"), ("yuan2", "ɥɛn˧˥"),
    ("zhi1", "ʈʂɻ̩˥"), ("shi4", "ʂɻ̩˥˩"), ("ri4", "ɻ̩˥˩"), ("si4", "sɹ̩˥˩"),
    ("bo1", "pwo˥"), ("wo3", "wo˨˩˦"), ("you3", "joʊ̯˨˩˦"), ("weng1", "wɤŋ˥"),
    ("hao3 wan2 r5", "xɑʊ̯˨˩˦ wanɻ˧˥"),   # erizzazione: ɻ prima delle lettere di tono
    ("de5", "tɤ"),  # tono neutro: nessuna lettera di tono
    ("lü4", "ly˥˩"), ("nü3", "ny˨˩˦"), ("qun2", "tɕʰyn˧˥"), ("zhong1 guo2", "ʈʂʊŋ˥ kwo˧˥"),
])
def test_parole(pinyin, atteso):
    assert ipa_da_numeri(pinyin) == atteso


def test_ogni_sillaba_valida_ha_ipa():
    for s in SILLABE:
        out = sillaba_ipa(s, 2)
        assert out and "?" not in out


def test_frase():
    assert ipa_frase("Wǒ gāi qù shuìjiào le.") == "wo˨˩˦ kaɪ̯˥ tɕʰy˥˩ ʂweɪ̯˥˩ tɕjɑʊ̯˥˩ lɤ"
    assert ipa_frase("Xī'ān") == "ɕi˥ an˥"
    assert ipa_frase("「 xì 」 de dúyīn shì ㄒ ㄧ ˋ.") is None  # simboli non pinyin: meglio niente


def test_dati_prodotti_coerenti():
    import json
    from comune import DATA
    w = json.loads((DATA / "words.json").read_text())["words"]
    assert all(x["ipa"] and x["ipa_status"] == "rules" for x in w)
    assert all(len(x["ipa"].replace("ɻ̩", "x").split()) >= 1 for x in w)
