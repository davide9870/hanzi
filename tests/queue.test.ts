import { describe, expect, it } from "vitest";
import type { Deck, Word } from "../src/data/types";
import { buildPlan, estimateMinutes, isDeckActive, meaning, sessionItems, sessionQueue } from "../src/lib/queue";
import { formatInterval } from "../src/store/progress";
import { DAY, memStore, MIN, NOW } from "./helpers";

const decks: Deck[] = [
  { id: "hsk1", kind: "hsk", name: "HSK 1", words: ["a", "b", "c"] },
  { id: "hsk2", kind: "hsk", name: "HSK 2", words: ["d", "e"] },
  { id: "freq-0001", kind: "freq", name: "1 – 500", words: ["a", "x"] },
];

describe("buildPlan", () => {
  it("rispetta il limite di parole nuove, in ordine di livello", async () => {
    const { store } = await memStore();
    const plan = buildPlan(decks, store, NOW, { newPerDay: 4 });
    expect(plan.newIds).toEqual(["a", "b", "c", "d"]);
    // "a" entra oggi da HSK 1 e sta anche in 1–500: conta anche lì
    expect(plan.rows.map((r) => r.newToday)).toEqual([3, 1, 1]);
    expect(plan.dueIds).toEqual([]);
  });

  it("usa il limite delle impostazioni (20 di base)", async () => {
    const big: Deck = { id: "hsk1", kind: "hsk", name: "HSK 1", words: Array.from({ length: 30 }, (_, i) => `w${i}`) };
    const { store } = await memStore();
    expect(buildPlan([big], store, NOW).newIds).toHaveLength(20);
    await store.setSetting("newPerDay", 5);
    expect(buildPlan([big], store, NOW).newIds).toHaveLength(5);
  });

  it("toglie dal budget le parole già iniziate oggi", async () => {
    const { store } = await memStore();
    store.review({ word: "a", grade: 3, pinyin: "correct", at: NOW - 60 * MIN });
    const plan = buildPlan(decks, store, NOW, { newPerDay: 3 });
    expect(plan.newIds).toEqual(["b", "c"]);
  });

  it("le parole iniziate ieri non tolgono budget a oggi", async () => {
    const { store } = await memStore();
    store.review({ word: "a", grade: 3, at: NOW - DAY });
    expect(store.newIntroducedOn(NOW)).toBe(0);
    expect(buildPlan(decks, store, NOW, { newPerDay: 2 }).newIds).toEqual(["b", "c"]);
  });

  it("mette tra i ripassi le carte scadute, le più scadute prima", async () => {
    const { store } = await memStore();
    store.review({ word: "b", grade: 1, at: NOW - 10 * MIN }); // scade 9 minuti fa
    store.review({ word: "a", grade: 1, at: NOW - 5 * MIN }); // scade 4 minuti fa
    store.review({ word: "c", grade: 3, at: NOW - 4 * MIN }); // più avanti
    const plan = buildPlan(decks, store, NOW, { newPerDay: 0 });
    expect(plan.dueIds).toEqual(["b", "a"]);
    expect(sessionQueue(plan)).toEqual(["b", "a"]);
    // "a" sta anche nel mazzo di frequenza: lì è contata, ma nella coda c'è una volta sola
    expect(plan.rows[2].due).toBe(1);
  });

  it("di base sono attivi solo i mazzi HSK", async () => {
    const { store } = await memStore();
    expect(buildPlan([decks[2]], store, NOW).newIds).toEqual([]);
    expect(isDeckActive(decks[0], store.settings)).toBe(true);
    expect(isDeckActive(decks[2], store.settings)).toBe(false);
  });

  it("prende parole nuove e ripassi solo dai mazzi attivi, una parola una volta", async () => {
    const { store } = await memStore();
    store.review({ word: "d", grade: 1, at: NOW - 10 * MIN });
    await store.setSetting("activeDecks", ["freq-0001", "hsk1"]);
    const plan = buildPlan(decks, store, NOW, { newPerDay: 10 });
    // "d" sta solo in HSK 2, disattivato: niente ripasso
    expect(plan.dueIds).toEqual([]);
    // "a" è sia in HSK 1 sia in 1–500: entra una volta sola
    expect(plan.newIds).toEqual(["a", "b", "c", "x"]);
    expect(plan.rows.map((r) => r.active)).toEqual([true, false, true]);
  });

  it("include le carte scrittura solo se richiesto", async () => {
    const { store } = await memStore();
    store.review({ word: "a", grade: 3, at: NOW - 2 * DAY });
    const later = NOW + 30 * DAY;
    expect(buildPlan(decks, store, later, { newPerDay: 0 }).dueCards).toEqual([{ word: "a", card: "recognize" }]);
    const both = buildPlan(decks, store, later, { newPerDay: 0, cards: ["recognize", "write"] });
    expect(both.dueCards.map((c) => c.card).sort()).toEqual(["recognize", "write"]);
    expect(both.dueIds).toEqual(["a"]);
  });
});

describe("testi", () => {
  it("formatta gli intervalli", () => {
    expect(formatInterval(60_000)).toBe("1 min");
    expect(formatInterval(3 * DAY)).toBe("3 giorni");
    expect(formatInterval(DAY)).toBe("1 giorno");
    expect(formatInterval(60 * DAY)).toBe("2 mesi");
    expect(formatInterval(400 * DAY)).toBe("1 anno");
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

describe("sessionItems", () => {
  const plan = {
    rows: [],
    dueIds: ["a", "b"],
    dueCards: [
      { word: "a", card: "recognize" as const },
      { word: "a", card: "write" as const },
      { word: "b", card: "recognize" as const },
    ],
    newIds: ["n"],
  };
  it("riconosci: ripassi del riconoscimento e nuove", () => {
    expect(sessionItems(plan, "recognize")).toEqual([
      { word: "a", card: "recognize" },
      { word: "b", card: "recognize" },
      { word: "n", card: "recognize" },
    ]);
  });
  it("scrivi: solo le carte scrittura in scadenza", () => {
    expect(sessionItems(plan, "write")).toEqual([{ word: "a", card: "write" }]);
  });
  it("alterna: prima la scrittura di una parola, poi il suo riconoscimento", () => {
    const items = sessionItems(plan, "mix");
    expect(items).toHaveLength(4);
    expect(items[0]).toEqual({ word: "a", card: "write" });
    expect(items.findIndex((i) => i.word === "a" && i.card === "recognize")).toBeGreaterThan(0);
  });
});
