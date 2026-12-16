import { describe, expect, it } from "vitest";
import { calendar, dayKey, exerciseAccuracy, headline, level, streak, toneConfusion } from "../src/lib/stats";
import type { ProgressEvent, ReviewEvent } from "../src/store/events";
import { DAY, MIN, NOW } from "./helpers";

let n = 0;
function rev(at: number, extra: Partial<ReviewEvent> = {}): ReviewEvent {
  n++;
  return {
    type: "review",
    id: `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`,
    device: "d",
    at,
    word: "a",
    card: "recognize",
    grade: 3,
    pinyin: "correct",
    write: null,
    pronunciation: null,
    ms: 3000,
    ...extra,
  };
}

describe("giorni di fila", () => {
  it("senza ripassi è zero", () => {
    expect(streak([], NOW)).toEqual({ current: 0, record: 0 });
  });
  it("conta i giorni consecutivi fino a oggi e ricorda il record", () => {
    const ev = [0, 1, 2].map((d) => rev(NOW - d * DAY)).concat([10, 11, 12, 13, 14].map((d) => rev(NOW - d * DAY)));
    expect(streak(ev, NOW)).toEqual({ current: 3, record: 5 });
  });
  it("la serie non si interrompe se oggi non hai ancora studiato", () => {
    const ev = [1, 2].map((d) => rev(NOW - d * DAY));
    expect(streak(ev, NOW).current).toBe(2);
  });
  it("si interrompe dopo un giorno vuoto", () => {
    const ev = [2, 3].map((d) => rev(NOW - d * DAY));
    expect(streak(ev, NOW).current).toBe(0);
  });
  it("più ripassi nello stesso giorno contano una volta", () => {
    expect(streak([rev(NOW), rev(NOW + MIN)], NOW)).toEqual({ current: 1, record: 1 });
  });
  it("le 3 di notte appartengono alla giornata di studio precedente", () => {
    const threeAm = new Date(2026, 11, 15, 3).getTime();
    expect(dayKey(threeAm)).toBe("2026-12-14");
    expect(dayKey(NOW)).toBe("2026-12-15");
  });
});

describe("valori in alto", () => {
  it("conta i ripassi e i minuti di oggi", () => {
    const ev = [rev(NOW - MIN, { ms: 60_000 }), rev(NOW, { ms: 30_000 }), rev(NOW - DAY)];
    const h = headline(ev, NOW);
    expect(h.reviewsToday).toBe(2);
    expect(h.minutesToday).toBe(2); // 90 s → 2 min arrotondati
  });
  it("usa 20 secondi dove manca il tempo e almeno 1 minuto", () => {
    expect(headline([rev(NOW, { ms: null })], NOW).minutesToday).toBe(1);
    expect(headline([], NOW).minutesToday).toBe(0);
  });
  it("toni giusti: ignora sillabe sbagliate, non risposte e eventi vecchi", () => {
    const ev = [
      rev(NOW - 1 * DAY, { pinyin: "correct" }),
      rev(NOW - 2 * DAY, { pinyin: "correct" }),
      rev(NOW - 3 * DAY, { pinyin: "correct" }),
      rev(NOW - 4 * DAY, { pinyin: "tone" }),
      rev(NOW - 5 * DAY, { pinyin: "wrong" }),
      rev(NOW - 6 * DAY, { pinyin: "unknown" }),
      rev(NOW - 40 * DAY, { pinyin: "tone" }),
      rev(NOW - 7 * DAY, { card: "write", pinyin: null, write: "clean" }),
    ];
    const h = headline(ev, NOW);
    expect(h.tonePct).toBe(75);
    expect(h.toneSample).toBe(4);
  });
  it("senza risposte la percentuale dei toni è null", () => {
    expect(headline([], NOW).tonePct).toBeNull();
  });
});

describe("matrice dei toni", () => {
  it("conta solo gli scambi, mai la diagonale", () => {
    const ev = [
      rev(NOW, { word: "a", pinyin: "tone", tones: [[2, 1], [3, 3]] }),
      rev(NOW, { word: "b", pinyin: "tone", tones: [[2, 1]] }),
      rev(NOW, { word: "b", pinyin: "tone", tones: [[2, 1]] }),
      rev(NOW, { word: "c", pinyin: "tone", tones: [[5, 1]] }),
      rev(NOW, { word: "d" }), // evento vecchio, senza toni
    ];
    const c = toneConfusion(ev);
    expect(c.counts[1][0]).toBe(3);
    expect(c.counts[2][2]).toBe(0);
    expect(c.counts[4][0]).toBe(1);
    expect(c.top).toEqual({ expected: 2, written: 1, count: 3, words: ["a", "b"] });
  });
  it("senza errori non c'è confusione più frequente", () => {
    expect(toneConfusion([rev(NOW)]).top).toBeNull();
  });
  it("livelli di colore", () => {
    expect(level(0, 10)).toBe(0);
    expect(level(1, 10)).toBe(1);
    expect(level(5, 10)).toBe(2);
    expect(level(10, 10)).toBe(4);
    expect(level(3, 0)).toBe(0);
  });
});

describe("calendario", () => {
  it("ha 12 settimane da 7 giorni, da lunedì, e segna i giorni futuri", () => {
    const cal = calendar([rev(NOW), rev(NOW), rev(NOW - DAY)], NOW);
    expect(cal).toHaveLength(12);
    expect(cal.every((w) => w.length === 7)).toBe(true);
    // 15 dicembre 2026 è un martedì: è il secondo giorno dell'ultima settimana
    const last = cal[11];
    expect(last[1].key).toBe("2026-12-15");
    expect(last[1].count).toBe(2);
    expect(last[1].level).toBe(4);
    expect(last[0].count).toBe(1);
    expect(last[0].level).toBe(2);
    expect(last[2].future).toBe(true);
    expect(last[1].future).toBe(false);
    // la prima settimana comincia 11 settimane prima del lunedì 14
    expect(cal[0][0].key).toBe("2026-09-28");
  });
  it("senza ripassi tutti i livelli sono zero", () => {
    expect(calendar([], NOW).flat().every((d) => d.level === 0)).toBe(true);
  });
});

describe("risposte giuste per esercizio", () => {
  it("separa riconoscimento, scrittura e pronuncia", () => {
    const ev: ProgressEvent[] = [
      rev(NOW, { pinyin: "correct" }),
      rev(NOW, { pinyin: "tone" }),
      rev(NOW, { pinyin: "unknown" }),
      rev(NOW, { card: "write", pinyin: null, write: "clean" }),
      rev(NOW, { card: "write", pinyin: null, write: "helped" }),
      rev(NOW, { pronunciation: { understood: true, tones: ["ok", "ok"] } }),
      rev(NOW, { pronunciation: { understood: true, tones: ["ok", "wrong"] } }),
    ];
    const a = exerciseAccuracy(ev);
    expect(a.recognize).toEqual({ correct: 3, total: 5, pct: 60 });
    expect(a.write).toEqual({ correct: 1, total: 2, pct: 50 });
    expect(a.pronunciation).toEqual({ correct: 1, total: 2, pct: 50 });
  });
  it("senza risposte la percentuale è null", () => {
    expect(exerciseAccuracy([]).write.pct).toBeNull();
  });
});

describe("calendario del mese", () => {
  it("ha settimane complete da lunedì, segna oggi e conta i ripassi", async () => {
    const { monthCalendar } = await import("../src/lib/stats");
    const now = new Date(2026, 11, 16, 12).getTime(); // mercoledì 16 dicembre 2026
    const cal = monthCalendar([rev(now), rev(now)], now, 2026, 11);
    expect(cal.every((w) => w.length === 7)).toBe(true);
    const days = cal.flat();
    const today = days.find((d) => d.today)!;
    expect(today.key).toBe("2026-12-16");
    expect(today.count).toBe(2);
    expect(days.filter((d) => d.inMonth).length).toBe(31);
    expect(cal[0][0].key).toBe("2026-11-30"); // 1 dicembre 2026 è un martedì
  });
});
