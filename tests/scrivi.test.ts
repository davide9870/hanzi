import { describe, expect, it } from "vitest";
import {
  buildChoices,
  checkTyped,
  chooseOutcome,
  drawOutcome,
  mergeStats,
  NO_STATS,
  similarity,
  suggestWriteGrade,
} from "../src/lib/scrivi";

describe("voto proposto per la scrittura", () => {
  it("senza aiuti: Bene", () => {
    expect(suggestWriteGrade(drawOutcome(NO_STATS))).toBe(3);
  });
  it("con un suggerimento: Difficile", () => {
    expect(suggestWriteGrade(drawOutcome({ ...NO_STATS, hints: 1 }))).toBe(2);
  });
  it("con un tratto sbagliato: Difficile", () => {
    expect(suggestWriteGrade(drawOutcome({ ...NO_STATS, mistakes: 2 }))).toBe(2);
  });
  it("con la soluzione mostrata: Di nuovo, anche se prima era andato bene", () => {
    expect(drawOutcome({ mistakes: 0, hints: 0, solutionShown: true })).toBe("failed");
    expect(suggestWriteGrade("failed")).toBe(1);
  });
  it("la soluzione batte i suggerimenti", () => {
    expect(drawOutcome({ mistakes: 3, hints: 2, solutionShown: true })).toBe("failed");
  });
  it("scelta o tastiera: giusta = Bene, sbagliata = Di nuovo", () => {
    expect(suggestWriteGrade(chooseOutcome(true))).toBe(3);
    expect(suggestWriteGrade(chooseOutcome(false))).toBe(1);
  });
  it("somma le statistiche dei caratteri di una parola", () => {
    const m = mergeStats([
      { mistakes: 1, hints: 0, solutionShown: false },
      { mistakes: 0, hints: 2, solutionShown: false },
    ]);
    expect(m).toEqual({ mistakes: 1, hints: 2, solutionShown: false });
    expect(drawOutcome(m)).toBe("helped");
    expect(mergeStats([NO_STATS, { ...NO_STATS, solutionShown: true }]).solutionShown).toBe(true);
    expect(mergeStats([])).toEqual(NO_STATS);
  });
});

describe("risposta con la tastiera cinese", () => {
  const w = { simp: "东西", trad: "東西" };
  it("accetta la parola giusta, anche con spazi", () => {
    expect(checkTyped("东西", w)).toBe(true);
    expect(checkTyped(" 东 西\n", w)).toBe(true);
  });
  it("rifiuta parole diverse, incomplete o vuote", () => {
    expect(checkTyped("东", w)).toBe(false);
    expect(checkTyped("西东", w)).toBe(false);
    expect(checkTyped("", w)).toBe(false);
    expect(checkTyped("   ", w)).toBe(false);
  });
  it("non accetta il tradizionale al posto del semplificato", () => {
    expect(checkTyped("東西", w)).toBe(false);
  });
});

describe("scegli tra simili", () => {
  const similar = { 东: ["车", "乐", "小"], 西: ["四", "回"], 学: ["字"] };
  it("somiglianza: uguali sono scartate, non simili anche", () => {
    expect(similarity("东西", "东西", similar)).toBeNull();
    expect(similarity("东西", "车西", similar)).not.toBeNull();
    expect(similarity("东西", "水西", similar)).toBeNull();
    expect(similarity("东", "东西", similar)).toBeNull();
  });
  it("più in alto nell'elenco = più simile", () => {
    expect(similarity("东", "车", similar)!).toBeGreaterThan(similarity("东", "小", similar)!);
  });
  const words = ["东", "车", "乐", "小", "四", "回", "水", "火", "东西", "车西", "学"];
  const rnd = () => 0.3;
  it("restituisce sei opzioni diverse, con la giusta presente", () => {
    const c = buildChoices("东", words, similar, rnd);
    expect(c.options).toHaveLength(6);
    expect(new Set(c.options).size).toBe(6);
    expect(c.options[c.correct]).toBe("东");
  });
  it("le sbagliate hanno lo stesso numero di caratteri", () => {
    const c = buildChoices("东西", [...words, "朋友", "老师", "学习", "今天", "明天"], similar, rnd);
    for (const o of c.options) expect([...o]).toHaveLength(2);
    expect(c.options).toHaveLength(6);
  });
  it("preferisce parole simili alle casuali", () => {
    const c = buildChoices("东", words, similar, rnd);
    expect(c.options).toEqual(expect.arrayContaining(["车", "乐", "小"]));
  });
  it("con pochi dati si arrangia comunque (meno di sei se non ci sono parole)", () => {
    const c = buildChoices("学", ["学", "水"], similar, rnd);
    expect(c.options[c.correct]).toBe("学");
    expect(new Set(c.options).size).toBe(c.options.length);
  });
});
