import { describe, expect, it } from "vitest";
import type { Grade } from "../src/lib/pinyin";
import { uuidv7, type ProgressEvent, type ReviewEvent } from "../src/store/events";
import { cardKey, dayStart, nextDayStart, ProgressState } from "../src/store/scheduler";
import { DAY, MIN, NOW } from "./helpers";

function rev(word: string, grade: Grade, at: number, extra: Partial<ReviewEvent> = {}): ReviewEvent {
  return {
    id: uuidv7(at),
    device: "test",
    at,
    type: "review",
    word,
    card: "recognize",
    grade,
    pinyin: grade === 1 ? "wrong" : "correct",
    write: null,
    pronunciation: null,
    ms: 3000,
    ...extra,
  };
}

function setting(key: "retention" | "newPerDay", value: number, at: number): ProgressEvent {
  return { id: uuidv7(at), device: "test", at, type: "setting", key, value } as ProgressEvent;
}

describe("FSRS su una carta", () => {
  it("una parola nuova: Di nuovo torna tra 1 minuto, Bene tra 10", () => {
    const s = new ProgressState(0.9);
    const p = s.preview("w", "recognize", NOW);
    expect(p[1]).toBe(1 * MIN);
    expect(p[3]).toBe(10 * MIN);
    expect(p[4]).toBeGreaterThanOrEqual(DAY);
    expect(p[1] < p[2] && p[2] < p[3] && p[3] < p[4]).toBe(true);
  });

  it("le risposte giuste allungano gli intervalli", () => {
    const s = new ProgressState(0.9);
    let t = NOW;
    const gaps: number[] = [];
    for (let i = 0; i < 6; i++) {
      s.apply(rev("w", 3, t));
      const c = s.cards.get(cardKey("w", "recognize"))!;
      gaps.push(c.due - t);
      t = c.due;
    }
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1]);
    expect(gaps.at(-1)!).toBeGreaterThan(30 * DAY);
  });

  it("un errore dopo tanti ripassi conta come ricaduta e alza la difficoltà", () => {
    const s = new ProgressState(0.9);
    let t = NOW;
    for (let i = 0; i < 4; i++) {
      s.apply(rev("w", 3, t));
      t = s.cards.get(cardKey("w", "recognize"))!.due;
    }
    const before = s.cards.get(cardKey("w", "recognize"))!;
    s.apply(rev("w", 1, t));
    const after = s.cards.get(cardKey("w", "recognize"))!;
    expect(after.lapses).toBe(before.lapses + 1);
    expect(after.difficulty).toBeGreaterThan(before.difficulty);
    expect(after.phase).toBe("relearning");
    expect(after.due - t).toBeLessThan(DAY);
  });

  it("una ritenzione più alta dà intervalli più corti", () => {
    const due = (r: number) => {
      const s = new ProgressState(r);
      let t = NOW;
      for (let i = 0; i < 5; i++) {
        s.apply(rev("w", 3, t));
        t = s.cards.get(cardKey("w", "recognize"))!.due;
      }
      return t;
    };
    expect(due(0.95)).toBeLessThan(due(0.9));
    expect(due(0.9)).toBeLessThan(due(0.8));
  });
});

describe("carta scrittura", () => {
  it("si sblocca dopo il primo ripasso riuscito del riconoscimento, dal giorno dopo", () => {
    const s = new ProgressState(0.9);
    s.apply(rev("w", 1, NOW));
    expect(s.cards.has(cardKey("w", "write"))).toBe(false);
    s.apply(rev("w", 2, NOW + MIN));
    const w = s.cards.get(cardKey("w", "write"))!;
    expect(w.phase).toBe("new");
    expect(w.reps).toBe(0);
    expect(w.due).toBe(nextDayStart(NOW));
  });

  it("ha uno stato FSRS separato dal riconoscimento", () => {
    const s = new ProgressState(0.9);
    s.apply(rev("w", 3, NOW));
    s.apply(rev("w", 1, NOW + DAY, { card: "write", pinyin: null, write: "failed" }));
    expect(s.cards.get(cardKey("w", "write"))!.reps).toBe(1);
    expect(s.cards.get(cardKey("w", "recognize"))!.reps).toBe(1);
    expect(s.cards.get(cardKey("w", "write"))!.firstReview).toBe(NOW + DAY);
  });
});

describe("ricalcolo dagli eventi", () => {
  const events = [
    rev("a", 3, NOW),
    rev("b", 1, NOW + MIN),
    rev("a", 4, NOW + 2 * DAY),
    rev("b", 3, NOW + 2 * MIN),
    rev("c", 2, NOW + 3 * DAY, { pinyin: "tone" }),
    rev("a", 2, NOW + 9 * DAY, { pinyin: "tone" }),
  ];

  it("dà lo stesso risultato in qualsiasi ordine arrivino gli eventi", () => {
    const one = ProgressState.replay(events).snapshot();
    const two = ProgressState.replay([...events].reverse()).snapshot();
    const shuffled = [events[3], events[0], events[5], events[1], events[4], events[2]];
    expect(two).toEqual(one);
    expect(ProgressState.replay(shuffled).snapshot()).toEqual(one);
  });

  it("riprendere dalla cache e applicare il resto = ricalcolare tutto", () => {
    const sorted = [...events].sort((x, y) => x.at - y.at);
    for (let cut = 0; cut <= sorted.length; cut++) {
      // la cache passa da JSON come farebbe in un file
      const cache = JSON.parse(JSON.stringify(ProgressState.replay(sorted.slice(0, cut)).snapshot()));
      const resumed = ProgressState.fromSnapshot(cache);
      for (const e of sorted.slice(cut)) resumed.apply(e);
      expect(resumed.snapshot()).toEqual(ProgressState.replay(events).snapshot());
    }
  });

  it("ricorda l'ultimo errore di tono di ogni parola", () => {
    const s = ProgressState.replay(events);
    expect(Object.fromEntries(s.toneErrors)).toEqual({ c: NOW + 3 * DAY, a: NOW + 9 * DAY });
  });

  it("prende la ritenzione dall'ultima impostazione e la applica a tutta la storia", () => {
    const base = ProgressState.replay(events);
    const changed = ProgressState.replay([...events, setting("retention", 0.8, NOW + 10 * DAY), setting("retention", 0.95, NOW + 11 * DAY)]);
    expect(changed.retention).toBe(0.95);
    expect(changed.settings.retention).toBe(0.95);
    const due = (s: ProgressState) => s.cards.get(cardKey("a", "recognize"))!.due;
    expect(due(changed)).toBeLessThan(due(base));
  });

  it("vale l'ultima correzione della traduzione", () => {
    const tr = (it: string, at: number): ProgressEvent => ({ id: uuidv7(at), device: "x", at, type: "translation", word: "a", it });
    const s = ProgressState.replay([tr("dopo", NOW + 5), tr("prima", NOW)]);
    expect(s.translations.get("a")!.it).toBe("dopo");
  });
});

describe("giornata di studio", () => {
  it("comincia alle 4 di mattina", () => {
    const at = (h: number, m = 0) => new Date(2026, 11, 15, h, m).getTime();
    expect(dayStart(at(10))).toBe(at(4));
    expect(dayStart(at(4))).toBe(at(4));
    // a mezzanotte e mezza è ancora "ieri"
    expect(dayStart(at(0, 30))).toBe(new Date(2026, 11, 14, 4).getTime());
    expect(nextDayStart(at(23))).toBe(new Date(2026, 11, 16, 4).getTime());
  });
});
