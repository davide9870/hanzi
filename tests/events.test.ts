import { describe, expect, it } from "vitest";
import { compareEvents, invalidReason, sortKey, uuidv7 } from "../src/store/events";
import { NOW } from "./helpers";

const review = (over: Record<string, unknown> = {}) => ({
  id: uuidv7(NOW),
  device: "mac",
  at: NOW,
  type: "review",
  word: "w1",
  card: "recognize",
  grade: 3,
  pinyin: "correct",
  write: null,
  pronunciation: null,
  ms: 2100,
  ...over,
});

describe("uuidv7", () => {
  it("ha il formato di un UUID versione 7", () => {
    const id = uuidv7(NOW);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it("si ordina per ora", () => {
    expect(uuidv7(NOW) < uuidv7(NOW + 1)).toBe(true);
    expect(uuidv7(NOW + 1000) > uuidv7(NOW)).toBe(true);
  });
  it("è unico", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => uuidv7(NOW)));
    expect(ids.size).toBe(1000);
  });
});

describe("ordine degli eventi", () => {
  it("prima per ora, poi per id; la chiave testuale segue lo stesso ordine", () => {
    const a = { at: 5, id: "b" };
    const b = { at: 10, id: "a" };
    const c = { at: 10, id: "c" };
    expect([c, b, a].sort(compareEvents)).toEqual([a, b, c]);
    expect(sortKey(a) < sortKey(b) && sortKey(b) < sortKey(c)).toBe(true);
    expect(sortKey({ at: 9, id: "z" }) < sortKey({ at: 10, id: "a" })).toBe(true);
  });
});

describe("validazione", () => {
  it("accetta un evento giusto", () => {
    expect(invalidReason(review())).toBeNull();
    expect(invalidReason(review({ pinyin: "unknown" }))).toBeNull();
    expect(
      invalidReason({ id: uuidv7(), device: "d", at: 1, type: "translation", word: "w1", it: "cosa" }),
    ).toBeNull();
    expect(invalidReason({ id: uuidv7(), device: "d", at: 1, type: "setting", key: "retention", value: 0.85 })).toBeNull();
  });
  it("valida i commenti", () => {
    const c = (o: object) => ({ id: uuidv7(), device: "d", at: 1, type: "comment", word: "w1", text: "ciao", ...o });
    expect(invalidReason(c({}))).toBeNull();
    expect(invalidReason(c({ text: "" }))).toBeNull();
    expect(invalidReason(c({ text: 5 }))).toBe("commento non valido");
    expect(invalidReason(c({ word: "" }))).toBe("parola mancante");
  });
  it("rifiuta eventi rovinati", () => {
    expect(invalidReason(null)).toBe("non è un oggetto");
    expect(invalidReason(review({ id: "123" }))).toBe("id non valido");
    expect(invalidReason(review({ grade: 5 }))).toBe("voto non valido");
    expect(invalidReason(review({ card: "speak" }))).toBe("carta non valida");
    expect(invalidReason(review({ at: "ieri" }))).toBe("data non valida");
    expect(invalidReason(review({ type: "boh" }))).toBe("tipo di evento sconosciuto");
    expect(invalidReason({ id: uuidv7(), device: "d", at: 1, type: "setting", key: "retention", value: 2 })).toBe(
      "ritenzione non valida",
    );
  });
});
