import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Sentence, Word } from "../src/data/types";

const leggi = <T,>(f: string, k: string): T[] => JSON.parse(readFileSync(`public/data/${f}`, "utf8"))[k];

describe("IPA nei dati", () => {
  it("ogni parola ha IPA: da Wiktionary o, se manca, a regole", () => {
    const words = leggi<Word>("words.json", "words");
    expect(words.length).toBeGreaterThan(11000);
    for (const w of words) {
      expect(w.ipa, w.id).toBeTruthy();
      expect(["wiktionary", "rules"], w.id).toContain(w.ipa_status);
    }
    const wik = words.filter((w) => w.ipa_status === "wiktionary").length;
    const reg = words.length - wik;
    expect(wik).toBeGreaterThan(11000);
    expect(reg).toBeLessThan(400);
  });
  it("esempi: Wiktionary (con i cambi di tono) e regole", () => {
    const words = leggi<Word>("words.json", "words");
    const ni = words.find((w) => w.id === "你好");
    expect(ni?.ipa_status).toBe("wiktionary");
    expect(ni?.ipa).toContain("xɑʊ̯");
    expect(ni?.ipa).toContain("⁻"); // 3+3: Wiktionary indica 214→35
    const ting = words.find((w) => w.id === "听");
    expect(ting?.ipa_status).toBe("rules");
    expect(ting?.ipa).toBe("tʰiŋ˥");
  });
  it("quasi tutte le frasi hanno IPA, le altre null", () => {
    const s = leggi<Sentence>("sentences.json", "sentences");
    const senza = s.filter((x) => !x.ipa);
    expect(senza.length).toBeLessThan(5);
    expect(s.find((x) => x.id === "t2")?.ipa).toContain("tɕʰy˥˩");
  });
});
