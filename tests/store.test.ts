import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { DexieEventLog } from "../src/platform/dexie-log";
import { MemoryEventLog, type EventLog } from "../src/platform/eventlog";
import { BackupError, parseBackup } from "../src/store/backup";
import { EventStore } from "../src/store/progress";
import { DAY, MIN, NOW } from "./helpers";

let dbCount = 0;
const opened: DexieEventLog[] = [];
afterEach(() => {
  for (const l of opened.splice(0)) l.close();
});

/** Le stesse prove girano sull'archivio in memoria e su IndexedDB (Dexie). */
const backends: [string, () => EventLog][] = [
  ["memoria", () => new MemoryEventLog()],
  [
    "IndexedDB",
    () => {
      const l = new DexieEventLog(`test-${++dbCount}`);
      opened.push(l);
      return l;
    },
  ],
];

/** Una piccola storia di studio. */
function study(s: EventStore) {
  s.review({ word: "a", grade: 3, pinyin: "correct", ms: 2500, at: NOW });
  s.review({ word: "b", grade: 2, pinyin: "tone", ms: 4000, at: NOW + MIN });
  s.review({ word: "c", grade: 1, pinyin: "unknown", at: NOW + 2 * MIN });
  s.review({ word: "c", grade: 3, pinyin: "correct", at: NOW + 4 * MIN });
  s.review({ word: "a", grade: 4, pinyin: "correct", at: NOW + 3 * DAY });
}

for (const [name, makeLog] of backends) {
  describe(`EventStore (${name})`, () => {
    it("salva ogni risposta come evento e la ritrova riaprendo", async () => {
      const log = makeLog();
      const s = await EventStore.open(log);
      study(s);
      await s.flush();
      expect(await log.count()).toBe(5);
      const ev = (await log.all())[1];
      expect(ev).toMatchObject({ type: "review", word: "b", card: "recognize", grade: 2, pinyin: "tone", ms: 4000, device: s.device });

      const again = await EventStore.open(log);
      expect(again.device).toBe(s.device);
      expect(again.all()).toEqual(s.all());
      expect(again.eventCount()).toBe(5);
    });

    it("all'avvio usa la cache e applica solo gli eventi nuovi", async () => {
      const log = makeLog();
      const s = await EventStore.open(log);
      study(s);
      await s.flush(); // cache con 5 eventi
      s.review({ word: "b", grade: 3, at: NOW + 4 * DAY });
      await (s as unknown as { writing: Promise<void> }).writing; // scritto, ma cache vecchia
      expect((await log.loadCache())!.count).toBe(5);
      const again = await EventStore.open(log);
      expect(again.get("b")!.reps).toBe(2);
      expect(again.all()).toEqual(s.all());
    });

    it("ricalcola tutto se la cache non torna", async () => {
      const log = makeLog();
      const s = await EventStore.open(log);
      study(s);
      await s.flush();
      const expected = s.all();
      // una cache rovinata (conteggio sbagliato) viene ignorata
      const bad = (await log.loadCache())!;
      bad.count = 2;
      bad.cards = [];
      await log.saveCache(bad);
      expect((await EventStore.open(log)).all()).toEqual(expected);
    });

    it("cambiare la ritenzione ricalcola le scadenze (anche dopo la riapertura)", async () => {
      const log = makeLog();
      const s = await EventStore.open(log);
      study(s);
      const before = s.get("a")!.due;
      await s.setSetting("retention", 0.97);
      expect(s.settings.retention).toBe(0.97);
      expect(s.get("a")!.due).toBeLessThan(before);
      const again = await EventStore.open(log);
      expect(again.settings.retention).toBe(0.97);
      expect(again.get("a")!.due).toBe(s.get("a")!.due);
    });

    it("conta le parole nuove di oggi, i toni sbagliati e le parole difficili", async () => {
      const s = await EventStore.open(makeLog());
      study(s);
      expect(s.newIntroducedOn(NOW)).toBe(3);
      expect(s.recentToneErrors(NOW + DAY)).toEqual(["b"]);
      expect(s.recentToneErrors(NOW + 31 * DAY)).toEqual([]);
      expect(s.oftenForgotten()).toEqual([]);
      for (let i = 0; i < 4; i++) s.review({ word: "d", grade: 1, at: NOW + 5 * DAY + i * MIN });
      expect(s.oftenForgotten()).toEqual(["d"]);
    });

    it("salva le correzioni delle traduzioni", async () => {
      const log = makeLog();
      const s = await EventStore.open(log);
      s.editTranslation("a", "  cosa, oggetto ");
      s.editTranslation("a", "cosa");
      await s.flush();
      const again = await EventStore.open(log);
      expect(again.translation("a")).toBe("cosa");
      expect(again.translations()).toEqual(new Map([["a", "cosa"]]));
    });

    it("il commento è legato alla parola: ultimo vince, vuoto cancella, niente evento se uguale", async () => {
      const log = makeLog();
      const s = await EventStore.open(log);
      expect(s.comment("a")).toBe("");
      s.setComment("a", "  prima ");
      s.setComment("a", "prima"); // uguale: nessun evento
      s.setComment("a", "dopo");
      s.setComment("b", "altra");
      s.setComment("b", "");
      await s.flush();
      expect((await log.all()).filter((e) => e.type === "comment")).toHaveLength(4);
      const again = await EventStore.open(log);
      expect(again.comment("a")).toBe("dopo");
      expect(again.comment("b")).toBe("");
      expect(again.commentedWords()).toEqual(["a"]);
    });

    it("i commenti entrano nel backup e si uniscono (ultimo vince)", async () => {
      const a = await EventStore.open(makeLog());
      a.setComment("w", "dal Mac", NOW);
      await a.flush();
      const text = await a.exportBackup();
      const b = await EventStore.open(makeLog());
      b.setComment("w", "più vecchio", NOW - 5000);
      b.setComment("w", "più vecchio ancora", NOW - 9000);
      const r = await b.importBackup(text);
      expect(r.added).toBe(1);
      expect(b.comment("w")).toBe("dal Mac");
    });

    it("l'orologio non torna indietro: un evento nel passato va dopo l'ultimo", async () => {
      const log = makeLog();
      const s = await EventStore.open(log);
      s.review({ word: "a", grade: 3, at: NOW });
      s.review({ word: "b", grade: 3, at: NOW - DAY });
      await s.flush();
      const evs = await log.all();
      expect(evs.map((e) => e.at)).toEqual([NOW, NOW + 1]);
    });
  });

  describe(`Backup (${name})`, () => {
    it("esporta e reimporta: stesso stato su un dispositivo nuovo", async () => {
      const s = await EventStore.open(makeLog());
      study(s);
      s.editTranslation("a", "cosa");
      await s.setSetting("newPerDay", 30);
      const text = await s.exportBackup(NOW + 5 * DAY);
      const parsed = parseBackup(text);
      expect(parsed.events).toHaveLength(7);
      expect(parsed.exportedAt).toBe(new Date(NOW + 5 * DAY).toISOString());

      const other = await EventStore.open(makeLog());
      expect(other.device).not.toBe(s.device);
      const r = await other.importBackup(text);
      expect(r).toEqual({ added: 7, duplicates: 0, invalid: 0 });
      expect(other.all()).toEqual(s.all());
      expect(other.translation("a")).toBe("cosa");
      expect(other.settings.newPerDay).toBe(30);
    });

    it("importare due volte lo stesso backup non cambia niente", async () => {
      const s = await EventStore.open(makeLog());
      study(s);
      const text = await s.exportBackup();
      const r = await s.importBackup(text);
      expect(r).toEqual({ added: 0, duplicates: 5, invalid: 0 });
      expect(s.eventCount()).toBe(5);
    });

    it("unisce i progressi di due dispositivi senza perderne nessuno", async () => {
      const mac = await EventStore.open(makeLog());
      const phone = await EventStore.open(makeLog());
      mac.review({ word: "a", grade: 3, at: NOW });
      mac.review({ word: "a", grade: 3, at: NOW + 2 * DAY });
      phone.review({ word: "a", grade: 1, at: NOW + DAY }); // sul telefono, in mezzo
      phone.review({ word: "z", grade: 3, at: NOW + DAY + MIN });
      const fromPhone = await phone.exportBackup();
      const fromMac = await mac.exportBackup();

      const r = await mac.importBackup(fromPhone);
      expect(r.added).toBe(2);
      await phone.importBackup(fromMac);
      // entrambi hanno 4 eventi e lo stesso stato, calcolato nell'ordine giusto
      expect(mac.eventCount()).toBe(4);
      expect(mac.all()).toEqual(phone.all());
      expect(mac.get("a")!.reps).toBe(3);
      expect(mac.get("a")!.lapses).toBe(0); // "Di nuovo" in fase di apprendimento non è una ricaduta
      expect(mac.get("z")).toBeDefined();
    });

    it("dopo l'importazione si continua a studiare e tutto resta salvato", async () => {
      const log = makeLog();
      const s = await EventStore.open(log);
      const src = await EventStore.open(makeLog());
      study(src);
      await s.importBackup(await src.exportBackup());
      s.review({ word: "e", grade: 3, at: NOW + 10 * DAY });
      await s.flush();
      const again = await EventStore.open(log);
      expect(again.eventCount()).toBe(6);
      expect(again.all()).toEqual(s.all());
    });

    it("scarta gli eventi non validi e rifiuta i file che non sono backup", async () => {
      const s = await EventStore.open(makeLog());
      study(s);
      const data = JSON.parse(await s.exportBackup());
      data.events[0].grade = 9;
      data.events.push({ type: "review" });
      const other = await EventStore.open(makeLog());
      expect(await other.importBackup(JSON.stringify(data))).toEqual({ added: 4, duplicates: 0, invalid: 2 });

      await expect(other.importBackup("non è json")).rejects.toBeInstanceOf(BackupError);
      await expect(other.importBackup('{"events": []}')).rejects.toThrow("non è un backup di Hanzi");
      await expect(other.importBackup('{"format":"hanzi-backup","version":99,"events":[]}')).rejects.toThrow(
        "versione più nuova",
      );
      expect(other.eventCount()).toBe(4);
    });
  });
}

describe("file di backup", () => {
  it("è JSON leggibile, un evento per riga", async () => {
    const s = await EventStore.open(new MemoryEventLog());
    study(s);
    const text = await s.exportBackup(NOW);
    const data = JSON.parse(text);
    expect(data.format).toBe("hanzi-backup");
    expect(data.version).toBe(1);
    expect(data.device).toBe(s.device);
    expect(text.split("\n").filter((l) => l.includes('"type":"review"'))).toHaveLength(5);
  });
});
