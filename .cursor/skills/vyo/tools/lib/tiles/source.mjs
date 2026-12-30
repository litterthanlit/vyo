// compose reads the repo here, once, and saves what the poster needs: every unit with its folder, lines and mark, and
// one passage of source. Nothing after compose opens the repo. The files come from the scanner's own reader, so what
// `vyo scan` leaves out (.env, hidden folders, tests, vendored code) can never be read here.
import { factsHash, stableStringify } from "../hash.mjs";
import { listFiles, readSourceFiles } from "../scan/files.mjs";
import { cmp, countLoc, dirname, extname, pub } from "../scan/util.mjs";
import { countsFunctions, functionsOf } from "./functions.mjs";
import { MARKS } from "./marks.mjs";
import { secretAt } from "./secrets.mjs";
import { UNITS } from "./theme.mjs";
import { TilesFailure, sum } from "./util.mjs";

/** The counts a poster shows well, and what compose aims at when it groups. */
export const RANGE = [24, 260];
const AIM = 200;
/** Characters of source saved: more than the largest object holds, so the passage never runs out. */
export const SAVED = 3300;
const OPENING = 160; // what a passage must show before anything that looks like a secret cuts it short

/** The repo's source as the scan read it, or a failure naming the first difference. */
export function readRepo(dir, facts) {
  const { files } = readSourceFiles(dir, listFiles(dir).paths);
  const known = Object.keys(facts.files);
  const odd = [
    ...known.filter((f) => !files.has(f)).map((f) => `${f} is missing`),
    ...known.filter((f) => files.has(f) && files.get(f).loc !== facts.files[f].loc).map((f) => `${f} has ${files.get(f).loc} lines, not ${facts.files[f].loc}`),
    ...[...files.keys()].filter((f) => !Object.hasOwn(facts.files, f)).map((f) => `${f} is new`),
  ];
  if (odd.length) throw new TilesFailure(`${dir} is not the source this scan was made from: ${odd.length} file${odd.length === 1 ? " differs" : "s differ"} (${odd.slice(0, 3).join("; ")}). Point --repo at the scanned folder, or run vyo scan again and use the new facts file`);
  if (!known.length) throw new TilesFailure("the scan found no source files, so there is nothing to make tiles from");
  return files;
}

const filesOf = (sources) => [...sources].map(([path, f]) => ({ path, folder: pub(dirname(path)), lines: f.loc, source: f.text }));

function functionUnits(sources) {
  const used = [...sources].filter(([, f]) => f.loc);
  const other = used.find(([file]) => !countsFunctions(file));
  if (other) throw new TilesFailure(`functions are counted only in plain JavaScript and Python, and ${other[0]} is neither; use --unit file, block, line or folder`);
  return used.flatMap(([file, f]) => {
    try {
      return functionsOf(file, f.text).map((x) => ({ path: `${file}:${x.line} ${x.name}`, folder: file, lines: countLoc(x.source), source: x.source }));
    } catch (e) {
      throw new TilesFailure(`the functions in ${file} cannot be counted: ${e.message}; use --unit file, block, line or folder`);
    }
  });
}

/** Runs of lines with no blank line between them. */
const blockUnits = (sources) => [...sources].flatMap(([file, f]) => {
  const out = [];
  let run = null;
  f.text.split(/\r\n?|\n/).forEach((text, i) => {
    if (!countLoc(text)) { run = null; return; }
    if (!run) out.push((run = { path: `${file}:${i + 1}`, folder: file, lines: 0, source: "" }));
    run.lines++;
    run.source += `${text}\n`;
  });
  return out;
});

/** Each line that is not blank; its size is its length. */
const lineUnits = (sources) => [...sources].flatMap(([file, f]) =>
  f.text.split(/\r\n?|\n/).flatMap((text, i) => (countLoc(text) ? [{ path: `${file}:${i + 1}`, folder: file, lines: text.trim().length, source: text }] : [])));

/**
 * Folders, opened from the top: the folder with the most lines gives way to the folders in it while the count stays
 * under `most`. A folder not opened holds everything inside it, so every file is in exactly one.
 */
function folderUnits(files, most) {
  const node = (path, list) => ({ path, list, lines: sum(list.map((f) => f.lines)) });
  let open = [node(".", files)];
  const shut = new Set();
  for (;;) {
    const next = open.filter((n) => !shut.has(n)).sort((a, b) => b.lines - a.lines || cmp(a.path, b.path))[0];
    if (!next) break;
    const inner = new Map();
    for (const f of next.list) {
      const rest = next.path === "." ? f.path : f.path.slice(next.path.length + 1);
      const at = rest.indexOf("/");
      const into = at < 0 ? next.path : next.path === "." ? rest.slice(0, at) : `${next.path}/${rest.slice(0, at)}`;
      inner.set(into, [...(inner.get(into) ?? []), f]);
    }
    const parts = [...inner].map(([p, list]) => node(p, list));
    const own = parts.find((p) => p.path === next.path);
    if (own) shut.add(own);
    if (parts.length === 1 && own) { shut.add(next); continue; }
    if (open.length - 1 + parts.length > most) { shut.add(next); continue; }
    open = [...open.filter((n) => n !== next), ...parts];
  }
  return open.sort((a, b) => cmp(a.path, b.path)).map((n) => ({ path: n.path, folder: n.path.split("/").slice(0, 2).join("/"), lines: n.lines, source: n.list.map((f) => f.source).join("\n") }));
}

/** Neighbours in the list, `per` at a time; the last group may be smaller, so the caption says "up to". */
function grouped(units, of) {
  const per = Math.max(2, Math.ceil(units.length / AIM));
  const out = [];
  for (let i = 0; i < units.length; i += per) {
    const list = units.slice(i, i + per);
    out.push({ path: list.length > 1 ? `${list[0].path} to ${list.at(-1).path}` : list[0].path, folder: list[0].folder, lines: sum(list.map((u) => u.lines)), source: list.map((u) => u.source).join("\n") });
  }
  return { unit: "group", of, per, units: out };
}

/** What each tile stands for: the unit asked for, or the first that gives a count a poster shows well. */
function unitsFrom(sources, asked) {
  const files = filesOf(sources);
  const make = { file: () => files, function: () => functionUnits(sources), block: () => blockUnits(sources), line: () => lineUnits(sources), folder: () => folderUnits(files, AIM) };
  const [least, most] = RANGE;
  if (asked === "group") return grouped(files, "file");
  if (asked) {
    const units = make[asked]();
    if (!units.length) throw new TilesFailure(`the source has no ${UNITS[asked].noun}s to count; use another --unit`);
    return { unit: asked, units };
  }
  const good = (units) => units.length >= least && units.length <= most;
  if (good(files)) return { unit: "file", units: files };
  if (files.length > most) {
    const folders = make.folder();
    return good(folders) ? { unit: "folder", units: folders } : grouped(files, "file");
  }
  const tries = ["function", "block", "line"].flatMap((unit) => {
    try {
      return [{ unit, units: make[unit]() }];
    } catch (e) {
      if (e instanceof TilesFailure) return [];
      throw e;
    }
  }).filter((t) => t.units.length);
  const fits = tries.find((t) => good(t.units));
  if (fits) return fits;
  const many = tries.find((t) => t.units.length > most);
  if (many) return grouped(many.units, many.unit);
  return [{ unit: "file", units: files }, ...tries].reduce((a, b) => (b.units.length > a.units.length ? b : a));
}

const SIGNS = Object.keys(MARKS);
/** The mark a unit uses most beyond what the other units would predict (a standard score). */
function withMarks(units) {
  const place = new Map(SIGNS.map((m, i) => [m, i]));
  const counts = units.map((u) => {
    const n = SIGNS.map(() => 0);
    for (const ch of u.source) if (place.has(ch)) n[place.get(ch)]++;
    return n;
  });
  const totals = SIGNS.map((_, i) => sum(counts.map((c) => c[i])));
  const all = sum(totals);
  return units.map(({ path, folder, lines }, k) => {
    const own = sum(counts[k]);
    const score = counts[k].map((n, i) => {
      if (!n) return -Infinity;
      if (all === own) return n;
      const expected = (own * (totals[i] - n)) / (all - own);
      return (n - expected) / Math.sqrt(expected + 1);
    });
    const top = Math.max(...score);
    return { path, folder, lines, mark: top === -Infinity ? "-" : SIGNS[score.indexOf(top)] };
  });
}

/**
 * Source as the poster prints it: runs of space become one space, and characters the poster's typeface does not hold
 * (control characters, direction marks, emoji, scripts beyond Latin) are left out.
 */
export const plain = (text) => text.toWellFormed().replace(/[^\x20-\x7e\u00a1-\u00ac\u00ae-\u017f]+/gu, " ").replace(/ +/g, " ").trim();

const DEFINITION = /^[ \t]*(?:(?:export|default|public|private|protected|static|async|abstract|final|pub(?:\([a-z]+\))?)\s+)*(?:function|class|def|func|fn|interface|struct|trait|module|const \w+ = (?:async )?\()\b.*$/m;

/** The source from `start` in `file`, running on into the files after it, and over again when the repo is short. */
function passageFrom(sources, file, start) {
  const names = [...sources.keys()].filter((f) => sources.get(f).loc);
  const own = plain(sources.get(file).text);
  const at = own.indexOf(start);
  let text = own.slice(at);
  const bad = secretAt(text);
  if (bad >= 0) {
    if (bad < Math.min(OPENING, text.length)) return null;
    text = text.slice(0, bad).trimEnd();
  }
  const order = [...names.slice(names.indexOf(file) + 1), ...names.slice(0, names.indexOf(file) + 1)];
  for (let i = 0, added = 0; text.length < SAVED; i++) {
    if (i && i % order.length === 0) {
      if (!added) break;
      added = 0;
    }
    const more = plain(sources.get(order[i % order.length]).text);
    const cut = secretAt(more);
    const safe = (cut < 0 ? more : more.slice(0, cut)).trim();
    if (!safe) continue;
    // Joining two safe pieces must not make something that looks like a secret.
    if (secretAt(`${text.slice(-200)} ${safe.slice(0, SAVED)}`) >= 0) continue;
    text += ` ${safe}`;
    added += safe.length;
  }
  if (secretAt(text) >= 0) return null;
  return { file, from: start, text: text.slice(0, SAVED).trim() };
}

function passageOf(sources, asked) {
  if (asked.file !== undefined) {
    const file = asked.file.replace(/^\.\//, "");
    if (!sources.has(file)) throw new TilesFailure(`--passage ${asked.file} is not a file in the scan; use a path vyo show prints, relative to the repo`);
    const own = plain(sources.get(file).text);
    const start = asked.start === undefined ? opening(sources.get(file).text) : plain(asked.start);
    if (!start || !own.includes(start)) throw new TilesFailure(`${file} does not contain "${start}"; copy the passage's first words from the file`);
    const found = passageFrom(sources, file, start);
    if (!found) throw new TilesFailure(`the passage at "${start.slice(0, 40)}" in ${file} holds something that looks like a password or a key; pick another passage with --passage and --start`);
    return found;
  }
  const latin = (text) => plain(text).length / Math.max(1, text.replace(/\s+/g, " ").length);
  const ranked = [...sources].filter(([, f]) => f.loc).sort((a, b) => !!a[1].gen - !!b[1].gen || (extname(a[0]) === ".md") - (extname(b[0]) === ".md") || (latin(b[1].text) > 0.9) - (latin(a[1].text) > 0.9) || b[1].loc - a[1].loc || cmp(a[0], b[0]));
  for (const [file, f] of ranked) {
    const start = opening(f.text);
    const found = start && passageFrom(sources, file, start);
    if (found) return found;
  }
  throw new TilesFailure("no passage in this source is safe to print: every file opens with something that looks like a password or a key, or has no Latin text; name one with --passage <file> --start \"<its first words>\"");
}

/** The first words of a file's first definition, or of the file: enough of them to be found again. */
function opening(text) {
  const line = DEFINITION.exec(text);
  const from = plain(line ? text.slice(line.index, line.index + 400) : text.slice(0, 2000));
  return /^.{1,32}\S*/.exec(from)?.[0].trim() ?? "";
}

/** The data file: everything the poster takes from the repo, with its own hash. */
export function tilesData(dir, facts, { unit, passage = {} } = {}) {
  const sources = readRepo(dir, facts);
  const drawn = unitsFrom(sources, unit);
  const data = {
    version: 1,
    facts: facts.hash,
    repo: facts.repo.name,
    files: sources.size,
    lines: sum([...sources.values()].map((f) => f.loc)),
    unit: drawn.unit,
    ...(drawn.of ? { of: drawn.of, per: drawn.per } : {}),
    passage: passageOf(sources, passage),
    units: withMarks(drawn.units),
  };
  return { ...data, hash: factsHash(data) };
}

/** The data as text, one unit to a line, so a diff reads well. */
export function writeData(data) {
  const { units, ...head } = data;
  return `${stableStringify(head, 1).slice(0, -2)},\n "units": [\n${units.map((u) => `  ${stableStringify(u)}`).join(",\n")}\n ]\n}\n`;
}
