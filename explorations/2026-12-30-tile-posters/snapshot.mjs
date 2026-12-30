// Saves what a poster needs from a package: node snapshot.mjs <spec name> <package dir> <scan.json>
// The package is only read, never run.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { jsFunctions } from "./functions.mjs";
import { SHAPES } from "./engine/shapes.mjs";
import { assert, sum } from "./engine/util.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [name, dir, scanFile] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(path.join(HERE, `specs/${name}.json`), "utf8"));
const scan = JSON.parse(fs.readFileSync(scanFile, "utf8"));
const read = (file) => fs.readFileSync(path.join(dir, file), "utf8");
const MARKS = Object.keys(SHAPES);

let units = Object.entries(scan.files).map(([file, { loc }]) => ({ file, folder: path.posix.dirname(file), lines: loc, source: read(file) }));
// A package with few files can count its named functions instead (a callback without a name is part of the function around it); their folder is the file they live in.
if (spec.unit === "function") units = units.flatMap(({ file, source }) => jsFunctions(source).filter((f) => f.name).map((f) => ({ file: `${file}:${f.line} ${f.name}`, folder: file, lines: f.lines, source: f.source })));

// The mark a unit uses most beyond what the other units would predict (a standard score).
for (const u of units) u.counts = MARKS.map((m) => u.source.split(m).length - 1);
const totals = MARKS.map((_, i) => sum(units.map((u) => u.counts[i])));
const all = sum(totals);
units = units.map(({ file, folder, lines, counts }) => {
  const own = sum(counts);
  const score = counts.map((n, i) => {
    const expected = (own * (totals[i] - n)) / (all - own);
    return totals[i] ? (n - expected) / Math.sqrt(expected + 1) : -Infinity;
  });
  return { file, folder, lines, mark: MARKS[score.indexOf(Math.max(...score))] };
});
assert(units.length > 0, "something to draw");
const { from, file } = spec.passage;
const text = read(file).replace(/\s+/g, " ").trim();
const at = text.indexOf(from);
assert(at >= 0, `"${from}" is in ${file}`);
const body = { ...spec.source, scanHash: scan.hash, unit: spec.unit ?? "file", count: units.length, textFile: file, text: text.slice(at, at + 1200), units };
fs.writeFileSync(path.join(HERE, `data/${name}.json`), `${JSON.stringify(body, null, 1)}\n`);
console.log(`data/${name}.json: ${units.length} ${body.unit}s in ${new Set(units.map((u) => u.folder)).size} folders`);
