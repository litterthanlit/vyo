// Finds text that looks like a password, a key or a token, so a poster never prints one. It leans towards caution: a
// harmless string that looks like a secret only costs another choice of passage.
const SHAPES = [
  /-----BEGIN [A-Z ]*(?:PRIVATE KEY|CERTIFICATE)/,
  /\b(?:sk|pk|rk)[-_](?:live|test|proj|ant)[-_][\w-]{8,}/,
  /\bsk-[A-Za-z0-9]{16,}/,
  /\b(?:gh[pousr]_|github_pat_|glpat-|npm_|pypi-|xox[abeoprs]-|hf_|dop_v1_|shpat_)[\w-]{10,}/,
  /\b(?:AKIA|ASIA)[A-Z0-9]{12,}/,
  /\bAIza[\w-]{20,}/,
  /\beyJ[\w-]{8,}\.[\w-]{8,}/,
  /\bBearer\s+[\w.~+/-]{16,}/,
  // A name and a password inside an address.
  /\b[a-z][\w+.-]*:\/\/[^\s/:@"'`]+:[^\s/@"'`]+@/i,
  // password = "…", "apiKey": '…', and the like.
  /(?:passw(?:or)?d|passphrase|secret|token|credential|api[_-]?key|access[_-]?key|private[_-]?key|auth[_-]?key)\w*["'`\]]*\s*(?:=>|:=|[:=])\s*(?:[\w.]+\()?["'`][^"'`\s]{6,}["'`]/i,
  /\b(?:[A-Z][A-Z0-9]*_)*(?:PASSWORD|PASSWD|SECRET|TOKEN|API_?KEY|ACCESS_KEY|PRIVATE_KEY)\s*=\s*[^\s"'`,;(){}$<]{8,}/,
];
const LONG = /[A-Za-z0-9+/_=-]{24,}/g;

/** Whether a long run of letters and digits looks drawn at random. */
function random(run) {
  if (/^[0-9a-f-]{32,}$/i.test(run) && /\d/.test(run) && /[a-f]/i.test(run)) return true;
  if (!(/\d/.test(run) && /[a-z]/.test(run) && /[A-Z]/.test(run))) return false;
  const seen = {};
  for (const c of run) seen[c] = (seen[c] ?? 0) + 1;
  const bits = Object.values(seen).reduce((h, n) => h - (n / run.length) * Math.log2(n / run.length), 0);
  // Joined words change from letters to digits once or twice; a random string does so again and again.
  const turns = (run.match(/[a-z][A-Z0-9]|[A-Z][0-9]|[0-9][A-Za-z]/g) ?? []).length;
  return bits > 3.6 && turns > run.length / 5;
}

/** Where the first thing that looks like a secret starts in `text`, or -1. */
export function secretAt(text) {
  const hits = SHAPES.map((re) => text.search(re)).filter((i) => i >= 0);
  for (const m of text.matchAll(LONG)) if (random(m[0])) { hits.push(m.index); break; }
  return hits.length ? Math.min(...hits) : -1;
}
