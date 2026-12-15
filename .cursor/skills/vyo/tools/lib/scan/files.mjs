// File listing, exclusion rules, reading, LOC and generated-file detection (CONTRACTS §2.2).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { basename, cmp, countLoc, dirname, extname } from "./util.mjs";

export const SOURCE_EXT = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".vue", ".svelte", ".astro",
  ".py", ".go", ".rb", ".rs", ".php", ".java", ".kt", ".swift", ".sql", ".prisma", ".mdx",
  ".cs", ".c", ".h", ".cpp", ".cc", ".cxx", ".hpp", ".hh", ".dart", ".scala", ".ex", ".exs", ".lua", ".zig",
]);
// Files whose `import` lines are parsed JS-style. .mdx is content, but its ESM blocks are code.
export const JS_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".vue", ".svelte", ".astro", ".mdx"]);

export const MAX_BYTES = 512 * 1024;
export const MAX_FILES = 20000;

// Never source, at any depth: tests, caches, installed packages, this skill's own output folder.
const ALWAYS_EXCLUDED_DIRS = new Set([
  "node_modules", "vyo", "venv", ".venv", "__pycache__", "site-packages", "bower_components",
  "__tests__", "tests", "test", "e2e", "cypress", "playwright",
]);
// Build output, vendored code and served assets: excluded only where they are output, directly under the
// repo root or a package root. `internal/build/b.go` is source; `dist/` and `apps/web/dist/` are not.
const OUTPUT_DIRS = new Set(["dist", "build", "_build", "out", "coverage", "vendor", "public", "static", "assets"]);
// Output directories that are build output only for specific toolchains (e.g., Rust Cargo / Java Maven `target/`).
const TARGET_MANIFESTS = new Set(["Cargo.toml", "pom.xml"]);

export const MANIFESTS = new Set([
  "package.json", "pyproject.toml", "setup.py", "setup.cfg", "requirements.txt", "Pipfile", "go.mod",
  "Cargo.toml", "Gemfile", "composer.json", "pom.xml", "build.gradle", "build.gradle.kts", "Package.swift",
  "pubspec.yaml", "mix.exs", "build.sbt", "build.zig",
]);

// Skipped while walking / listing: these directories never hold anything we read.
const NEVER_WALK = new Set(["node_modules", ".git", "__pycache__", "site-packages", "bower_components", ".venv", "venv", ".next", ".nuxt", ".svelte-kit", ".turbo", ".vercel"]);

// The repo root and every directory holding a manifest: where an output folder is plausibly output.
export function packageRoots(paths) {
  const roots = new Set([""]);
  const targetRoots = new Set();
  for (const p of paths) {
    const b = basename(p);
    if (!MANIFESTS.has(b)) continue;
    const d = dirname(p);
    roots.add(d);
    if (TARGET_MANIFESTS.has(b)) targetRoots.add(d);
  }
  roots.targetRoots = targetRoots;
  return roots;
}

function commonDir(a, b) {
  const x = a.split("/");
  const y = b.split("/");
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  return x.slice(0, i).join("/");
}

// Why a repo-relative path is outside the "kept source files" set, or null when it is kept.
// The reason names the folder or file kind, for example "build/" or "test files".
export function excludeReason(rel, roots) {
  const segs = rel.split("/");
  const file = segs[segs.length - 1];
  for (let i = 0; i < segs.length - 1; i++) {
    const s = segs[i];
    if (s.startsWith(".")) return `${segs.slice(0, i + 1).join("/")}/ (hidden)`;
    if (ALWAYS_EXCLUDED_DIRS.has(s)) return `${s}/`;
    if (OUTPUT_DIRS.has(s) && roots.has(segs.slice(0, i).join("/"))) return `${s}/`;
    if (s === "target" && roots.targetRoots?.has(segs.slice(0, i).join("/"))) return "target/";
  }
  if (file.startsWith(".")) return "dotfiles";
  if (
    /\.(test|spec)\.[^/]+$/.test(file) ||
    /^(test_.*|.*_test)\.py$/.test(file) ||
    file === "conftest.py" ||
    /_test\.(go|rb|exs|dart)$/.test(file) ||
    /_spec\.rb$/.test(file) ||
    /Tests?\.(java|kt|cs|php)$/.test(file)
  ) return "test files";
  if (/\.config\.[^/]+$/.test(file) || /\.d\.[cm]?ts$/.test(file)) return "config and declaration files";
  return null;
}

function gitOutput(dir, args) {
  return execFileSync(
    "git",
    ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-C", dir, ...args],
    { encoding: "utf8", maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] },
  );
}

// List every file in the repo (unfiltered), sorted. Uses git within a work tree, else walks.
export function listFiles(dir, { useGit = true } = {}) {
  if (useGit) {
    try {
      const inside = gitOutput(dir, ["rev-parse", "--is-inside-work-tree"]).trim() === "true";
      if (inside) {
        const raw = gitOutput(dir, ["ls-files", "-co", "--exclude-standard", "-z", "--", "."]);
        const paths = raw.split("\0").filter(Boolean);
        return { paths: [...new Set(paths)].sort(cmp), git: true };
      }
    } catch {
      // not a git work tree (or git unavailable): fall through to the walk
    }
  }
  const paths = [];
  const walk = (rel) => {
    let entries;
    try {
      entries = fs.readdirSync(path.join(dir, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.isSymbolicLink()) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (NEVER_WALK.has(e.name)) continue;
        walk(r);
      } else if (e.isFile()) paths.push(r);
    }
  };
  walk("");
  return { paths: paths.sort(cmp), git: false };
}

const GEN_DIR = /(^|\/)(__generated__|generated|\.generated)(\/|$)/;
const MIGRATION_DIR = /(^|\/)(migrations|migration|alembic\/versions)(\/|$)/;
const GEN_NAME = /(\.gen\.|\.generated\.|\.pb\.|_pb2?(_grpc)?\.|\.g\.dart$|routeTree\.gen)/;
const GEN_HEAD = /@generated|auto-?generated|automatically generated|do not edit|do not modify|generated by|code generated|this file was generated|generated file|autogenerated/i;

// Generated files keep their place in `files` but never count toward LOC or kit detection.
export function detectGen(rel, text) {
  if (GEN_NAME.test(basename(rel)) || GEN_DIR.test(dirname(rel) + "/") || MIGRATION_DIR.test(dirname(rel) + "/")) return true;
  const ext = extname(rel);
  if (ext === ".mdx" || ext === ".md") return false; // prose: markdown headings start with "#", paragraphs are long lines
  const head = text
    .slice(0, 700)
    .split("\n")
    .slice(0, 10)
    .filter((l) => /^\s*(\/\/|\/\*|\*|#|--|<!--|"""|')/.test(l))
    .join("\n");
  if (GEN_HEAD.test(head)) return true;
  // a minified bundle: a huge line, or very long lines on average
  let longest = 0;
  let run = 0;
  let lines = 1;
  const lim = Math.min(text.length, 200000);
  for (let i = 0; i < lim; i++) {
    if (text.charCodeAt(i) === 10) {
      if (run > longest) longest = run;
      run = 0;
      lines++;
    } else run++;
  }
  if (run > longest) longest = run;
  return longest > 20000 || (lim > 8000 && lim / lines > 400);
}

const SKILL_REPO_SIGNAL = /(^|\/)(skills\/.*\.md|SKILL\.md)$/i;
const SKILL_MD_PATH = /(^|\/)(skills\/.*\.md|SKILL\.md)$/i;
const SKILL_EXTRA_MD_PATH = /(^|\/)(docs|examples)\/.*\.md$/i;
const SKILL_BOILERPLATE_MD = /^(readme|license|changelog|release-notes)\.md$/i;

// Read the kept source files. Skips files over MAX_BYTES, binary files and anything unreadable.
// Returns { files: Map<rel,{text,loc,gen}>, skipped: {big,binary,unreadable,capped},
// excluded: {files,lines,by:{reason:{files,lines}},hidden?:{reason:commonDir}} } where `excluded` counts the
// source-extension files the rules dropped and `hidden` names, per hidden folder, the deepest folder holding all of them.
export function readSourceFiles(dir, paths) {
  const skipped = { big: 0, binary: 0, unreadable: 0, capped: 0 };
  const excluded = { files: 0, lines: 0, by: {} };
  const roots = packageRoots(paths);
  let candidates = [];
  for (const rel of paths) {
    if (!SOURCE_EXT.has(extname(rel))) continue;
    const reason = excludeReason(rel, roots);
    if (!reason) {
      candidates.push(rel);
      continue;
    }
    let lines = 0;
    try {
      const abs = path.join(dir, rel);
      const st = fs.lstatSync(abs);
      if (st.isFile() && st.size <= MAX_BYTES) lines = countLoc(fs.readFileSync(abs, "utf8"));
    } catch {
      // unreadable: counted as a file with no lines
    }
    if (reason.endsWith("/ (hidden)")) {
      const hidden = (excluded.hidden ??= {});
      const d = dirname(rel);
      const prev = hidden[reason];
      hidden[reason] = prev === undefined ? d : commonDir(prev, d);
    }
    const by = (excluded.by[reason] ??= { files: 0, lines: 0 });
    by.files++;
    by.lines += lines;
    excluded.files++;
    excluded.lines += lines;
  }
  const traditionalCount = candidates.length;
  let isSkillsRepo = false;
  let hasRootSkill = false;
  for (const rel of paths) {
    if (extname(rel) !== ".md" || excludeReason(rel, roots)) continue;
    if (SKILL_REPO_SIGNAL.test(rel)) {
      isSkillsRepo = true;
      if (/^skill\.md$/i.test(rel)) hasRootSkill = true;
    }
  }
  if (isSkillsRepo) {
    const includeExtraDocs = traditionalCount < 5;
    for (const rel of paths) {
      if (extname(rel) !== ".md" || excludeReason(rel, roots)) continue;
      if (SKILL_BOILERPLATE_MD.test(basename(rel))) continue;
      const keep =
        SKILL_MD_PATH.test(rel) ||
        (hasRootSkill && /^references\/.*\.md$/i.test(rel)) ||
        (includeExtraDocs && SKILL_EXTRA_MD_PATH.test(rel));
      if (keep) candidates.push(rel);
    }
    candidates.sort(cmp);
  }
  if (candidates.length > MAX_FILES) {
    skipped.capped = candidates.length - MAX_FILES;
    candidates = candidates
      .map((p) => [p, p.split("/").length])
      .sort((a, b) => a[1] - b[1] || cmp(a[0], b[0]))
      .slice(0, MAX_FILES)
      .map((x) => x[0])
      .sort(cmp);
  }
  const files = new Map();
  for (const rel of candidates) {
    const abs = path.join(dir, rel);
    try {
      const st = fs.lstatSync(abs);
      if (!st.isFile()) continue;
      if (st.size > MAX_BYTES) {
        skipped.big++;
        continue;
      }
      const buf = fs.readFileSync(abs);
      if (buf.subarray(0, 8000).includes(0)) {
        skipped.binary++;
        continue;
      }
      const text = buf.toString("utf8");
      files.set(rel, { text, loc: countLoc(text), gen: detectGen(rel, text) });
    } catch {
      skipped.unreadable++;
    }
  }
  return { files, skipped, excluded };
}

// Read a small non-source file (package.json, tsconfig.json, vercel.json, …). null when missing/unreadable.
export function readSmall(dir, rel) {
  try {
    const abs = path.join(dir, rel);
    const st = fs.lstatSync(abs);
    if (!st.isFile() || st.size > 2 * 1024 * 1024) return null;
    return fs.readFileSync(abs, "utf8");
  } catch {
    return null;
  }
}
