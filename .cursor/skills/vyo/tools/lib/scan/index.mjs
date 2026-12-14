// scanRepo: repo directory -> FactsFile (CONTRACTS §2). Deterministic, read-only, no dependencies.
import path from "node:path";
import { factsHash } from "../hash.mjs";
import { listFiles, readSourceFiles } from "./files.mjs";
import { scanJs, stripPy, stripSql, prepareMdx } from "./tokenize.mjs";
import { buildPackageIndex, buildTsconfigResolver } from "./packages.mjs";
import { resolveAll } from "./imports.mjs";
import { FactSet } from "./facts.mjs";
import { detectFileRoutes, detectClientRoutes } from "./detect-routes.mjs";
import { detectPythonEndpoints } from "./detect-python.mjs";
import { detectHttpEndpoints } from "./detect-http.mjs";
import { detectTables } from "./detect-tables.mjs";
import { detectJobs } from "./detect-jobs.mjs";
import { detectServices } from "./detect-services.mjs";
import { computeAreas, areaFacts, areaId } from "./areas.mjs";
import { detectUses } from "./uses.mjs";
import { detectKit } from "./kit.mjs";
import { cmp, extname, pub, sortedUnique } from "./util.mjs";

const UNRESOLVED_CAP = 200;

// Replace raw entries as we go so the detector pipeline only retains normalized code.
function tokenize(sources, diag) {
  for (const [rel, f] of sources) {
    const ext = extname(rel);
    const text = f.text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    let code;
    let strings = [];
    try {
      if (ext === ".py") code = stripPy(text);
      else if (ext === ".sql") code = stripSql(text);
      else if (ext === ".mdx") code = scanJs(prepareMdx(text)).code;
      else if (ext === ".md") code = "";
      else {
        const r = scanJs(text);
        code = r.code;
        strings = r.strings;
      }
    } catch (e) {
      diag.errors.push(`tokenize ${rel}: ${e.message}`);
      code = text;
    }
    sources.set(rel, { code, strings, loc: f.loc, gen: f.gen });
  }
}

// Run detectors in dependency order. Jobs can claim endpoints before package
// collisions are split. References must use the final, disambiguated ids.
function detect(inputs, res, diag) {
  const { sources, pkgIndex } = inputs;
  const facts = new FactSet();
  const ctx = {
    ...inputs, facts,
    named: res.named, ext: res.ext, resolveSpec: res.resolveSpec,
  };
  const guard = (name, fn) => {
    const s = Date.now();
    try {
      return fn();
    } catch (e) {
      diag.errors.push(`${name}: ${e && e.stack ? e.stack.split("\n").slice(0, 2).join(" ") : e}`);
      return undefined;
    } finally {
      diag.ms[name] = Date.now() - s;
    }
  };
  guard("routes", () => detectFileRoutes(ctx));
  guard("clientRoutes", () => detectClientRoutes(ctx));
  guard("python", () => detectPythonEndpoints(ctx));
  guard("http", () => detectHttpEndpoints(ctx));
  const tables = guard("tables", () => detectTables(ctx)) || { drizzleVars: new Map(), pyClasses: new Map() };
  guard("jobs", () => detectJobs(ctx));
  const pkgUses = guard("services", () => detectServices(ctx)) || [];
  facts.splitPackageCollisions(pkgIndex.pkgOf);
  const baseFacts = facts.toFacts();

  const useSet = guard("uses", () => detectUses({ sources, facts: baseFacts, named: res.named, ...tables })) || new Set();
  for (const [f, id, via] of pkgUses) useSet.add(`${f}\0${id}\0${via}`);

  const uses = [...useSet].map((s) => s.split("\0"));
  uses.sort((a, b) => cmp(a[0], b[0]) || cmp(a[1], b[1]) || cmp(a[2], b[2]));
  return { baseFacts, uses };
}

function fileRecords({ sources, pkgIndex }, baseFacts, res) {
  const defines = new Map();
  for (const f of baseFacts) {
    if (!["screen", "endpoint", "table", "job"].includes(f.kind)) continue;
    for (const file of f.files) {
      if (!defines.has(file)) defines.set(file, []);
      defines.get(file).push(f.id);
    }
  }
  const { areaOfFile, areas } = computeAreas({ sources, pkgIndex, defines });
  const info = new Map();
  for (const [file, src] of sources) {
    const rec = { area: areaId(areaOfFile.get(file)), loc: src.loc };
    if (src.gen) rec.gen = 1;
    if (res.data.has(file)) rec.data = 1;
    if (defines.has(file)) rec.defines = defines.get(file).sort(cmp);
    info.set(file, rec);
  }
  const kit = detectKit({ imports: res.imports, info, pkgOf: pkgIndex.pkgOf });
  for (const k of kit) info.get(k).kit = 1;

  return { files: Object.fromEntries(info), areas };
}

export function scanRepoDetailed(dirArg) {
  const dir = path.resolve(dirArg);
  const diag = { errors: [], skipped: null, git: false, files: 0, ms: {} };
  const t0 = Date.now();
  const lap = (name, t) => (diag.ms[name] = Date.now() - t);

  let t = Date.now();
  const { paths: allPaths, git } = listFiles(dir);
  diag.git = git;
  const allPathSet = new Set(allPaths);
  const { files: sources, skipped, excluded } = readSourceFiles(dir, allPaths);
  diag.skipped = skipped;
  lap("read", t);

  t = Date.now();
  tokenize(sources, diag);
  diag.files = sources.size;
  lap("tokenize", t);

  t = Date.now();
  const repoName = path.basename(dir);
  const pkgIndex = buildPackageIndex(dir, allPaths);
  const tsconfig = buildTsconfigResolver(dir, allPathSet);
  const res = resolveAll({ sources, allPathSet, pkgIndex, tsconfig });
  lap("imports", t);
  diag.parseFailures = [...pkgIndex.failures, ...tsconfig.failures].sort(cmp);

  const inputs = { dir, allPaths, allPathSet, sources, pkgIndex, repoName };
  const { baseFacts, uses } = detect(inputs, res, diag);
  const { files, areas } = fileRecords(inputs, baseFacts, res);
  const allFacts = [...baseFacts, ...areaFacts(areas, repoName)].sort((a, b) => cmp(a.id, b.id));
  const pkgs = sortedUnique([...sources.keys()].map((f) => pub(pkgIndex.pkgOf(f))));
  const ranked = [...res.unresolved].sort((a, b) => b[1] - a[1] || cmp(a[0], b[0]));
  diag.unresolvedTotal = ranked.reduce((total, [, count]) => total + count, 0);
  diag.unresolvedTop = ranked.slice(0, 10);

  const body = {
    version: 1,
    empty: !allFacts.some((f) => f.kind !== "area"),
    repo: { name: repoName, packages: pkgs.length ? pkgs : ["."] },
    facts: allFacts,
    files,
    imports: res.imports,
    uses,
    unresolved: Object.fromEntries(ranked.slice(0, UNRESOLVED_CAP)),
    excluded,
  };
  const out = { ...body, hash: factsHash(body) };
  diag.ms.total = Date.now() - t0;
  return { facts: out, diag };
}

export function scanRepo(dir) {
  return scanRepoDetailed(dir).facts;
}
