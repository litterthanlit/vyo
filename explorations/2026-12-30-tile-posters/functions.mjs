// Finds every named function without running the code. The counter lives in the skill;
// this adds each function's length in lines.
import { functionsOf } from "../../.cursor/skills/vyo/tools/lib/tiles/functions.mjs";

export const jsFunctions = (source) => functionsOf("source.js", source).map((f) => ({ ...f, lines: f.source.split("\n").length }));
