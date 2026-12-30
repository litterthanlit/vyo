// Vyo runs git inside the repo it draws, and that repo's config can name programs for git to run.
// Each hostile fixture is first proved live with plain git, then handed to the real CLI.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VYO = path.join(HERE, "..", "vyo.mjs");

const git = (dir, args, input) => spawnSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8", input });
const must = (dir, args, input) => {
  const r = git(dir, args, input);
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout;
};
const vyo = (...args) => spawnSync(process.execPath, [VYO, ...args], { encoding: "utf8" });
const slashes = (p) => p.replaceAll("\\", "/");

const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-git-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

const write = (root, files) => {
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), body);
  }
};

const makeRepo = (dir, files = { "a.js": "export const a = () => 1;\n" }) => {
  fs.mkdirSync(dir, { recursive: true });
  must(dir, ["init", "-q"]);
  write(dir, files);
  must(dir, ["add", "."]);
  must(dir, ["commit", "-q", "-m", "a"]);
  return dir;
};

/** A program that leaves a marker behind when git runs it. */
const trap = (base) => {
  const marker = path.join(base, "ran");
  const script = path.join(base, "trap.sh");
  fs.writeFileSync(script, `#!/bin/sh\necho ran > '${slashes(marker)}'\nexit 1\n`, { mode: 0o755 });
  return { marker, script: slashes(script) };
};

/** Proves the fixture is live: plain git runs the trap. Leaves no marker behind. */
const control = (dir, args, marker) => {
  git(dir, args);
  assert.ok(fs.existsSync(marker), "control: plain git should run the planted program, or this test proves nothing");
  fs.rmSync(marker);
};

const LOG = ["log", "-1", "--format=%h"];

/** Give HEAD a signature block and tell git which program checks it. */
const plantSignature = (repo, script) => {
  const sig = "gpgsig -----BEGIN PGP SIGNATURE-----\n \n iQEzBAABCAAdFiEE\n -----END PGP SIGNATURE-----\n";
  const commit = must(repo, ["cat-file", "commit", "HEAD"]).replace(/^(committer .*\n)/m, `$1${sig}`);
  const sha = must(repo, ["hash-object", "-t", "commit", "-w", "--stdin"], commit).trim();
  must(repo, ["update-ref", "HEAD", sha]);
  must(repo, ["config", "log.showSignature", "true"]);
  must(repo, ["config", "gpg.program", script]);
};

/** Mark a promisor remote, so a missing object makes git fetch it with the planted upload-pack. */
const plantPromisor = (repo, script) => {
  for (const [key, value] of [
    ["core.repositoryformatversion", "1"],
    ["extensions.partialClone", "origin"],
    ["remote.origin.promisor", "true"],
    ["remote.origin.url", slashes(path.join(repo, "..", "nowhere"))],
    ["remote.origin.uploadpack", script],
    ["protocol.file.allow", "always"],
  ]) must(repo, ["config", key, value]);
};

const removeObject = (repo, rev) => {
  const sha = must(repo, ["rev-parse", rev]).trim();
  fs.rmSync(path.join(repo, ".git", "objects", sha.slice(0, 2), sha.slice(2)), { force: true });
};

/** Facts from a harmless folder, so compose can be pointed at a hostile one with --repo. */
const factsIn = (base) => {
  const facts = path.join(base, "facts.json");
  const r = vyo("scan", path.join(HERE, "fixtures", "recipe"), "--out", facts);
  assert.equal(r.status, 0, r.stderr);
  return facts;
};

const compose = (base, facts, repo, extra = []) => {
  const out = path.join(base, "poster.json");
  // The facts are another folder's, which a tiles poster refuses, so this asks for a frame that takes only the commit.
  const r = vyo("compose", facts, ...(extra.includes("--frame") ? [] : ["--frame", "luminous"]), "--repo", repo, "--out", out, "--force", ...extra);
  return { ...r, product: r.status === 0 ? JSON.parse(fs.readFileSync(out, "utf8")).product : undefined };
};

test("compose reads the commit and date of an ordinary repo", (t) => {
  const base = tmp(t);
  const repo = makeRepo(path.join(base, "repo"));
  const [hash, date] = must(repo, ["log", "-1", "--format=%h %cs"]).trim().split(" ");
  const r = compose(base, factsIn(base), repo);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.product.commit, hash);
  assert.equal(r.product.date, date);
});

test("compose does not run a repo's signature program", (t) => {
  const base = tmp(t);
  const repo = makeRepo(path.join(base, "repo"));
  const { marker, script } = trap(base);
  plantSignature(repo, script);
  const hash = must(repo, ["-c", "log.showSignature=false", ...LOG]).trim();
  const facts = factsIn(base);
  control(repo, LOG, marker);
  for (const extra of [[], ["--frame", "cover"]]) {
    const r = compose(base, facts, repo, extra);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!fs.existsSync(marker), `compose ${extra.join(" ")} ran the signature program`);
    assert.equal(r.product.commit, hash);
  }
});

test("sketch does not run a repo's signature program when it re-derives the commit", (t) => {
  const base = tmp(t);
  const repo = makeRepo(path.join(base, "repo"));
  const { marker, script } = trap(base);
  plantSignature(repo, script);
  const hash = must(repo, ["-c", "log.showSignature=false", ...LOG]).trim();
  const spec = JSON.parse(fs.readFileSync(path.join(HERE, "..", "presets", "cover.json"), "utf8"));
  spec.product = { name: "Pantry", repo: "repo", date: "2026-01-01" };
  const out = path.join(repo, "vyo", "repo-poster.json");
  write(repo, { "vyo/repo-poster.json": JSON.stringify(spec) });
  control(repo, LOG, marker);
  const r = vyo("sketch", out);
  assert.ok(!fs.existsSync(marker), "sketch ran the signature program");
  assert.match(r.stdout, new RegExp(`set "commit": "${hash}"`), r.stdout + r.stderr);
});

test("compose does not fetch a missing commit through a repo's promisor remote", (t) => {
  const base = tmp(t);
  const repo = makeRepo(path.join(base, "repo"));
  const { marker, script } = trap(base);
  const facts = factsIn(base);
  plantPromisor(repo, script);
  removeObject(repo, "HEAD");
  control(repo, LOG, marker);
  const r = compose(base, facts, repo);
  assert.ok(!fs.existsSync(marker), "compose ran the remote's upload-pack");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.product.commit, undefined);
});

test("scan does not fetch a missing ignore file through a repo's promisor remote", (t) => {
  const base = tmp(t);
  const repo = makeRepo(path.join(base, "repo"), { "a.js": "export const a = 1;\n", "sub/.gitignore": "*.log\n" });
  const { marker, script } = trap(base);
  plantPromisor(repo, script);
  removeObject(repo, "HEAD:sub/.gitignore");
  must(repo, ["update-index", "--skip-worktree", "sub/.gitignore"]);
  fs.rmSync(path.join(repo, "sub", ".gitignore"));
  // Untracked: git only reads sub's ignore rules when there is something there to judge.
  write(repo, { "sub/z.js": "export const z = 2;\n" });
  control(repo, ["ls-files", "-co", "--exclude-standard"], marker);
  const out = path.join(base, "facts.json");
  const r = vyo("scan", repo, "--out", out);
  assert.ok(!fs.existsSync(marker), "scan ran the remote's upload-pack");
  assert.equal(r.status, 0, r.stderr);
  const files = Object.keys(JSON.parse(fs.readFileSync(out, "utf8")).files);
  assert.ok(files.includes("a.js") && files.includes("sub/z.js"), files.join(", "));
});

test("scan does not run a repo's file-monitor program", (t) => {
  const base = tmp(t);
  const repo = makeRepo(path.join(base, "repo"));
  const { marker, script } = trap(base);
  must(repo, ["config", "core.fsmonitor", script]);
  control(repo, ["ls-files", "-co", "--exclude-standard"], marker);
  const out = path.join(base, "facts.json");
  const r = vyo("scan", repo, "--out", out);
  assert.ok(!fs.existsSync(marker), "scan ran the file-monitor program");
  assert.equal(r.status, 0, r.stderr);
  const files = Object.keys(JSON.parse(fs.readFileSync(out, "utf8")).files);
  assert.ok(files.includes("a.js"), files.join(", "));
});

test("compose does not trust the config of a bare repo that arrived inside a clone", (t) => {
  const base = tmp(t);
  const bare = makeRepo(path.join(base, "bare"));
  const { marker, script } = trap(base);
  plantSignature(bare, script);
  must(bare, ["config", "core.bare", "true"]);
  const outer = path.join(base, "outer");
  for (const name of ["HEAD", "config", "objects", "refs"]) {
    fs.cpSync(path.join(bare, ".git", name), path.join(outer, "pkg", name), { recursive: true });
  }
  makeRepo(outer);
  must(base, ["clone", "-q", outer, "clone"]);
  const pkg = path.join(base, "clone", "pkg");
  const facts = factsIn(base);
  control(pkg, ["-c", "safe.bareRepository=all", ...LOG], marker);
  const r = compose(base, facts, pkg);
  assert.ok(!fs.existsSync(marker), "compose ran the signature program named by the embedded repo");
  assert.equal(r.status, 0, r.stderr);
  // Vyo refuses the repo outright, not only the one program planted here.
  assert.equal(r.product.commit, undefined);
});
