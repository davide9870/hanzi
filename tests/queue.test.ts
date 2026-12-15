import { describe, expect, it } from "vitest";
import type { Deck, Word } from "../src/data/types";
import { buildPlan, estimateMinutes, meaning, sessionQueue } from "../src/lib/queue";
import { dayKey, formatInterval, MemoryStore } from "../src/store/progress";

const decks: Deck[] = [
  { id: "hsk1", kind: "hsk", name: "HSK 1", words: ["a", "b", "c"] },
  { id: "hsk2", kind: "hsk", name: "HSK 2", words: ["d", "e"] },
  { id: "freq-0001", kind: "freq", name: "1 – 500", words: ["a", "x"] },
];
const NOW = new Date(2026, 11, 15, 10).getTime();

describe("buildPlan", () => {
  it("rispetta il limite di parole nuove, in ordine di livello", () => {
    const plan = buildPlan(decks, new MemoryStore(), NOW, 4);
    expect(plan.newIds).toEqual(["a", "b", "c", "d"]);
    expect(plan.rows.map((r) => r.newToday)).toEqual([3, 1, 0]);
    expect(plan.dueIds).toEqual([]);
  });

  it("toglie dal budget le parole già iniziate oggi", () => {
    const s = new MemoryStore();
    s.review("a", 3, "correct", NOW);
    const plan = buildPlan(decks, s, NOW, 3);
    expect(plan.newIds).toEqual(["b", "c"]);
  });

  it("mette tra i ripassi le carte scadute, le più scadute prima", () => {
    const s = new MemoryStore();
    s.review("b", 1, "wrong", NOW - 10 * 60_000); // scade 9 minuti fa
    s.review("a", 1, "wrong", NOW - 5 * 60_000); // scade 4 minuti fa
    s.review("c", 3, "correct", NOW); // tra 3 giorni
    const plan = buildPlan(decks, s, NOW, 0);
    expect(plan.dueIds).toEqual(["b", "a"]);
    expect(sessionQueue(plan)).toEqual(["b", "a"]);
    // "a" sta in due mazzi ma conta una volta sola nella coda
    expect(plan.rows[2].due).toBe(1);
  });

  it("non assegna parole nuove ai mazzi di frequenza", () => {
    const plan = buildPlan([decks[2]], new MemoryStore(), NOW);
    expect(plan.newIds).toEqual([]);
  });
});

describe("MemoryStore", () => {
  it("conta ricadute ed errori di tono", () => {
    const s = new MemoryStore();
    s.review("a", 1, "tone", NOW);
    const c = s.review("a", 1, "wrong", NOW);
    expect(c).toMatchObject({ reps: 2, lapses: 2, toneErrors: 1 });
    expect(s.newIntroducedOn(dayKey(NOW))).toBe(1);
  });
});

describe("testi", () => {
  it("formatta gli intervalli", () => {
    expect(formatInterval(60_000)).toBe("1 min");
    expect(formatInterval(3 * 86_400_000)).toBe("3 giorni");
    expect(formatInterval(86_400_000)).toBe("1 giorno");
    expect(formatInterval(60 * 86_400_000)).toBe("2 mesi");
  });
  it("stima i minuti", () => {
    expect(estimateMinutes(46)).toBe(15);
    expect(estimateMinutes(1)).toBe(1);
  });
  it("mostra l'inglese se manca l'italiano", () => {
    const w = { it: null, it_status: null, en: ["thing", "stuff"] } as unknown as Word;
    expect(meaning(w)).toEqual({ text: "thing; stuff", lang: "en", machine: false });
  });
});
