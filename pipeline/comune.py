"""Percorsi e piccole funzioni condivise dagli script della pipeline."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCES = ROOT / "sources"
BUILD = ROOT / "build"
REPORT = ROOT / "report"
DATA = ROOT / "public" / "data"
PIPELINE = ROOT / "pipeline"


def leggi_json(p: Path):
    return json.loads(Path(p).read_text(encoding="utf-8"))


def scrivi_json(p: Path, dati, compatto: bool = False) -> None:
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    if compatto:
        testo = json.dumps(dati, ensure_ascii=False, separators=(",", ":"))
    else:
        testo = json.dumps(dati, ensure_ascii=False, indent=1)
    p.write_text(testo + "\n", encoding="utf-8")


def scrivi_report(nome: str, testo: str) -> None:
    REPORT.mkdir(exist_ok=True)
    (REPORT / nome).write_text(testo, encoding="utf-8")


def solo_hanzi(s: str) -> bool:
    """Vero se la stringa è fatta solo di caratteri cinesi (CJK)."""
    return bool(s) and all(
        "一" <= c <= "鿿" or "㐀" <= c <= "䶿" or "\U00020000" <= c <= "\U0002ffff"
        or c == "〇"
        for c in s
    )
