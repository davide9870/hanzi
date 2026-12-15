"""Conversione del pinyin tra la forma con gli accenti (dōngxi) e quella con i numeri (dong1 xi5).

Convenzioni usate in tutta l'app:
- tono 5 = tono neutro;
- la ü resta ü anche nella forma con i numeri ("nü3"); in ingresso si accettano anche "v" e "u:";
- le sillabe della forma con i numeri sono separate da uno spazio.
"""
import re
import unicodedata

TONI_ACCENTI = {"̄": 1, "́": 2, "̌": 3, "̀": 4}  # macron, acuto, caron, grave
ACCENTI_TONI = {v: k for k, v in TONI_ACCENTI.items()}
VOCALI = "aeiouü"

# Tutte le sillabe valide del mandarino standard (senza toni), più "r" dell'erizzazione.
_INIZIALI = ["b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x",
             "zh", "ch", "sh", "r", "z", "c", "s", "y", "w", ""]
SILLABE = set("""
a ai an ang ao ba bai ban bang bao bei ben beng bi bian biang biao bie bin bing bo bu ca cai can cang cao ce cei cen ceng
cha chai chan chang chao che chen cheng chi chong chou chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui
cun cuo da dai dan dang dao de dei den deng di dia dian diao die ding diu dong dou du duan dui dun duo e ei en eng er fa
fan fang fei fen feng fiao fo fou fu ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo ha
hai han hang hao he hei hen heng hm hng hong hou hu hua huai huan huang hui hun huo ji jia jian jiang jiao jie jin jing
jiong jiu ju juan jue jun ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo la lai lan lang
lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lü lüe m ma mai man mang mao me mei
men meng mi mian miao mie min ming miu mo mou mu n na nai nan nang nao ne nei nen neng ng ni nian niang niao nie nin ning
niu nong nou nu nuan nun nuo nü nüe o ou pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu qi qia qian
qiang qiao qie qin qing qiong qiu qu quan que qun ran rang rao re ren reng ri rong rou ru rua ruan rui run ruo sa sai san
sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo si
song sou su suan sui sun suo ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo wa wai wan
wang wei wen weng wo wu xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun ya yan yang yao ye yi yin ying yo
yong you yu yuan yue yun za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou
zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo r
""".split())


def normalizza_u(s: str) -> str:
    """Porta v, u: e U: alla forma ü."""
    return s.replace("u:", "ü").replace("U:", "Ü").replace("v", "ü").replace("V", "Ü")


def sillaba_da_accenti(s: str) -> tuple[str, int]:
    """'dōng' -> ('dong', 1); 'xi' -> ('xi', 5). Conserva la maiuscola iniziale."""
    d = unicodedata.normalize("NFD", s)
    tono = 5
    base = []
    for c in d:
        if c in TONI_ACCENTI:
            tono = TONI_ACCENTI[c]
        else:
            base.append(c)
    b = unicodedata.normalize("NFC", "".join(base))
    return b, tono


def _vocale_da_segnare(base: str) -> int:
    """Indice della vocale che porta l'accento (regole standard del pinyin)."""
    low = base.lower()
    for v in "ae":
        if v in low:
            return low.index(v)
    if "ou" in low:
        return low.index("o")
    for i in range(len(low) - 1, -1, -1):
        if low[i] in VOCALI:
            return i
    # sillabe senza vocale (m, n, ng, hm, hng, r): accento sulla prima consonante nasale
    for i, c in enumerate(low):
        if c in "mn":
            return i
    return -1


def sillaba_ad_accenti(base: str, tono: int) -> str:
    """('dong', 1) -> 'dōng'; tono 5 lascia la sillaba senza accento."""
    base = normalizza_u(base)
    if tono not in (1, 2, 3, 4):
        return base
    i = _vocale_da_segnare(base)
    if i < 0:
        return base
    return unicodedata.normalize("NFC", base[: i + 1] + ACCENTI_TONI[tono] + base[i + 1 :])


_NUM = re.compile(r"^([A-Za-züÜ:]+)([1-5])?$")


def parse_numeri(s: str) -> list[tuple[str, int]]:
    """'dong1 xi5' -> [('dong', 1), ('xi', 5)]. Senza numero vale il tono neutro."""
    out = []
    for tok in s.split():
        m = _NUM.match(tok)
        if not m:
            raise ValueError(f"sillaba non valida: {tok!r} in {s!r}")
        out.append((normalizza_u(m.group(1)), int(m.group(2) or 5)))
    return out


def numeri(sillabe: list[tuple[str, int]]) -> str:
    return " ".join(f"{b}{t}" for b, t in sillabe)


def accenti_da_spaziato(s: str) -> list[tuple[str, int]]:
    """'dōng xi' (sillabe separate da spazi) -> [('dong', 1), ('xi', 5)]."""
    return [sillaba_da_accenti(t) for t in s.split()]


def unisci_accenti(sillabe: list[tuple[str, int]]) -> str:
    """Scrive la parola come nei dizionari: sillabe unite, apostrofo davanti a a/e/o.

    [('xi', 1), ('an', 1)] -> "xī'ān"; [('yi',1),('hui',4),('r',5)] -> 'yīhuìr'.
    """
    parti = []
    for i, (b, t) in enumerate(sillabe):
        s = sillaba_ad_accenti(b, t)
        if i > 0 and b[:1].lower() in "aeo":
            s = "'" + s
        parti.append(s)
    return "".join(parti)


def chiave(sillabe: list[tuple[str, int]]) -> str:
    """Forma confrontabile: minuscole, ü normalizzata."""
    return " ".join(f"{normalizza_u(b).lower()}{t}" for b, t in sillabe)


def sillaba_valida(base: str) -> bool:
    return normalizza_u(base).lower() in SILLABE


def dividi_accenti(s: str, n: int | None = None) -> list[tuple[str, int]] | None:
    """Divide il pinyin unito ('bàba', "xī'ān") in sillabe. Con n, cerca esattamente n sillabe.

    Ritorna None se non trova una divisione valida.
    """
    s = s.replace("'", " ").replace("’", " ").replace("-", " ")
    parti = s.split()
    out: list[tuple[str, int]] = []
    for p in parti:
        r = _dividi_parola(p)
        if r is None:
            return None
        out.extend(r)
    if n is not None and len(out) != n:
        # prova divisioni alternative su tutta la stringa (solo se serve)
        tutte = _tutte_le_divisioni("".join(parti), n)
        return tutte
    return out


def _dividi_parola(p: str):
    def rec(i):
        if i == len(p):
            return []
        for j in range(min(len(p), i + 7), i, -1):  # sillaba più lunga possibile (6 lettere + accento)
            b, t = sillaba_da_accenti(p[i:j])
            if sillaba_valida(b) and _un_solo_accento(p[i:j]) and (i == 0 or not _inizia_con_aeo(b)):
                resto = rec(j)
                if resto is not None:
                    return [(b, t)] + resto
        return None
    return rec(0)


def _tutte_le_divisioni(p: str, n: int):
    def rec(i, k):
        if i == len(p):
            return [] if k == 0 else None
        if k == 0:
            return None
        for j in range(min(len(p), i + 7), i, -1):
            b, t = sillaba_da_accenti(p[i:j])
            if sillaba_valida(b) and _un_solo_accento(p[i:j]) and (i == 0 or not _inizia_con_aeo(b)):
                resto = rec(j, k - 1)
                if resto is not None:
                    return [(b, t)] + resto
        return None
    return rec(0, n)


def _un_solo_accento(s: str) -> bool:
    return sum(1 for c in unicodedata.normalize("NFD", s) if c in TONI_ACCENTI) <= 1


def _inizia_con_aeo(b: str) -> bool:
    """Dentro una parola, una sillaba che inizia con a/e/o è sempre preceduta dall'apostrofo."""
    return b[:1].lower() in "aeo"
