// `http` and `orm` uses (CONTRACTS §2.3). `package` uses come from detect-services.
import { JS_EXT } from "./files.mjs";
import { detectHttpUses } from "./http-uses.mjs";
import { extname } from "./util.mjs";

const ORM_METHODS = "findMany|findUnique|findFirst|findFirstOrThrow|findUniqueOrThrow|create|createMany|update|updateMany|upsert|delete|deleteMany|count|aggregate|groupBy";
const PRISMA_RE = new RegExp(`\\b(?:prisma|db|tx)\\.(?:query\\.)?(\\w+)\\.(?:${ORM_METHODS})\\b`, "g");

const tableKey = (name) => name.toLowerCase().replace(/_/g, "");
const singularKey = (k) => (k.endsWith("ies") ? k.slice(0, -3) + "y" : k.endsWith("s") ? k.slice(0, -1) : k);
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// -> Set of "file\0factId\0via"
export function detectUses({ sources, facts, named, drizzleVars, pyClasses }) {
  const out = new Set();
  const add = (file, id, via) => out.add(`${file}\0${id}\0${via}`);

  detectHttpUses(sources, facts, add);

  const tables = facts.filter((f) => f.kind === "table");
  if (!tables.length) return out;
  detectPrismaUses(sources, tables, add);
  if (drizzleVars.size) detectDrizzleUses(sources, named, drizzleVars, add);
  if (pyClasses.size) detectPythonUses(sources, named, pyClasses, add);
  return out;
}

function detectPrismaUses(sources, tables, add) {
  const byKey = new Map();
  for (const t of tables) byKey.set(tableKey(t.id.slice(6)), t.id);
  const lookup = (accessor) => {
    const k = tableKey(accessor);
    return byKey.get(k) || byKey.get(singularKey(k)) || byKey.get(k + "s") || null;
  };
  for (const [file, src] of sources) {
    if (!JS_EXT.has(extname(file))) continue;
    for (const [, accessor] of src.code.matchAll(PRISMA_RE)) {
      const id = lookup(accessor);
      if (id) add(file, id, "orm");
    }
  }
}

function detectDrizzleUses(sources, named, drizzleVars, add) {
  // Drizzle: a table variable imported from the schema and referenced in the file
  for (const [file, list] of named) {
    const src = sources.get(file);
    if (!src || !JS_EXT.has(extname(file))) continue;
    for (const e of list) {
      const vars = drizzleVars.get(e.to);
      if (!vars || e.to === file) continue;
      for (const n of e.names) {
        const id = vars.get(n.imported);
        if (!id) continue;
        const reference = new RegExp(`(?<![\\w$.])${escRe(n.local)}\\b`, "g");
        // Stop after the import and the first reference.
        if (reference.test(src.code) && reference.test(src.code)) add(file, id, "orm");
      }
    }
  }
}

function detectPythonUses(sources, named, pyClasses, add) {
  // Python: model classes imported from the file that declares them
  for (const [file, list] of named) {
    if (!file.endsWith(".py")) continue;
    const src = sources.get(file);
    if (!src) continue;
    for (const e of list) {
      const classes = pyClasses.get(e.to);
      if (!classes || e.to === file) continue;
      if (e.module) {
        for (const [cls, id] of classes) {
          if (new RegExp(`\\b${escRe(e.module)}\\.${escRe(cls)}\\b`).test(src.code)) add(file, id, "orm");
        }
      }
      for (const { local, imported } of e.names) {
        const id = classes.get(imported);
        if (!id) continue;
        const L = escRe(local);
        const re = new RegExp(`(?:^|[^\\w.])${L}\\s*\\(|[(,]\\s*${L}\\s*[,)]|\\b${L}\\.(?:objects|query|model_validate|select|get|filter)\\b`, "m");
        if (re.test(src.code)) add(file, id, "orm");
      }
    }
  }
}
