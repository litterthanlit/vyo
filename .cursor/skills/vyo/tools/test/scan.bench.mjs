// Run with node tools/test/scan.bench.mjs. Keep timing thresholds out of CI.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scanRepoDetailed } from "../lib/scan/index.mjs";

const count = 1500;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-scan-"));
const repo = path.join(tmp, "vyo-bench"); // The folder name is part of the facts hash.
const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

try {
  fs.mkdirSync(repo);
  for (let i = 0; i < count; i++) {
    fs.writeFileSync(path.join(repo, `route${i}.js`),
      `import express from 'express'; const app = express(); app.get('/api/item${i}/:id', handler);\n`);
    fs.writeFileSync(path.join(repo, `client${i}.js`), `fetch('/api/item${i}/123');\n`);
  }

  const { hash } = scanRepoDetailed(repo).facts;
  const total = [];
  const uses = [];
  for (let i = 0; i < 11; i++) {
    const { diag, facts } = scanRepoDetailed(repo);
    assert.deepEqual(diag.errors, []);
    assert.equal(facts.hash, hash);
    assert.equal(facts.uses.length, count);
    total.push(diag.ms.total);
    uses.push(diag.ms.uses);
  }
  console.log({ endpoints: count, hash, medianScanMs: median(total), medianUsesMs: median(uses) });
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
