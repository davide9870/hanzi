// Copia in public/data/strokes/ i dati dei tratti (hanzi-writer-data) dei soli
// caratteri che compaiono nelle parole dell'app, così l'app funziona offline
// senza includere i 9.500 caratteri del pacchetto (47 MB).
//
// Uso: node scripts/copia-tratti.mjs
import { copyFileSync, mkdirSync, readFileSync, existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const radice = join(dirname(fileURLToPath(import.meta.url)), "..");
const parole = JSON.parse(readFileSync(join(radice, "public/data/words.json"), "utf8"));
const lista = Array.isArray(parole) ? parole : (parole.words ?? Object.values(parole));
const caratteri = new Set(lista.flatMap((p) => [...p.simp]));

const da = join(radice, "node_modules/hanzi-writer-data");
const a = join(radice, "public/data/strokes");
mkdirSync(a, { recursive: true });
for (const f of readdirSync(a)) rmSync(join(a, f));
let n = 0;
const mancanti = [];
for (const c of [...caratteri].sort()) {
  const src = join(da, `${c}.json`);
  if (existsSync(src)) {
    copyFileSync(src, join(a, `${c}.json`));
    n++;
  } else mancanti.push(c);
}
console.log(`Copiati ${n} caratteri in public/data/strokes/.`);
if (mancanti.length) console.log(`Senza dati dei tratti: ${mancanti.join(" ")}`);
