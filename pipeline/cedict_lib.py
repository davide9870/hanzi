"""Lettura di CC-CEDICT (sources/cedict.txt.gz)."""
import gzip
import re
from dataclasses import dataclass, field
from functools import lru_cache

from comune import SOURCES
from pinyin import chiave, parse_numeri

_RIGA = re.compile(r"^(\S+) (\S+) \[([^\]]*)\] /(.*)/\s*$")
_RIMANDO = re.compile(r"^(old |archaic |)(variant of|erhua variant of|see |used in|surname |abbr\. for|"
                      r"Japanese variant of|Korean variant of)", re.I)


@dataclass
class Voce:
    trad: str
    simp: str
    sillabe: list            # [(base, tono)]
    defs: list = field(default_factory=list)

    @property
    def chiave(self) -> str:
        return chiave(self.sillabe)

    @property
    def nome_proprio(self) -> bool:
        """In CC-CEDICT i nomi propri hanno il pinyin con la maiuscola."""
        return any(b[:1].isupper() for b, _ in self.sillabe)

    @property
    def solo_rimandi(self) -> bool:
        """Vero se tutte le definizioni sono rimandi (variante di, cognome, usato in…)."""
        return all(_RIMANDO.match(d) for d in self.defs)

    @property
    def comune(self) -> bool:
        return not self.nome_proprio and not self.solo_rimandi


def _parse(riga: str):
    m = _RIGA.match(riga)
    if not m:
        return None
    trad, simp, pin, defs = m.groups()
    toks = pin.replace("·", " ").replace(",", " ").split()
    if any(not re.match(r"^[A-Za-z:]+[1-5]$", t) for t in toks):
        return None  # voci con lettere latine, numeri ecc.
    return Voce(trad, simp, parse_numeri(" ".join(toks)), [d for d in defs.split("/") if d])


@lru_cache(maxsize=1)
def carica() -> dict[str, list[Voce]]:
    """Dizionario: semplificato -> voci, nell'ordine di CC-CEDICT."""
    out: dict[str, list[Voce]] = {}
    with gzip.open(SOURCES / "cedict.txt.gz", "rt", encoding="utf-8") as f:
        for riga in f:
            if riga.startswith("#"):
                continue
            v = _parse(riga)
            if v and len(v.sillabe) == len(v.simp):
                out.setdefault(v.simp, []).append(v)
    return out
