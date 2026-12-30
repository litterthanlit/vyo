// Finds every `function` in plain JavaScript without running or fully parsing it. Strings,
// comments, templates and regular expressions are blanked first, then braces are matched.
export function blank(source) {
  let out = "";
  let last = "";
  for (let i = 0; i < source.length;) {
    const rest = source.slice(i);
    const isRegex = rest[0] === "/" && /^$|[=(,:;!&|?{}[+]$|\breturn$/.test(last);
    const hit = rest.match(/^(\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)/) ??
      (isRegex && rest.match(/^\/(?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\[\n])+\//));
    if (hit) {
      out += hit[0].replace(/[^\n]/g, " ");
      i += hit[0].length;
      if (!/^\/[/*]/.test(hit[0])) last = "x";
      continue;
    }
    out += source[i];
    if (/\S/.test(source[i])) last = (last + source[i]).slice(-6);
    i++;
  }
  return out;
}
export function jsFunctions(source) {
  const code = blank(source);
  return [...code.matchAll(/\bfunction\b\s*([\w$]*)\s*\(/g)].map((m) => {
    let i = code.indexOf("{", code.indexOf(")", m.index));
    const open = i;
    let depth = 0;
    do depth += { "{": 1, "}": -1 }[code[i++]] ?? 0; while (depth > 0 && i < code.length);
    if (open < 0 || depth) throw new Error(`Cannot match braces at ${m.index}`);
    const line = code.slice(0, m.index).split("\n").length;
    const body = source.slice(m.index, i);
    return { name: m[1], line, lines: body.split("\n").length, source: body };
  });
}
