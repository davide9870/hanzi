import { describe, expect, it } from "vitest";
import { MemoryBackupFolder } from "../src/platform/backupfolder";
import {
  autoBackupName,
  autoBackupTime,
  autoBackups,
  backupsToRemove,
  isBackupDue,
  lastBackupTime,
  runAutoBackup,
} from "../src/store/autobackup";
import { DAY, NOW } from "./helpers";

const source = { exportBackup: async () => '{"format":"hanzi-backup"}' };

describe("nomi dei backup automatici", () => {
  it("scrive data e ora locali e le rilegge", () => {
    const name = autoBackupName(NOW);
    expect(name).toBe("hanzi-auto-2026-12-15-1000.json");
    expect(autoBackupTime(name)).toBe(NOW);
  });
  it("ignora i file che non sono backup automatici", () => {
    expect(autoBackupTime("hanzi-backup-2026-12-15-1000.json")).toBeNull();
    expect(autoBackupTime("foto.jpg")).toBeNull();
    expect(autoBackups(["a.txt", "hanzi-auto-2026-01-01-0900.json", "hanzi-auto-2026-02-01-0900.json"])).toEqual([
      "hanzi-auto-2026-02-01-0900.json",
      "hanzi-auto-2026-01-01-0900.json",
    ]);
  });
});

describe("quando serve il backup", () => {
  it("senza backup è dovuto", () => {
    expect(isBackupDue([], NOW)).toBe(true);
  });
  it("non è dovuto se oggi ce n'è già uno", () => {
    expect(isBackupDue([autoBackupName(NOW - 3600_000)], NOW)).toBe(false);
  });
  it("è dovuto il giorno dopo", () => {
    expect(isBackupDue([autoBackupName(NOW - DAY)], NOW)).toBe(true);
    expect(lastBackupTime([autoBackupName(NOW - DAY), autoBackupName(NOW - 5 * DAY)])).toBe(
      autoBackupTime(autoBackupName(NOW - DAY)),
    );
  });
});

describe("rotazione degli ultimi 30", () => {
  const days = (n: number) => Array.from({ length: n }, (_, i) => autoBackupName(NOW - i * DAY));

  it("con 30 o meno non cancella niente", () => {
    expect(backupsToRemove(days(30))).toEqual([]);
    expect(backupsToRemove(days(5))).toEqual([]);
  });
  it("cancella i più vecchi oltre i 30", () => {
    const names = days(33);
    expect(backupsToRemove(names)).toEqual([names[30], names[31], names[32]]);
  });
  it("non tocca i file che non sono backup automatici", () => {
    const names = [...days(31), "mio-backup.json", "hanzi-backup-2020-01-01-0000.json"];
    expect(backupsToRemove(names)).toEqual([autoBackupName(NOW - 30 * DAY)]);
  });
  it("funziona anche con un limite diverso", () => {
    expect(backupsToRemove(days(4), 2)).toHaveLength(2);
  });
});

describe("runAutoBackup", () => {
  it("scrive il backup di oggi una volta sola", async () => {
    const folder = new MemoryBackupFolder();
    const r1 = await runAutoBackup(source, folder, NOW);
    expect(r1.written).toBe("hanzi-auto-2026-12-15-1000.json");
    expect(folder.files.get(r1.written!)).toContain("hanzi-backup");
    const r2 = await runAutoBackup(source, folder, NOW + 3600_000);
    expect(r2.written).toBeNull();
    expect(folder.files.size).toBe(1);
  });
  it("con force scrive anche se oggi c'è già un backup", async () => {
    const folder = new MemoryBackupFolder();
    await runAutoBackup(source, folder, NOW);
    const r = await runAutoBackup(source, folder, NOW + 3600_000, { force: true });
    expect(r.written).toBe("hanzi-auto-2026-12-15-1100.json");
    expect(folder.files.size).toBe(2);
  });
  it("dopo 40 giorni restano esattamente gli ultimi 30", async () => {
    const folder = new MemoryBackupFolder();
    folder.files.set("mio-backup.json", "{}");
    for (let i = 40; i >= 0; i--) await runAutoBackup(source, folder, NOW - i * DAY);
    const auto = autoBackups([...folder.files.keys()]);
    expect(auto).toHaveLength(30);
    expect(auto[0]).toBe(autoBackupName(NOW));
    expect(auto[29]).toBe(autoBackupName(NOW - 29 * DAY));
    expect(folder.files.has("mio-backup.json")).toBe(true);
  });
  it("se la scrittura fallisce non cancella niente", async () => {
    const folder = new MemoryBackupFolder();
    for (let i = 35; i >= 1; i--) folder.files.set(autoBackupName(NOW - i * DAY), "{}");
    const before = folder.files.size;
    folder.write = async () => {
      throw new Error("disco pieno");
    };
    await expect(runAutoBackup(source, folder, NOW)).rejects.toThrow("disco pieno");
    expect(folder.files.size).toBe(before);
  });
});
