import { describe, expect, it } from "vitest";
import {
  checkPinyin,
  describeSyllable,
  parsePinyin,
  suggestGrade,
  toAccented,
  toNumbered,
  accentedSyllables,
} from "../src/lib/pinyin";

/** Scorciatoia: esito complessivo di una risposta. */
const outcome = (input: string, ...readings: string[]) => checkPinyin(input, readings).outcome;
/** Scorciatoia: esito sillaba per sillaba. */
const statuses = (input: string, ...readings: string[]) =>
  checkPinyin(input, readings).syllables.map((s) => s.status);

describe("lettura del pinyin scritto", () => {
  it("legge i numeri con lo spazio", () => {
    expect(parsePinyin("dong1 xi5")).toEqual([
      { syl: "dong", tone: 1 },
      { syl: "xi", tone: 5 },
    ]);
  });

  it("legge i numeri senza spazio", () => {
    expect(parsePinyin("dong1xi5")).toEqual(parsePinyin("dong1 xi5"));
  });

  it("legge gli accenti", () => {
    expect(parsePinyin("dōngxi")).toEqual(parsePinyin("dong1 xi5"));
  });

  it("senza numero né accento la sillaba ha il tono neutro", () => {
    expect(parsePinyin("dong1 xi")[1]).toEqual({ syl: "xi", tone: 5 });
  });

  it("lo 0 vale come tono neutro", () => {
    expect(parsePinyin("ma0")).toEqual([{ syl: "ma", tone: 5 }]);
  });

  it("ignora le maiuscole", () => {
    expect(parsePinyin("DŌNG XI")).toEqual(parsePinyin("dong1 xi5"));
    expect(parsePinyin("Zhong1guo2")).toEqual(parsePinyin("zhong1 guo2"));
  });

  it("divide le sillabe attaccate", () => {
    expect(parsePinyin("zhongguoren").map((s) => s.syl)).toEqual(["zhong", "guo", "ren"]);
  });

  it("preferisce ke+neng a ken+eng", () => {
    expect(parsePinyin("keneng").map((s) => s.syl)).toEqual(["ke", "neng"]);
  });

  it("legge xian come una sillaba e xi'an come due", () => {
    expect(parsePinyin("xian").map((s) => s.syl)).toEqual(["xian"]);
    expect(parsePinyin("xi'an").map((s) => s.syl)).toEqual(["xi", "an"]);
    expect(parsePinyin("xī’ān").map((s) => s.syl)).toEqual(["xi", "an"]);
  });

  it("accetta la ü scritta come ü, v o u:", () => {
    const nu3 = [{ syl: "nü", tone: 3 }];
    expect(parsePinyin("nü3")).toEqual(nu3);
    expect(parsePinyin("nv3")).toEqual(nu3);
    expect(parsePinyin("nu:3")).toEqual(nu3);
    expect(parsePinyin("nǚ")).toEqual(nu3);
    expect(parsePinyin("NǙ")).toEqual(nu3);
  });

  it("legge lüe4 in tutte le grafie, anche lue4", () => {
    const lue4 = [{ syl: "lüe", tone: 4 }];
    expect(parsePinyin("lüe4")).toEqual(lue4);
    expect(parsePinyin("lve4")).toEqual(lue4);
    expect(parsePinyin("lu:e4")).toEqual(lue4);
    expect(parsePinyin("lüè")).toEqual(lue4);
    expect(parsePinyin("lue4")).toEqual(lue4);
  });

  it("dopo j, q, x, y la ü vale come u", () => {
    expect(parsePinyin("qü4")).toEqual([{ syl: "qu", tone: 4 }]);
    expect(parsePinyin("xüe2")).toEqual([{ syl: "xue", tone: 2 }]);
  });

  it("riconosce la r dell'erhua", () => {
    expect(parsePinyin("yidianr").map((s) => s.syl)).toEqual(["yi", "dian", "r"]);
  });

  it("un numero staccato vale per la sillaba prima", () => {
    expect(parsePinyin("hao 3")).toEqual([{ syl: "hao", tone: 3 }]);
  });
});

describe("confronto con la lettura del dizionario", () => {
  it("risposta giusta con i numeri", () => {
    expect(outcome("dong1 xi5", "dong1 xi5")).toBe("correct");
  });

  it("risposta giusta con gli accenti", () => {
    expect(outcome("dōngxi", "dong1 xi5")).toBe("correct");
  });

  it("risposta giusta senza numero sul tono neutro", () => {
    expect(outcome("dong1xi", "dong1 xi5")).toBe("correct");
  });

  it("risposta giusta con apostrofo e maiuscole", () => {
    expect(outcome("Xī'ān", "Xi1 an1")).toBe("correct");
  });

  it("tono sbagliato su una sillaba", () => {
    expect(statuses("dong1 xi1", "dong1 xi5")).toEqual(["ok", "tone"]);
    expect(outcome("dong1 xi1", "dong1 xi5")).toBe("tone");
  });

  it("dimenticare il numero su un tono pieno è un errore di tono", () => {
    expect(statuses("dong xi5", "dong1 xi5")).toEqual(["tone", "ok"]);
  });

  it("sillaba sbagliata", () => {
    expect(statuses("dang1 xi5", "dong1 xi5")).toEqual(["syllable", "ok"]);
    expect(outcome("dang1 xi5", "dong1 xi5")).toBe("wrong");
  });

  it("sillaba sbagliata e tono sbagliato insieme valgono come sillaba sbagliata", () => {
    expect(outcome("dang1 xi1", "dong1 xi5")).toBe("wrong");
  });

  it("usa il pinyin del dizionario, non il cambio di tono: 你好 è ni3 hao3", () => {
    expect(outcome("ni3 hao3", "ni3 hao3")).toBe("correct");
    expect(statuses("ni2 hao3", "ni3 hao3")).toEqual(["tone", "ok"]);
  });

  it("不 e 一 si scrivono col tono del dizionario", () => {
    expect(outcome("bu4 shi4", "bu4 shi4")).toBe("correct");
    expect(outcome("bu2 shi4", "bu4 shi4")).toBe("tone");
    expect(outcome("yi1 ge4", "yi1 ge4")).toBe("correct");
  });

  it("nü3 contro nu3: la ü conta", () => {
    expect(outcome("nv3", "nu:3")).toBe("correct");
    expect(outcome("nu3", "nu:3")).toBe("wrong");
  });

  it("lüe4 contro le grafie del dizionario", () => {
    expect(outcome("lve4", "lu:e4")).toBe("correct");
    expect(outcome("lüè", "lu:e4")).toBe("correct");
  });

  it("xi'an scritto per 先 (xian1) è sbagliato", () => {
    expect(outcome("xi1'an1", "xian1")).toBe("wrong");
    expect(outcome("xi'an", "xian1")).toBe("wrong");
  });

  it("xian1 per 先 è giusto, xian scritto attaccato per 西安 si legge come xi+an", () => {
    expect(outcome("xian1", "xian1")).toBe("correct");
    expect(outcome("xīān", "Xi1 an1")).toBe("correct");
    expect(statuses("xian1", "Xi1 an1")).toEqual(["tone", "ok"]);
  });

  it("sillaba mancante", () => {
    expect(statuses("dong1", "dong1 xi5")).toEqual(["ok", "missing"]);
    expect(outcome("dong1", "dong1 xi5")).toBe("wrong");
  });

  it("sillaba in più", () => {
    expect(statuses("dong1 xi5 de5", "dong1 xi5")).toEqual(["ok", "ok", "extra"]);
  });

  it("risposta vuota è sbagliata", () => {
    expect(outcome("", "dong1 xi5")).toBe("wrong");
    expect(outcome("   ", "dong1 xi5")).toBe("wrong");
  });

  it("testo che non è pinyin è sbagliato", () => {
    expect(outcome("xyz", "dong1 xi5")).toBe("wrong");
  });

  it("accetta tutte le letture valide di una parola con più pronunce", () => {
    expect(outcome("hang2", "xing2", "hang2")).toBe("correct");
    expect(outcome("xing2", "xing2", "hang2")).toBe("correct");
    expect(checkPinyin("hang2", ["xing2", "hang2"]).reading).toBe("hang2");
  });

  it("con più letture confronta con la più vicina", () => {
    const r = checkPinyin("hang4", ["xing2", "hang2"]);
    expect(r.outcome).toBe("tone");
    expect(r.reading).toBe("hang2");
  });

  it("legge l'erhua", () => {
    expect(outcome("yi1dian3r", "yi1 dian3 r5")).toBe("correct");
  });

  it("parola di quattro sillabe tutta attaccata", () => {
    expect(outcome("yi1ban1lai2shuo1", "yi1 ban1 lai2 shuo1")).toBe("correct");
  });
});

describe("conversione tra numeri e accenti", () => {
  it("numeri → accenti", () => {
    expect(toAccented("dong1 xi5")).toBe("dōngxi");
    expect(toAccented("zhong1 guo2")).toBe("zhōngguó");
  });

  it("mette l'accento sulla vocale giusta", () => {
    expect(toAccented("hao3")).toBe("hǎo");
    expect(toAccented("gou3")).toBe("gǒu");
    expect(toAccented("gui4")).toBe("guì");
    expect(toAccented("liu2")).toBe("liú");
    expect(toAccented("xue2")).toBe("xué");
    expect(toAccented("nu:3")).toBe("nǚ");
    expect(toAccented("lu:e4")).toBe("lüè");
  });

  it("mette l'apostrofo davanti a a, o, e", () => {
    expect(toAccented("Xi1 an1")).toBe("xī'ān");
    expect(toAccented("Tian1 an1 men2")).toBe("tiān'ānmén");
  });

  it("dà una stringa per sillaba", () => {
    expect(accentedSyllables("dong1 xi5")).toEqual(["dōng", "xi"]);
  });

  it("accenti → numeri", () => {
    expect(toNumbered("dōngxi")).toBe("dong1 xi5");
    expect(toNumbered("nǚ")).toBe("nu:3");
  });
});

describe("voto proposto", () => {
  it("tutto giusto → Bene, Facile sotto i 3 secondi", () => {
    expect(suggestGrade("correct", 5000)).toBe(3);
    expect(suggestGrade("correct", 2000)).toBe(4);
  });

  it("solo errori di tono → Difficile", () => {
    expect(suggestGrade("tone", 1000)).toBe(2);
  });

  it("sillaba sbagliata o Non lo so → Di nuovo", () => {
    expect(suggestGrade("wrong", 1000)).toBe(1);
    expect(suggestGrade("unknown", 1000)).toBe(1);
  });
});

describe("testi dell'esito", () => {
  it("descrive ogni sillaba", () => {
    const r = checkPinyin("dong1 xi1", ["dong1 xi5"]);
    expect(r.syllables.map(describeSyllable)).toEqual(["giusto", "hai scritto 1° tono"]);
    const s = checkPinyin("dang1 xi", ["dong1 xi5"]);
    expect(describeSyllable(s.syllables[0])).toBe("sillaba diversa");
    const n = checkPinyin("dong1 xi", ["dong1 xi1"]);
    expect(describeSyllable(n.syllables[1])).toBe("hai scritto tono neutro");
  });
});
