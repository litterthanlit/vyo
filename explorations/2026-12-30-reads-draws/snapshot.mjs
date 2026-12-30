// Reads the Vyo skill once and saves what the picture needs to data.json.
// Run it only to refresh the data: node snapshot.mjs <scan.json>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.resolve(HERE, "../../.cursor/skills/vyo");
const MARKS = [..."{}()[]<>/\\;:=*#+!?|\"`,^"];
// The file the left arm prints: the code that scans a repo, whitespace collapsed.
const TEXT_FILE = "tools/lib/scan/index.mjs";

const scan = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const files = Object.entries(scan.files).map(([file, { loc }]) => {
  const source = fs.readFileSync(path.join(SKILL, file), "utf8");
  return { file, folder: path.posix.dirname(file), loc, counts: MARKS.map((m) => source.split(m).length - 1) };
});

// The mark a file uses most beyond what the other files would predict (a standard score).
const sum = (list) => list.reduce((a, b) => a + b, 0);
const totals = MARKS.map((_, i) => sum(files.map((f) => f.counts[i])));
const all = sum(totals);
for (const f of files) {
  const own = sum(f.counts);
  const score = f.counts.map((n, i) => {
    const expected = (own * (totals[i] - n)) / (all - own);
    return (n - expected) / Math.sqrt(expected + 1);
  });
  f.mark = MARKS[score.indexOf(Math.max(...score))];
  delete f.counts;
}

const text = fs.readFileSync(path.join(SKILL, TEXT_FILE), "utf8").replace(/\s+/g, " ").trim();
const lines = sum(files.map((f) => f.loc));
const body = { scanHash: scan.hash, fileCount: files.length, lines, textFile: TEXT_FILE, text, files };
fs.writeFileSync(path.join(HERE, "data.json"), `${JSON.stringify(body, null, 1)}\n`);
console.log(`data.json: ${files.length} files, ${lines} lines`);
