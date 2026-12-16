import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Sentence, Word } from "../src/data/types";

const leggi = <T,>(f: string, k: string): T[] => JSON.parse(readFileSync(`public/data/${f}`, "utf8"))[k];

describe("IPA nei dati", () => {
  it("ogni parola ha IPA derivata dal pinyin", () => {
    const words = leggi<Word>("words.json", "words");
    expect(words.length).toBeGreaterThan(11000);
    for (const w of words) {
      expect(w.ipa, w.id).toBeTruthy();
      expect(w.ipa_status).toBe("rules");
    }
    const ni = words.find((w) => w.id === "你好");
    expect(ni?.ipa).toBe("ni˨˩˦ xɑʊ̯˨˩˦");
  });
  it("quasi tutte le frasi hanno IPA, le altre null", () => {
    const s = leggi<Sentence>("sentences.json", "sentences");
    const senza = s.filter((x) => !x.ipa);
    expect(senza.length).toBeLessThan(5);
    expect(s.find((x) => x.id === "t2")?.ipa).toContain("tɕʰy˥˩");
  });
});
