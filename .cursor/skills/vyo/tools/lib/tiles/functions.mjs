// Finds every named function in plain JavaScript and Python by reading the text, never by running it. A language
// whose functions cannot be counted exactly this way (TypeScript, JSX, Go …) is not offered: compose then draws
// another unit. A file that does not read cleanly throws, which also takes functions off the table.
import { extname } from "../scan/util.mjs";
import { stripPy } from "../scan/tokenize.mjs";

const JS = new Set([".js", ".mjs", ".cjs"]);
export const countsFunctions = (file) => JS.has(extname(file)) || extname(file) === ".py";

const NAME = "[A-Za-z_$#][\\w$]*";
// The words that stand before "(…) {" without being a name, and those a regular expression may follow.
const CONTROL = new Set(["if", "for", "while", "switch", "catch", "with", "function"]);
const KEYWORDS = new Set("if for while switch catch with return typeof instanceof in of new delete void throw case do else yield await function super import export default extends".split(" "));

/** `source` with comments, strings, regular expressions and template text blanked, offsets kept. */
export function blankJs(source) {
  const out = source.split("");
  const blank = (from, to) => { for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " "; };
  const parens = [];
  const templates = [];
  let depth = 0;
  let prev = ""; // the last token: a word, or one punctuation character
  let last = ""; // the one before it
  let headed = false; // the ")" just read closed an if, for, while or with
  const stop = (what, at) => { throw new Error(`${what} never closes (line ${source.slice(0, at).split("\n").length})`); };
  const template = (from) => {
    let k = from;
    while (k < source.length && source[k] !== "`") {
      if (source[k] === "\\") k++;
      else if (source[k] === "$" && source[k + 1] === "{") {
        blank(from, k + 2);
        templates.push(depth);
        depth = 0;
        prev = "{";
        return k + 2;
      }
      k++;
    }
    if (k >= source.length) stop("a template string", from);
    blank(from, k);
    prev = '"';
    return k + 1;
  };
  for (let i = source.startsWith("#!") ? source.indexOf("\n") : 0; i >= 0 && i < source.length;) {
    const c = source[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "/" && source[i + 1] === "/") {
      let end = source.indexOf("\n", i);
      if (end < 0) end = source.length;
      blank(i, end);
      i = end;
      continue;
    }
    if (c === "/" && source[i + 1] === "*") {
      const end = source.indexOf("*/", i + 2);
      if (end < 0) stop("a comment", i);
      blank(i, end + 2);
      i = end + 2;
      continue;
    }
    if (c === '"' || c === "'") {
      let end = i + 1;
      while (end < source.length && source[end] !== c) {
        if (source[end] === "\n") stop("a string", i);
        end += source[end] === "\\" ? 2 : 1;
      }
      if (end >= source.length) stop("a string", i);
      blank(i + 1, end);
      out[i] = out[end] = '"';
      last = prev;
      prev = '"';
      i = end + 1;
      continue;
    }
    if (c === "`") { i = template(i + 1); continue; }
    if (c === "/") {
      const value = prev === ")" ? !headed : prev === "]" || prev === '"' || (/^[\w$#]/.test(prev) && !(KEYWORDS.has(prev) && last !== "."));
      if (!value) {
        let end = i + 1;
        let set = false;
        while (end < source.length && (set || source[end] !== "/")) {
          if (source[end] === "\n") stop("a regular expression", i);
          if (source[end] === "[") set = true;
          if (source[end] === "]") set = false;
          end += source[end] === "\\" ? 2 : 1;
        }
        if (end >= source.length) stop("a regular expression", i);
        while (/[a-z]/i.test(source[end + 1] ?? "")) end++;
        blank(i, end + 1);
        out[i] = out[end] = '"';
        prev = '"';
        i = end + 1;
        continue;
      }
    }
    if (/[\w$#\u0080-\uffff]/.test(c)) {
      const word = /^[\w$#\u0080-\uffff]+/.exec(source.slice(i, i + 400))[0];
      last = prev;
      prev = word;
      i += word.length;
      continue;
    }
    if (c === "(") parens.push(["if", "for", "while", "with"].includes(prev) && last !== ".");
    if (c === ")") headed = parens.pop() ?? false;
    if (c === "{") depth++;
    if (c === "}") {
      if (depth === 0 && templates.length) {
        depth = templates.pop();
        out[i] = " ";
        i = template(i + 1);
        continue;
      }
      if (--depth < 0) throw new Error("the braces do not match");
    }
    last = prev;
    prev = c;
    i++;
  }
  if (depth || templates.length) throw new Error("the braces do not match");
  return out.join("");
}

const PAIR = { "(": ")", "{": "}", "[": "]" };
/** The index after the bracket that closes the one at `open`. */
function closing(code, open) {
  const stack = [];
  for (let i = open; i < code.length; i++) {
    if (PAIR[code[i]]) stack.push(PAIR[code[i]]);
    else if (code[i] === stack.at(-1)) { stack.pop(); if (!stack.length) return i + 1; }
  }
  throw new Error("a bracket never closes");
}
/** For every index, where the "{" around it opens, or -1. */
function enclosing(code) {
  const out = new Int32Array(code.length);
  const stack = [-1];
  for (let i = 0; i < code.length; i++) {
    if (code[i] === "}" && stack.length > 1) stack.pop();
    out[i] = stack.at(-1);
    if (code[i] === "{") stack.push(i);
  }
  return out;
}
const skip = (code, i) => { while (/\s/.test(code[i] ?? "")) i++; return i; };

/** Where an arrow's body ends: its braces, or the first comma, semicolon or closing bracket outside any bracket. */
function arrowEnd(code, from) {
  let i = skip(code, from);
  if (code[i] === "{") return closing(code, i);
  for (; i < code.length; i++) {
    if (PAIR[code[i]]) i = closing(code, i) - 1;
    else if (/[,;)\]}]/.test(code[i])) return i;
    else if (code[i] === "\n" && !/[.?:+\-*/%&|<>=(,]/.test(code[skip(code, i)] ?? "")) return i;
  }
  return i;
}

/**
 * Every function with a name in its own definition: `function name`, `name = function`, `name: function`, the same with
 * an arrow, and the methods of classes and objects. One passed along without a name is part of the function around it.
 */
function jsFunctions(source) {
  const code = blankJs(source);
  const found = [];
  const add = (name, start, end) => found.push({ name, start, end });
  const within = enclosing(code);
  // A class or an object may name a method "if" or "catch": the braces around it tell it from the statement.
  const memberOf = (at, before) => {
    const open = within[at];
    if (open < 0) return false;
    const head = code.slice(Math.max(0, open - 200), open).trimEnd();
    if (/(^|[^\w$.])class(\s+[\w$]+)?(\s+extends\b[^;{}]*)?$/.test(head)) return true;
    return /[{,]$/.test(before) && (/[(,=[?&|]$/.test(head) || /(^|[^\w$.])(return|yield)$/.test(head));
  };
  const word = new RegExp(`(?<![\\w$#])${NAME}|"[^"]*"`, "gu");
  for (const m of code.matchAll(word)) {
    const [name] = m;
    let p = m.index - 1;
    while (p >= 0 && /\s/.test(code[p])) p--;
    const before = code.slice(Math.max(0, p - 40), p + 1);
    const member = /(^|[^.])\.$/.test(before) || before.endsWith("?.");
    let i = skip(code, m.index + name.length);
    if (name === "function") {
      if (member) continue;
      if (code[i] === "*") i = skip(code, i + 1);
      const own = new RegExp(`^${NAME}`).exec(code.slice(i, i + 200))?.[0];
      if (!own) continue;
      const args = skip(code, i + own.length);
      if (code[args] !== "(") continue;
      const body = skip(code, closing(code, args));
      if (code[body] === "{") add(own, m.index, closing(code, body));
      continue;
    }
    if (member) continue;
    // A method: a name, its arguments, then a body. Nothing else in the language has that shape.
    const control = (CONTROL.has(name) && !memberOf(m.index, before)) || (name === "await" && /(^|[^\w$])for$/.test(before));
    if (code[i] === "(" && !control && !/(^|[^\w$])function\s*\*?$/.test(before)) {
      const body = skip(code, closing(code, i));
      if (code[body] === "{" && !code.slice(closing(code, i), body).includes("\n")) add(name, m.index, closing(code, body));
      continue;
    }
    // name = … or name: …, where … is a function or an arrow without a name of its own.
    const bound = code[i] === "=" && !/^=[=>]/.test(code.slice(i, i + 2)) ? !name.startsWith('"') : code[i] === ":" && /[{,]$/.test(before);
    if (!bound) continue;
    let v = skip(code, i + 1);
    // name = (function …): the brackets change nothing, unless they hold an arrow's arguments.
    if (code[v] === "(" && !code.startsWith("=>", skip(code, closing(code, v))) && !/[(.[?`]/.test(code[skip(code, closing(code, v))] ?? "")) v = skip(code, v + 1);
    const lead = /^async\b(?!\s*=>)/.exec(code.slice(v, v + 8));
    if (lead) v = skip(code, v + 5);
    const anonymous = /^function\s*\*?\s*(?=\()/.exec(code.slice(v, v + 200));
    if (anonymous) {
      const body = skip(code, closing(code, v + anonymous[0].length));
      const end = code[body] === "{" && closing(code, body);
      // Called or used on the spot, its result has the name, not the function.
      if (end && !/[(.[?`]/.test(code[skip(code, end)] ?? "")) add(name, m.index, end);
      continue;
    }
    const args = code[v] === "(" ? closing(code, v) : v + (new RegExp(`^${NAME}`).exec(code.slice(v, v + 200))?.[0].length ?? 0);
    const arrow = skip(code, args);
    if (args > v && code.startsWith("=>", arrow)) add(name, m.index, arrowEnd(code, arrow + 2));
  }
  return found.sort((a, b) => a.start - b.start || b.end - a.end);
}

/** Every `def`: the keyword is reserved, so once strings and comments are gone each one is a function. */
function pyFunctions(source) {
  const lines = stripPy(source).split("\n");
  const raw = source.split("\n");
  const at = [0];
  for (const l of raw) at.push(at.at(-1) + l.length + 1);
  return lines.flatMap((line, i) => {
    const m = /^([ \t]*)(?:async[ \t]+)?def[ \t]+(\w+)/u.exec(line);
    if (!m) return [];
    let end = i + 1;
    let open = 0;
    // The signature may run over several lines, less indented than the body.
    for (let k = i; k < lines.length; k++) {
      for (const c of lines[k]) open += "([{".includes(c) ? 1 : ")]}".includes(c) ? -1 : 0;
      if (open <= 0) { end = k + 1; break; }
    }
    let last = end;
    for (let k = end; k < lines.length; k++) {
      if (!raw[k].trim()) continue;
      // A line of a docstring is blanked in `lines` but still belongs to the body.
      if (lines[k].trim() && /^[ \t]*/.exec(lines[k])[0].length <= m[1].length) break;
      last = k + 1;
    }
    return [{ name: m[2], start: at[i], end: at[last] - 1 }];
  });
}

/** `[{ name, line, source }]` for every named function in the file, in order. */
export function functionsOf(file, source) {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const list = extname(file) === ".py" ? pyFunctions(text) : jsFunctions(text);
  return list.map(({ name, start, end }) => ({ name: name.replace(/["#]/g, "").trim() || "quoted", line: text.slice(0, start).split("\n").length, source: text.slice(start, end) }));
}
