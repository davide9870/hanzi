import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import type { Dataset, Word } from "../src/data/types";
import { applyCustom, buildCustomWord, checkCustomWord, searchWords } from "../src/lib/custom";
import { buildPlan } from "../src/lib/queue";
import { MemoryEventLog } from "../src/platform/eventlog";
import { invalidReason } from "../src/store/events";
import { parseBackup } from "../src/store/backup";
import { EventStore } from "../src/store/progress";
import { DAY, NOW } from "./helpers";

const W = (id: string, pinyin_num: string, en: string[], hsk: number | null = 1): Word => ({
  id,
  simp: id,
  pinyin: pinyin_num,
  pinyin_num,
  tones: [],
  readings_ok: [pinyin_num],
  chars: [],
  en,
  it: null,
  it_status: null,
  hsk,
  freq: null,
  pos: null,
  sentences: [],
});

function dataset(): Dataset {
  const words = new Map([
    ["你好", W("你好", "ni3 hao3", ["hello"])],
    ["你", W("你", "ni3", ["you"])],
    ["谢谢", W("谢谢", "xie4 xie5", ["thanks"])],
  ]);
  return { words, sentences: new Map(), decks: [{ id: "hsk1", kind: "hsk", name: "HSK 1", words: ["你好", "你", "谢谢"] }] };
}

const mem = () => EventStore.open(new MemoryEventLog());

describe("controllo di una parola custom", () => {
  const base = { it: "ciao", en: "" };
  it("accetta caratteri, pinyin con numeri o accenti e dà una sillaba per carattere", () => {
    for (const p of ["ni3 hao3", "nǐ hǎo", "ni3hao3", "Nǐhǎo"]) {
      const c = checkCustomWord({ ...base, simp: "你好", pinyin: p });
      expect(c.ok, p).toBe(true);
      expect(c.syllables.map((s) => s.syllable.tone)).toEqual([3, 3]);
      expect(c.syllables.map((s) => s.text)).toEqual(["nǐ", "hǎo"]);
    }
  });
  it("segnala sillabe inesistenti, conteggio sbagliato, caratteri non cinesi e campi vuoti", () => {
    expect(checkCustomWord({ ...base, simp: "你好", pinyin: "ni3 hxo3" }).errors[0]).toMatch(/non è una sillaba/);
    expect(checkCustomWord({ ...base, simp: "你好", pinyin: "ni3" }).errors[0]).toMatch(/2 caratteri ma 1 sillaba/);
    expect(checkCustomWord({ ...base, simp: "hello", pinyin: "ni3" }).errors[0]).toMatch(/solo caratteri cinesi/);
    expect(checkCustomWord({ ...base, simp: "", pinyin: "" }).errors).toHaveLength(2);
    expect(checkCustomWord({ simp: "你", pinyin: "ni3", it: "", en: "" }).errors[0]).toMatch(/significato/);
    expect(checkCustomWord({ ...base, simp: "西安", pinyin: "xian" }).ok).toBe(false);
    expect(checkCustomWord({ ...base, simp: "西安", pinyin: "xi'an" }).ok).toBe(true);
  });
  it("avvisa quando un tono non è scritto, ma lascia salvare", () => {
    const c = checkCustomWord({ ...base, simp: "东西", pinyin: "dong1 xi" });
    expect(c.ok).toBe(true);
    expect(c.warnings[0]).toMatch(/«xi»/);
    expect(c.syllables.map((s) => s.syllable.tone)).toEqual([1, 5]);
    expect(checkCustomWord({ ...base, simp: "东西", pinyin: "dong1 xi5" }).warnings).toEqual([]);
  });
  it("costruisce la parola nella forma dei dati", () => {
    const w = buildCustomWord({ id: "custom-w-1", simp: "女儿", pinyin: "nü3 er5", it: "figlia", en: "daughter; girl" })!;
    expect(w).toMatchObject({
      id: "custom-w-1",
      pinyin: "nǚ'er",
      pinyin_num: "nu:3 er5",
      tones: [3, 5],
      readings_ok: ["nu:3 er5"],
      en: ["daughter", "girl"],
      it: "figlia",
      it_status: "edited",
      custom: true,
    });
    expect(w.chars).toEqual([
      { c: "女", pinyin: "nǚ", tone: 3 },
      { c: "儿", pinyin: "er", tone: 5 },
    ]);
  });
});

describe("ricerca tra le parole", () => {
  const words = [...dataset().words.values()];
  it("trova per carattere, per pinyin senza toni e per significato", () => {
    expect(searchWords(words, "你好").map((w) => w.id)[0]).toBe("你好");
    expect(searchWords(words, "nihao").map((w) => w.id)).toEqual(["你好"]);
    expect(searchWords(words, "ni hao").map((w) => w.id)).toEqual(["你好"]);
    expect(searchWords(words, "ni3").map((w) => w.id).sort()).toEqual(["你", "你好"]);
    expect(searchWords(words, "thanks").map((w) => w.id)).toEqual(["谢谢"]);
    expect(searchWords(words, "")).toEqual([]);
  });
});

describe("mazzi e parole custom a eventi", () => {
  it("crea parola e mazzo, e li ritrova riaprendo l'archivio", async () => {
    const log = new MemoryEventLog();
    const s = await EventStore.open(log);
    const w = s.saveCustomWord({ simp: "加油", pinyin: "jia1 you2", it: "forza!", en: "come on" });
    const d = s.saveDeck({ name: "Il mio mazzo", words: ["你好", w, "你好"] });
    expect(w).toMatch(/^custom-w-/);
    expect(d).toMatch(/^custom-deck-/);
    expect(s.customDecks()).toEqual([{ id: d, name: "Il mio mazzo", words: ["你好", w] }]);
    await s.flush();

    const again = await EventStore.open(log);
    expect(again.customDecks()).toEqual(s.customDecks());
    expect(again.customWords()).toEqual(s.customWords());
  });

  it("vale l'ultima modifica; eliminare toglie mazzo e parola ma non i progressi", async () => {
    const s = await mem();
    const w = s.saveCustomWord({ simp: "加油", pinyin: "jia1 you2", it: "forza!", en: "" });
    const d = s.saveDeck({ name: "A", words: [w] });
    s.saveCustomWord({ id: w, simp: "加油", pinyin: "jia1 you2", it: "dai!", en: "" });
    s.saveDeck({ id: d, name: "B", words: [w, "你"] });
    expect(s.customWords()[0].it).toBe("dai!");
    expect(s.customDecks()[0]).toMatchObject({ name: "B", words: [w, "你"] });

    s.review({ word: w, grade: 3, at: NOW });
    s.deleteCustomWord(w);
    s.deleteDeck(d);
    expect(s.customWords()).toEqual([]);
    expect(s.customDecks()).toEqual([]);
    expect(s.get(w)).toBeDefined();
  });

  it("applyCustom aggiunge parole e mazzi ai dati e li toglie quando spariscono", async () => {
    const s = await mem();
    const data = dataset();
    const w = s.saveCustomWord({ simp: "加油", pinyin: "jia1 you2", it: "forza!", en: "" });
    const d = s.saveDeck({ name: "Mio", words: ["你好", w, "parola-che-non-c-e"] });
    applyCustom(data, s);
    expect(data.words.get(w)?.custom).toBe(true);
    expect(data.decks.map((x) => x.id)).toEqual([d, "hsk1"]);
    expect(data.decks[0]).toMatchObject({ kind: "custom", words: ["你好", w] });
    s.deleteCustomWord(w);
    applyCustom(data, s);
    expect(data.words.has(w)).toBe(false);
    expect(data.decks[0].words).toEqual(["你好"]);
    s.deleteDeck(d);
    applyCustom(data, s);
    expect(data.decks.map((x) => x.id)).toEqual(["hsk1"]);
  });

  it("il progresso è della parola: studiata in un mazzo, risulta studiata in tutti", async () => {
    const s = await mem();
    const data = dataset();
    const a = s.saveDeck({ name: "A", words: ["你好", "你"] });
    const b = s.saveDeck({ name: "B", words: ["你好", "谢谢"] });
    s.setSetting("activeDecks", [a, b]);
    applyCustom(data, s);
    s.review({ word: "你好", grade: 3, at: NOW });
    const plan = buildPlan(data.decks, s, NOW + DAY);
    const row = (id: string) => plan.rows.find((r) => r.deck.id === id)!;
    expect(row(a).started).toBe(1);
    expect(row(b).started).toBe(1);
    // 你好 non compare due volte tra le parole nuove.
    expect(plan.newIds.filter((x) => x === "你好")).toEqual([]);
    expect(plan.newIds.sort()).toEqual(["你", "谢谢"]);
    expect(plan.rows.find((r) => r.deck.id === "hsk1")!.active).toBe(false);
  });

  it("i mazzi custom si attivano e disattivano come gli altri", async () => {
    const s = await mem();
    const data = dataset();
    const d = s.saveDeck({ name: "A", words: ["你"] });
    applyCustom(data, s);
    expect(buildPlan(data.decks, s, NOW).rows.find((r) => r.deck.id === d)!.active).toBe(false);
    await s.setSetting("activeDecks", ["hsk1", d]);
    expect(buildPlan(data.decks, s, NOW).rows.find((r) => r.deck.id === d)!.active).toBe(true);
  });

  it("le parole senza tratti non portano la carta scrittura nella coda", async () => {
    const s = await mem();
    const data = dataset();
    s.review({ word: "你", grade: 3, at: NOW });
    s.review({ word: "你好", grade: 3, at: NOW });
    const plan = buildPlan(data.decks, s, NOW + 3 * DAY, {
      cards: ["recognize", "write"],
      skipWrite: (id) => id === "你",
    });
    expect(plan.dueCards.filter((c) => c.card === "write").map((c) => c.word)).toEqual(["你好"]);
  });

  it("gli eventi nuovi sono validi e quelli rotti vengono scartati", () => {
    const base = { id: "01995a4c-0000-7000-8000-000000000000", device: "d", at: 1 };
    expect(invalidReason({ ...base, type: "deck", deck: "custom-deck-1", name: "x", words: ["a"], deleted: false })).toBeNull();
    expect(invalidReason({ ...base, type: "deck", deck: "hsk1", name: "x", words: [], deleted: false })).toMatch(/id del mazzo/);
    expect(invalidReason({ ...base, type: "deck", deck: "custom-deck-1", name: "x", words: [1], deleted: false })).toMatch(/parole/);
    expect(
      invalidReason({ ...base, type: "customWord", word: "custom-w-1", simp: "你", pinyin: "ni3", it: "", en: "", deleted: false }),
    ).toBeNull();
    expect(
      invalidReason({ ...base, type: "customWord", word: "你", simp: "你", pinyin: "ni3", it: "", en: "", deleted: false }),
    ).toMatch(/id della parola/);
  });
});

describe("backup con mazzi e parole custom", () => {
  it("esporta e reimporta su un dispositivo nuovo: stessi mazzi e parole", async () => {
    const a = await mem();
    const w = a.saveCustomWord({ simp: "加油", pinyin: "jia1 you2", it: "forza!", en: "" });
    const d = a.saveDeck({ name: "Mio", words: ["你好", w] });
    a.review({ word: w, grade: 3, at: NOW });
    const text = await a.exportBackup();
    expect(parseBackup(text).events.map((e) => e.type).sort()).toEqual(["customWord", "deck", "review"]);

    const b = await mem();
    expect(await b.importBackup(text)).toEqual({ added: 3, duplicates: 0, invalid: 0 });
    expect(b.customDecks()).toEqual([{ id: d, name: "Mio", words: ["你好", w] }]);
    expect(b.customWords()).toEqual(a.customWords());
    expect(b.get(w)).toEqual(a.get(w));
    // Una seconda importazione non cambia niente.
    expect(await b.importBackup(text)).toEqual({ added: 0, duplicates: 3, invalid: 0 });
  });

  it("unisce due dispositivi: vale l'ultima modifica di ogni mazzo, e mazzi diversi restano entrambi", async () => {
    const mac = await mem();
    const phone = await mem();
    const d = mac.saveDeck({ name: "Comune", words: ["你"] });
    const dMac = mac.saveDeck({ name: "Solo Mac", words: [] });
    await phone.importBackup(await mac.exportBackup());
    // Più tardi il telefono rinomina il mazzo e ne crea un altro.
    await new Promise((r) => setTimeout(r, 5));
    phone.saveDeck({ id: d, name: "Comune (telefono)", words: ["你", "你好"] });
    const dPhone = phone.saveDeck({ name: "Solo telefono", words: ["谢谢"] });

    await mac.importBackup(await phone.exportBackup());
    await phone.importBackup(await mac.exportBackup());
    for (const s of [mac, phone]) {
      expect(s.customDecks().map((x) => x.id).sort()).toEqual([d, dMac, dPhone].sort());
      expect(s.customDecks().find((x) => x.id === d)).toMatchObject({ name: "Comune (telefono)", words: ["你", "你好"] });
    }
  });

  it("un mazzo eliminato su un dispositivo resta eliminato dopo l'unione", async () => {
    const mac = await mem();
    const phone = await mem();
    const d = mac.saveDeck({ name: "X", words: [] });
    await phone.importBackup(await mac.exportBackup());
    await new Promise((r) => setTimeout(r, 5));
    phone.deleteDeck(d);
    await mac.importBackup(await phone.exportBackup());
    expect(mac.customDecks()).toEqual([]);
  });

  it("riaprendo dalla cache lo stato dei mazzi è lo stesso che ricalcolando dagli eventi", async () => {
    const log = new MemoryEventLog();
    const s = await EventStore.open(log);
    const w = s.saveCustomWord({ simp: "加油", pinyin: "jia1 you2", it: "forza!", en: "" });
    s.saveDeck({ name: "Mio", words: [w] });
    await s.flush();
    const fromCache = await EventStore.open(log);
    await log.saveCache({ ...(await log.loadCache())!, v: 0 }); // cache vecchia: si ricalcola
    const replayed = await EventStore.open(log);
    expect(fromCache.customDecks()).toEqual(replayed.customDecks());
    expect(fromCache.customWords()).toEqual(replayed.customWords());
    expect(replayed.customWords()).toHaveLength(1);
  });
});
