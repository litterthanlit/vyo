// Every rule a poster must pass, as one table. "spec" checks run before render; "page" checks
// judge the measurements lib/inspect.js takes in the rendered page.
import { validateSpec, textProblems, hasWord, geometryKey } from "./spec.mjs";
import { isJargon } from "./jargon.mjs";
import { bandCounts, bandLine } from "./band.mjs";
import { fontFacesOf, tokensOf, fieldTokensOf, recordText } from "./render.mjs";
import { frameOf, luminousEngine, ROLES, RECORD_FRAMES } from "./frame.mjs";
import { partsFromFacts, partOptions, regionParts, unplainName, sameNames, dominance } from "./parts.mjs";
import { shapeMask } from "./mask.mjs";
import { coverOf } from "./cover-render.mjs";
import { plateOf } from "./plate-render.mjs";
import { coverFindings, COVER_LIMITS } from "./cover-report.mjs";
import { COVER, coverLegend, coverWords } from "./cover.mjs";
import { FIELDS } from "./fields/index.mjs";
import { PLATES } from "./plates/index.mjs";
import { shapeReport, shapeFindings, SHAPE_LIMITS, SHAPE_LIMB } from "./shape-report.mjs";
import { RINGS } from "./fields/shape-rings.mjs";
import { RELIEF } from "./fields/shape-relief.mjs";
import { placeTexts } from "./place.mjs";
import { dataFindings, drawnFindings, exactFindings, fitFindings, objectFindings, typeFindings } from "./tiles/checks.mjs";

const rgb = (hex) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
const overlap = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
const sameBand = (a, b) => a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
const grow = (r, x, y) => ({ left: r.left - x, right: r.right + x, top: r.top - y, bottom: r.bottom + y });
// Side by side, two things need 8px between them: rects that share a horizontal band are inflated by 4px each.
const crowd = (a, b) => (sameBand(a, b) ? overlap(grow(a, 4, 4), grow(b, 4, 4)) : overlap(a, b));
const inside = (r, s) => r.left >= s.left - 0.5 && r.top >= s.top - 0.5 && r.right <= s.right + 0.5 && r.bottom <= s.bottom + 0.5;
const hasProduct = (name, spec) => !!spec.product?.name && hasWord(name, spec.product.name);
const round = (n) => Math.round(n);
const pct = (n) => `${Math.round(n * 100)}%`;
const fillIds = (spec) => spec.figure.regions.filter((r) => r.kind === "fill").map((r) => r.id);
const fieldsOf = (spec) => spec.figure.regions.filter((r) => r.kind === "field");
const platesOf = (spec) => spec.figure.regions.filter((r) => r.kind === "plate");
const dataRegionsOf = (spec) => spec.figure.regions.filter((r) => r.kind === "field" || r.kind === "plate");
// Fields lay their own rows out from the scan, so the rules for hand-drawn shapes judge fill rows only.
const fillRowsOf = (page) => {
  const fills = new Set(page.regions.filter((r) => r.kind === "fill").map((r) => r.id));
  return page.rows.filter((r) => fills.has(r.region));
};
// A keyword counts when a word starts with it, case-folded: "travels" has "travel", "hand-off" has "hand".
const startsWord = (text, word) => new RegExp(`(^|[^\\p{L}\\p{N}])${word}`, "iu").test(text);
const anyOf = (words) => words.map((w) => `"${w}"`).join(" or ");
/** The legend's message: the accent part's plain name and the field's measure words. */
export const legendMessage = (names, measure) =>
  `must say what the picture encodes; name the accent part (${names.length ? names.map((n) => `"${n}"`).join(" or ") : "set an accent first"}) and the measure (${measure.map(anyOf).join(", and ")})`;
const linesOf = (facts) => Object.values(facts.files).reduce((s, f) => s + (f.gen ? 0 : f.loc), 0);
const union = (rects) => rects.reduce((u, r) => ({ left: Math.min(u.left, r.left), top: Math.min(u.top, r.top), right: Math.max(u.right, r.right), bottom: Math.max(u.bottom, r.bottom) }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });

const spreadOf = (widths) => {
  const mean = widths.reduce((s, w) => s + w, 0) / (widths.length || 1);
  const sd = Math.sqrt(widths.reduce((s, w) => s + (w - mean) ** 2, 0) / (widths.length || 1));
  return { mean, spread: sd / mean };
};

/** The coverage numbers `silhouette` judges; `vyo sketch` prints the same from its estimate. */
export function figureStats(rowRects, dotRects, floor) {
  const all = [...rowRects, ...dotRects];
  const area = all.reduce((s, r) => s + (r.right - r.left) * (r.bottom - r.top), 0);
  const u = union(all);
  return {
    coverage: area / (840 * floor),
    height: all.length ? (u.bottom - u.top) / floor : 0,
    width: all.length ? (u.right - u.left) / 840 : 0,
  };
}
// A descender's tail is about 20 px at 2x; antialiasing alone moves none.
const TEXT_CLEAR = 8;
export const SILHOUETTE = { coverage: 0.15, height: 0.55, width: 0.6 };

/**
 * Per fill region, the numbers `row-variety` and `thin-region` judge. A line is every run of the region at one y,
 * merged into its outer span, so a hole does not make a box look varied or a wide ring look thin.
 * @param {{ region: string, left: number, right: number, top: number }[]} rows
 * @returns {{ id: string, variety: number, width: number }[]}
 */
export function regionStats(rows) {
  const regions = new Map();
  for (const r of rows) {
    if (!regions.has(r.region)) regions.set(r.region, new Map());
    const lines = regions.get(r.region);
    const y = Math.round(r.top);
    const [left, right] = lines.get(y) ?? [Infinity, -Infinity];
    lines.set(y, [Math.min(left, r.left), Math.max(right, r.right)]);
  }
  return [...regions].map(([id, lines]) => {
    const { mean, spread } = spreadOf([...lines.values()].map(([left, right]) => right - left));
    return { id, variety: spread, width: mean };
  });
}
// Measured on rendered posters: weak figures' main regions spread 0.15 to 0.22, good ones 0.31 to 0.50;
// weak columns averaged 84 to 128px across, the presets' narrowest region 238px.
export const REGION = { variety: 0.25, width: 160 };
export const boxMessage = (s) => `region ${s.id} is a box; a silhouette changes width along its whole height (spread/mean ${s.variety.toFixed(2)}, needs ${REGION.variety})`;
export const thinMessage = (s) => `region ${s.id} reads as a column; widen it or make it part of the main silhouette (${Math.round(s.width)}px across on average, under ${REGION.width}px)`;
const pageRegionStats = (page) => regionStats(fillRowsOf(page).map((r) => ({ region: r.region, ...r.rect })));

/**
 * A check of every shape field, read from shape-report's findings. `drawn` picks what the finding measures
 * on the page: its rows, its text blocks, or nothing (the mask alone).
 */
const shapeCheck = (id, level, stage, about, drawn = () => ({}), frames = ["loose", "signal"]) => ({
  id, level, stage, frames, about,
  run: (i) => {
    if (frameOf(i.spec) === "cover") return shapeFindings(coverShapeReport(i.spec, i.facts))[id];
    const spec = placedSpec(i);
    return fieldsOf(spec).filter((r) => r.field === "shape").flatMap((r) => shapeFindings(shapeReport(spec, r, i.facts), drawn(i))[id]);
  },
});
// The silhouette checks judge the shape as a poster would fit it: the cover's form sits in a box about as large.
const coverShapeReport = (spec, facts) => {
  const region = spec.figure.regions[0];
  const parts = regionParts(region, facts);
  return { region, parts, dominant: dominance(facts, partOptions(region)), mask: shapeMask(region.shape), rows: [] };
};
const COVER_ONLY = ["cover"];
/** A cover check judged on the frames the page drew: the still, and the loop when render drew one. */
const coverCheck = (id, about) => ({
  id, level: "fail", stage: "page", frames: COVER_ONLY, about,
  run: ({ spec, facts, page }) => (page.cover ? coverFindings(coverOf(spec, facts), { still: page.cover.report, loop: page.loop ?? null, facts })[id] : []),
});
const POSTERS = ["swiss", "loose", "signal"];
// Every frame whose text blocks must stay on the sheet and apart. On a plate the template places the blocks (the
// classic name's line box overlaps the legend by design), so there the checks judge the labels its canvas draws.
const SHEET_FRAMES = [...POSTERS, "plate", "cover"];
// A plate places its canvas labels itself, so one off the sheet or under its chrome is the engine's fault.
const PLATE_LABEL_FAULT = "the plate places its labels itself, so this is an engine fault: try another layout and report it";
/** Which edge of the sheet `r` runs off, and where. */
const offEdge = (r, sheet) => {
  const edge = ["right", "bottom", "left", "top"].find((k) => (k === "right" || k === "bottom" ? r[k] > sheet[k] : r[k] < sheet[k])) ?? "bottom";
  return `its ${edge} edge at ${round(r[edge])}px, the sheet's at ${round(sheet[edge])}px`;
};
// The spec as render and sketch draw it, with the texts placed and the shape moved for them; once per spec.
const placed = new WeakMap();
const placedSpec = ({ spec, facts }) => {
  if (!placed.has(spec)) placed.set(spec, placeTexts(spec, facts));
  return placed.get(spec);
};

/**
 * @typedef {{ spec: any, facts: any, presets: Record<string, any>, page?: any }} CheckInput
 * A check with `frames` runs only on posters in those frames; without, on every poster.
 * @type {{ id: string, level: "fail" | "warn", stage: "spec" | "page", frames?: ("swiss" | "loose" | "signal")[], about: string, run: (i: CheckInput) => string[] }[]}
 */
export const CHECKS = [
  {
    id: "spec", level: "fail", stage: "spec", about: "the spec passes every rule in lib/spec.mjs",
    run: ({ spec }) => validateSpec(spec),
  },
  {
    id: "facts-hash", level: "fail", stage: "spec", about: "the spec was written for this facts.json",
    run: ({ spec, facts }) => (spec.facts === facts.hash ? [] : [`spec.facts is ${spec.facts} but facts.json is ${facts.hash}; the scan changed, so check the copy and set "facts" to ${facts.hash}`]),
  },
  {
    // Only the swiss footer prints counts; a loose field draws parts by their size and has no counts line.
    id: "facts-empty", level: "warn", stage: "spec", frames: ["swiss"], about: "the scan found something to count for the swiss footer",
    run: ({ facts }) => (facts.empty ? ["no application facts; the footer shows provenance only"] : []),
  },
  {
    id: "product-name", level: "warn", stage: "spec", about: "the product name is the customer-facing name",
    run: ({ spec, facts }) => (spec.product.name === facts.repo.name ? [`product name equals the folder name "${facts.repo.name}"; write the name customers see, capitalised as the product's own docs write it. If the docs write it exactly "${facts.repo.name}", keep it: this warning only asks you to check`] : []),
  },
  {
    id: "preset-copy", level: "warn", stage: "spec", about: "the figure's geometry is not a preset's, unchanged",
    run: ({ spec, presets }) => {
      const mine = spec.figure.regions.filter((r) => r.kind !== "field" && r.kind !== "plate" && r.kind !== "luminous" && r.kind !== "tiles").map(geometryKey);
      if (!mine.length) return [];
      const same = Object.entries(presets).find(([, p]) => {
        const theirs = new Set(p.figure.regions.filter((r) => r.kind !== "field" && r.kind !== "plate" && r.kind !== "luminous" && r.kind !== "tiles").map(geometryKey));
        return mine.every((k) => theirs.has(k));
      });
      return same ? [`the figure's geometry is the ${same[0]} preset's, unchanged; shape it for this product`] : [];
    },
  },
  {
    id: "part-name", level: "warn", stage: "spec", about: "every part a field or plate draws has a plain name of its own, and every name in names belongs to a part",
    run: ({ spec, facts }) =>
      dataRegionsOf(spec).flatMap((r) => {
        const parts = partsFromFacts(facts, partOptions(r));
        return [
          ...parts.filter((p) => !unplainName(p.name) && hasProduct(p.name, spec)).map((p) => `part "${p.name}" (${p.id}) is or contains the product name; give it a plain name in names`),
          ...parts.filter((p) => !unplainName(p.name) && !(r.names ?? {})[p.id] && !hasProduct(p.name, spec)).map((p) => `part "${p.name}" (${p.id}) keeps its scanned name; give every part a plain lowercase name in names`),
          ...Object.keys(r.names ?? {}).filter((id) => !parts.some((p) => p.id === id)).map((id) => `names has ${id}, which is not a part of region ${r.id}; vyo parts lists the part ids`),
          ...sameNames(parts).map((g) => `parts ${g.map((p) => p.id).join(" and ")} are all called "${g[0].name}"; give each a plain name of its own in names`),
        ];
      }),
  },
  {
    id: "part-unplain", level: "fail", stage: "spec", about: "no part a field or plate draws still carries a name that looks like a vendor or code name",
    run: ({ spec, facts }) =>
      dataRegionsOf(spec).flatMap((r) =>
        partsFromFacts(facts, partOptions(r)).filter((p) => unplainName(p.name)).map((p) => `part "${p.name}" (${p.id}) looks like a vendor or code name; add a plain name in names`),
      ),
  },
  {
    id: "accent-part", level: "warn", stage: "spec", about: "every field or plate sets an accent part",
    run: ({ spec }) => dataRegionsOf(spec).filter((r) => r.accent === undefined).map((r) => `no accent part in region ${r.id}; set accent to the id of the part the poster is about (vyo parts lists them)`),
  },
  {
    id: "legend", level: "fail", stage: "spec", frames: ["loose", "signal", "cover", "plate"], about: "the legend names the accent part and the field's or plate's measure, so the picture reads as this project",
    run: ({ spec, facts }) =>
      dataRegionsOf(spec).flatMap((r) => {
        const legend = spec.figure.texts.find((t) => t.role === "legend")?.text ?? "";
        const names = regionParts(r, facts).filter((p) => p.hot).map((p) => p.name);
        const { measure } = r.kind === "plate" ? PLATES[r.plate] : FIELDS[r.field];
        // An accent that names no part is field-parts' / plate-parts' to report; the legend still owes the measure.
        const named = !names.length || names.some((n) => legend.toLowerCase().includes(n.toLowerCase()));
        const measured = measure.every((group) => group.some((w) => startsWord(legend, w)));
        if (frameOf(spec) === "cover") {
          // A cover's legend also names its object and what the accent is, a ring or a band, as the picture shows.
          const { orange, color, object } = coverWords(r, spec.ground);
          // The object by its last word, so "the plane" names a paper plane and "the bolt" a lightning bolt.
          const says = [orange, object?.split(" ").pop()].every((w) => !w || hasWord(legend, w));
          return named && measured && says ? [] : [`must say what the picture is: the object, the parts cut by their share of the code, and what the ${color} is; write "${coverLegend(r, spec.product.name, names[0] ?? "<the accent's plain name>", spec.ground)}"`];
        }
        return named && measured ? [] : [legendMessage(names, measure)];
      }),
  },
  {
    id: "fits", level: "fail", stage: "spec", frames: POSTERS, about: "a field's fits says why this field matches the product's story, in one of the field's keywords",
    run: ({ spec }) =>
      fieldsOf(spec)
        .filter((r) => !FIELDS[r.field].fits.some((w) => startsWord(r.fits, w)))
        .map((r) => `region ${r.id}: fits must say why a ${r.field} matches the product's story; use ${anyOf(FIELDS[r.field].fits)}`),
  },
  shapeCheck("shape-dominant", "warn", "spec", "no part of a drawn shape is one slab: a part over 75% of the lines, or among under 4 parts, is split when it has folders inside it, and an accent over 75% with none to split is named, so it can move to a smaller part", undefined, ["loose", "signal", "cover"]),
  shapeCheck("shape-simple", "warn", "spec", "a drawn shape has at most 8 ops and no run of small repeated details that merge at thumbnail size", undefined, ["loose", "signal", "cover"]),
  shapeCheck("shape-limb", "warn", "spec", `no even limb under ${SHAPE_LIMB.width * 100}% of a drawn shape's widest row runs from its top or bottom over ${SHAPE_LIMB.height * 100}% of its height while holding at most ${SHAPE_LIMB.area * 100}% of its area`, undefined, ["loose", "signal", "cover"]),
  shapeCheck("shape-thin", "warn", "spec", `no feature of a drawn shape, and no cut in it, is under ${SHAPE_LIMITS.thin}px across, a hairline at thumbnail size`, undefined, ["loose", "signal", "cover"]),
  {
    id: "cover-shell", level: "warn", stage: "spec", frames: COVER_ONLY, about: `a cover's outline accent is at least ${COVER_LIMITS.thin}px thick in the still, so it reads as an orange ring round the object; a thinner one keeps its accent as a band`,
    run: ({ spec, facts }) => coverFindings(coverOf(spec, facts), { facts })["cover-shell"],
  },
  coverCheck("cover-names", `every part of ${COVER.big * 100}% of the lines or more prints its whole name at least once in the cover's still`),
  coverCheck("cover-share", `in every frame a cover draws, each part's share of the glyphs is within ${COVER.gap * 100} point of its share of the lines`),
  coverCheck("cover-accent", `a cover's accent names exactly one part of at most ${COVER_LIMITS.share * 100}% of the code, so the orange is an accent and never most of the object, and that part prints in every frame drawn`),
  coverCheck("cover-seam", "a cover's loop closes: the step from its last frame to its first changes no more glyphs than the largest step inside it"),
  shapeCheck("shape-cover", "warn", "spec", `a drawn shape covers at least ${SHAPE_LIMITS.cover * 100}% of the sheet (a relief ${RELIEF.cover * 100}%)`),
  shapeCheck("shape-edge", "warn", "spec", `a drawn shape that runs off an edge runs off by at least ${SHAPE_LIMITS.bleed * 100}% of its own size, so the bleed reads as meant`),
  shapeCheck("shape-accent", "warn", "spec", `the accent of a drawn shape is at least ${SHAPE_LIMITS.accent}px tall, so it shows in the thumbnail`),
  shapeCheck("shape-rings", "warn", "spec", `a shape in rings is deep enough for ${RINGS.perPart} rings per part`),
  shapeCheck("shape-upright", "warn", "spec", `every part of a shape in rings shows its name at least once leaning under ${RINGS.upright} degrees`),
  shapeCheck("shape-tone", "warn", "spec", `at thumbnail size a relief's lit side reaches ${RELIEF.tone.lit * 100}% light and its tones span ${RELIEF.tone.spread * 100}%, so it reads as a bright volume`),
  shapeCheck("shape-share", "fail", "page", `every part of a relief has its share of the glyphs within ${RELIEF.share.part * 100}% of its share of the lines`, ({ page }) => ({ rows: page.rows.map((r) => ({ part: r.part, text: r.text, width: r.rect.width })) })),
  shapeCheck("shape-name", "fail", "page", "every band of a drawn shape shows its part's whole name at least once", ({ page }) => ({ rows: page.rows.map((r) => ({ part: r.part, text: r.text, width: r.rect.width })) })),
  shapeCheck("shape-room", "fail", "page", `every text block sits in the room a drawn shape leaves, ${SHAPE_LIMITS.clear}px clear of it`, ({ page }) => ({
    blocks: page.blocks.filter((b) => b.role && b.role !== "mark").map((b) => ({ id: b.name, ...b.rect })),
  })),
  {
    id: "drawn", level: "fail", stage: "page", about: "the figure script ran to the end",
    run: ({ page }) => [
      ...page.errors.map((e) => `page error: ${e}`),
      ...(page.luminousError ? [`luminous error: ${page.luminousError}`] : []),
      ...(page.drawn ? [] : ["the figure never set window.drawn"]),
    ],
  },
  {
    id: "fonts", level: "fail", stage: "page", about: "the poster's faces loaded: Commit Mono 400 and 700, and Newsreader 400 (a cover: Inter 500 and Inter Display 600; tiles: Commit Mono 400 and Inter Display 600; a luminous poster: the faces its style sets type in)",
    run: ({ spec, page }) =>
      fontFacesOf(spec).filter(({ family, weight }) => !page.faces.some((f) => f.family === family && f.weight === String(weight) && f.status === "loaded")).map(
        ({ family, weight }) => `${family} ${weight} did not load`,
      ),
  },
  {
    id: "masthead-font", level: "warn", stage: "page", frames: ["swiss"], about: "Inter Display or Inter is installed for the product name",
    run: ({ page }) => (page.inter ? [] : ["neither Inter Display nor Inter is installed; the product name falls back to Helvetica or Arial"]),
  },
  {
    id: "path", level: "fail", stage: "page", about: "every fill region's outline is on the sheet and above the footer",
    run: ({ page }) =>
      page.regions
        .filter((r) => r.kind === "fill")
        .flatMap((r) => {
          const b = r.bbox;
          if (!(b.right - b.left >= 1 && b.bottom - b.top >= 1)) return [`region ${r.id} has an empty outline`];
          const out = [];
          if (!inside(b, page.sheet)) out.push(`region ${r.id} runs off the sheet (${round(b.left)}, ${round(b.top)} to ${round(b.right)}, ${round(b.bottom)})`);
          const below = Math.ceil(b.bottom - page.footerTop);
          if (below > 0) out.push(`region ${r.id} reaches ${below}px below the footer; move it up by ${below}`);
          return out;
        }),
  },
  {
    id: "region-size", level: "fail", stage: "page", about: "every fill region has at least 4 rows and every dots region fits above the footer",
    run: ({ page }) =>
      page.regions.flatMap((r) => {
        if (r.kind === "field" || r.kind === "routes" || r.kind === "plate" || r.kind === "luminous") return [];
        if (r.kind === "fill") return r.rows >= 4 ? [] : [`region ${r.id} has ${r.rows} rows; it needs at least 4, so make it taller or wider`];
        const ok = inside(r.bbox, page.sheet) && r.bbox.bottom <= page.footerTop + 0.5;
        return ok ? [] : [`region ${r.id} does not fit: its letters end at ${round(r.bbox.bottom)}px and ${round(r.bbox.right)}px, the footer starts at ${round(page.footerTop)}px; use a smaller cell or move it`];
      }),
  },
  {
    id: "rows-fit", level: "fail", stage: "page", about: "every row of words fits its planned width, inside the sheet and above the footer",
    run: ({ page }) =>
      page.rows.flatMap((r) => [
        ...(r.scrollWidth > r.clientWidth ? [`the row "${r.word}" needs ${r.scrollWidth}px but has ${r.clientWidth}px; use shorter words`] : []),
        ...(inside(r.rect, page.sheet) ? [] : [`the row "${r.word}" in region ${r.region} sits outside the sheet; a word wider than its run overhangs, so use a shorter word or widen the shape`]),
        ...(r.rect.bottom > page.footerTop + 0.5 ? [`the row "${r.word}" runs into the footer (bottom at ${round(r.rect.bottom)}px, footer at ${round(page.footerTop)}px)`] : []),
      ]),
  },
  {
    id: "words-drawn", level: "fail", stage: "page", about: "every word of every fill region, and the hot word, appear in the figure",
    run: ({ spec, page }) => {
      const out = [];
      for (const r of spec.figure.regions.filter((x) => x.kind === "fill")) {
        const drawn = new Set(page.rows.filter((row) => row.region === r.id).map((row) => row.word.toLowerCase()));
        for (const w of r.words) if (!drawn.has(w.toLowerCase())) out.push(`region ${r.id}: "${w}" never drawn; shorten the list or enlarge the path`);
      }
      const hotRegion = spec.figure.regions.some((r) => r.hot) && page.rows.some((r) => r.hot);
      if (spec.hot !== undefined && !hotRegion && !page.figureHot.some((t) => hasWord(t, spec.hot))) out.push(`the hot word "${spec.hot}" is not drawn in the accent colour`);
      return out;
    },
  },
  {
    id: "regions-apart", level: "fail", stage: "page", about: "rows of different regions keep 4px apart",
    run: ({ page }) => {
      const items = [...page.rows, ...page.dots];
      const out = new Set();
      items.forEach((a, i) =>
        items.slice(i + 1).forEach((b) => {
          if (a.region !== b.region && sameBand(a.rect, b.rect) && overlap(grow(a.rect, 2, 0), grow(b.rect, 2, 0))) {
            out.add(`regions ${a.region} and ${b.region} touch at y ${round(Math.max(a.rect.top, b.rect.top))}; leave 4px between them or cut a hole. A long phrase that overhangs a narrow run can also cause this; shorten the word or widen the run.`);
          }
        }),
      );
      return [...out];
    },
  },
  {
    id: "blocks-apart", level: "fail", stage: "page", frames: SHEET_FRAMES, about: "no two text blocks overlap, rows and dots keep clear of them (in the swiss frame a wave's rows may pass behind the figure's texts), blocks side by side keep 8px apart, and a plate's labels keep 8px clear of its text blocks and chrome cards",
    run: ({ spec, page }) => {
      const blocks = page.blocks.map((b) => ({ ...b, kind: "block" }));
      // Swiss and signal let a field's rows pass behind type; a mark may sit under type.
      const behind = new Set(frameOf(spec) !== "loose" ? fieldsOf(spec).filter((r) => FIELDS[r.field].behindTexts).map((r) => r.id) : []);
      const marks = [...page.rows.map((r) => ({ ...r, name: `the row "${r.word}"` })), ...page.dots.map((d) => ({ ...d, name: `the dots line "${d.word}"` }))];
      const out = [];
      const say = (a, b) => out.push(`${a.name} overlaps ${b.name} or sits within 8px of it; shorten one of them`);
      const placed = frameOf(spec) === "plate";
      blocks.forEach((a, i) =>
        blocks.slice(i + 1).forEach((b) => {
          if (placed || a.role === "mark" || b.role === "mark") return;
          if (crowd(a.rect, b.rect)) say(a, b);
        }),
      );
      for (const a of blocks) {
        if (a.role === "mark") continue;
        for (const m of marks) if (!(a.role && behind.has(m.region)) && crowd(a.rect, m.rect)) say(a, m);
      }
      const fills = fillRowsOf(page);
      fills.forEach((a, i) => fills.slice(i + 1).forEach((b) => a.region === b.region && crowd(a.rect, b.rect) && say({ name: `the row "${a.word}"` }, { name: `the row "${b.word}"` })));
      // A plate's labels are drawn on the canvas, under the page's text blocks and chrome cards.
      const chrome = [...(page.cards ?? []).map((c) => ({ name: `the ${c.name} card`, rect: c.rect })), ...blocks.filter((b) => b.role !== "mark").map((b) => ({ name: `the ${b.name}`, rect: b.rect }))];
      for (const l of page.plate?.labels ?? []) {
        for (const c of chrome) if (crowd(l.rect, c.rect)) out.push(`the plate label "${l.text}" sits under ${c.name} or within 8px of it; ${PLATE_LABEL_FAULT}`);
      }
      return [...new Set(out)];
    },
  },
  {
    id: "text-clear", level: "fail", stage: "page", about: `nothing is painted over a text block's letters: at most ${TEXT_CLEAR} px of them (at 2x) differ from the block drawn alone`,
    run: ({ spec, page }) =>
      (frameOf(spec) === "cover" && spec.look === "xerox" ? [] : (page.covered ?? []))
        .filter((c) => c.covered > TEXT_CLEAR)
        .map((c) => `${c.covered} px of the ${c.block}'s letters are painted over near ${c.x},${c.y}; something is drawn on top of the text, so move the block clear of it`),
  },
  {
    id: "stamp-clear", level: "fail", stage: "page", frames: COVER_ONLY, about: "the xerox look's archive stamp, as the page drew it, keeps clear of every text block's letters",
    run: ({ page }) => {
      const s = page.cover?.stamp;
      if (!s) return [];
      return page.blocks
        .filter((b) => b.role !== "mark" && overlap(s, b.rect))
        .map((b) => `the archive stamp (${round(s.left)},${round(s.top)} to ${round(s.right)},${round(s.bottom)}) prints over the ${b.name}'s letters; the cover places its stamp itself, so this is an engine fault: try another layout and report it`);
    },
  },
  {
    // Not the sheet: a cover's name is set to bleed its line box past the bottom edge on purpose.
    id: "cards-hold", level: "fail", stage: "page", frames: COVER_ONLY, about: "every text block a chrome card (a macro plaque) sits on fits inside the card",
    run: ({ page }) => {
      const out = [];
      const inside = (r, c) => r.left >= c.left - 0.5 && r.top >= c.top - 0.5 && r.right <= c.right + 0.5 && r.bottom <= c.bottom + 0.5;
      for (const b of page.blocks) {
        if (b.role === "mark") continue;
        for (const c of page.cards ?? []) {
          if (overlap(b.rect, c.rect) && !inside(b.rect, c.rect)) out.push(`the ${b.name}'s letters run past the ${c.name} card (text ${round(b.rect.left)},${round(b.rect.top)} to ${round(b.rect.right)},${round(b.rect.bottom)}, card ${round(c.rect.left)},${round(c.rect.top)} to ${round(c.rect.right)},${round(c.rect.bottom)}); the layout sizes its cards itself, so this is an engine fault: try another layout and report it`);
        }
      }
      return out;
    },
  },
  {
    id: "blocks-inside", level: "fail", stage: "page", frames: SHEET_FRAMES, about: "every text block, and every label a plate draws, is inside the sheet",
    run: ({ page }) => [
      ...page.blocks.filter((b) => !inside(b.rect, page.sheet)).map((b) => `${b.name} runs off the sheet (${offEdge(b.rect, page.sheet)})`),
      ...(page.plate?.labels ?? []).filter((l) => !inside(l.rect, page.sheet)).map((l) => `the plate label "${l.text}" runs off the sheet (${offEdge(l.rect, page.sheet)}); ${PLATE_LABEL_FAULT}`),
    ],
  },
  {
    id: "labels-whole", level: "fail", stage: "page", frames: ["plate"], about: "every label a plate draws prints whole: its text is no wider than the space the canvas gave it, and none of it is cut off; and every part the plate names gets its name",
    run: ({ page }) => [
      ...(page.plate?.labels ?? [])
        .filter((l) => l.need > l.room + 0.5 || l.shown < l.need - 0.5)
        .map((l) => `the plate label "${l.text}" needs ${round(l.need)}px but has ${round(l.room)}px, so the canvas cuts it to ${round(l.shown)}px; every name prints whole, and ${PLATE_LABEL_FAULT}`),
      ...(page.plate?.report?.unnamed ?? []).map((u) => `the plate draws "${u.name}" (${u.id}) with no name: no placement fits it, so the part cannot be told apart; try another layout or format, and if every one drops it, report it, since the plate places its labels itself and this is an engine fault`),
    ],
  },
  {
    id: "silhouette", level: "fail", stage: "page", about: "the figure covers 15% of the sheet above the footer and spans 55% of its height and 60% of its width (a drawn shape is judged by shape-cover instead)",
    run: ({ spec, page }) => {
      // A shape's rows are type inside a silhouette the mask already measures; plates and luminous draw full-stage canvases, and tiles-object judges tiles.
      if (["plate", "luminous", "tiles"].includes(frameOf(spec)) || fieldsOf(spec).some((r) => r.field === "shape")) return [];
      const s = figureStats(page.rows.map((r) => r.rect), page.dots.map((d) => d.rect), page.footerTop);
      const out = [];
      if (s.coverage < SILHOUETTE.coverage) out.push(`the figure covers ${pct(s.coverage)} of the sheet above the footer; it needs ${pct(SILHOUETTE.coverage)}, so enlarge the shapes`);
      if (s.height < SILHOUETTE.height) out.push(`the figure spans ${pct(s.height)} of the height above the footer; it needs ${pct(SILHOUETTE.height)}`);
      if (s.width < SILHOUETTE.width) out.push(`the figure spans ${pct(s.width)} of the sheet's width; it needs ${pct(SILHOUETTE.width)}`);
      return out;
    },
  },
  {
    id: "field-parts", level: "fail", stage: "page", frames: POSTERS, about: "a field's parts hold every line of the scan, each part is drawn, and its accent names a part",
    run: ({ spec, facts, page }) =>
      fieldsOf(spec).flatMap((r) => {
        const parts = regionParts(r, facts);
        const total = linesOf(facts);
        const held = parts.reduce((s, p) => s + p.loc, 0);
        const drawn = new Set(page.rows.filter((row) => row.region === r.id).map((row) => row.part));
        return [
          ...(held === total ? [] : [`region ${r.id}: the parts hold ${held} lines but facts.json has ${total}`]),
          ...parts.filter((p) => p.loc > 0 && !drawn.has(p.id)).map((p) => `region ${r.id}: part "${p.name}" (${p.id}) is never drawn; move the text blocks that cover it`),
          ...(r.accent !== undefined && !parts.some((p) => p.hot) ? [`region ${r.id}: accent ${r.accent} names no part; vyo parts lists the part ids`] : []),
        ];
      }),
  },
  {
    id: "plate-parts", level: "fail", stage: "page", frames: ["plate"], about: "a plate encodes every line of the scan, represents every part, and distinguishes its accent part",
    run: ({ spec, facts, page }) => {
      const p = plateOf(spec, facts);
      const { region, parts, totalSliceLoc } = p;
      const total = linesOf(facts);
      const report = page.plate?.report;
      const out = [];
      if (totalSliceLoc !== total) out.push(`region ${region.id}: the plate's slices hold ${totalSliceLoc} lines but facts.json has ${total}`);
      // The page tallies the parts whose geometry it drew on the sheet; Node's own counts would always agree with themselves.
      if (report) {
        const drawn = new Set(report.parts ?? []);
        const missing = parts.filter((pt) => !drawn.has(pt.id));
        if (missing.length) out.push(`region ${region.id}: the plate represents ${parts.length - missing.length} of ${parts.length} parts; ${missing.map((pt) => `"${pt.name}" (${pt.id})`).join(", ")} ${missing.length > 1 ? "draw" : "draws"} nothing on the sheet; try another layout, and if every layout drops it, report it as an engine fault`);
      }
      if (region.accent !== undefined) {
        if (!parts.some((pt) => pt.hot)) out.push(`region ${region.id}: accent ${region.accent} names no part; vyo parts lists the part ids`);
        else if (report && !(report.accentCount > 0)) out.push(`region ${region.id}: the accent part produced no accented geometry on the plate`);
      }
      return out;
    },
  },
  {
    id: "row-variety", level: "fail", stage: "page", about: `every fill region changes width: its lines' spread over their mean is at least ${REGION.variety}`,
    run: ({ page }) => pageRegionStats(page).filter((s) => s.variety < REGION.variety).map(boxMessage),
  },
  {
    id: "thin-region", level: "warn", stage: "page", about: `every fill region is at least ${REGION.width}px across on average`,
    run: ({ page }) => pageRegionStats(page).filter((s) => s.width < REGION.width).map(thinMessage),
  },
  {
    id: "one-region", level: "warn", stage: "page", about: "the figure has more than one fill region, or dots, or an accent",
    run: ({ spec, page }) => {
      const regions = spec.figure.regions;
      const accent = page.rows.some((r) => r.hot) || spec.figure.texts.some((t) => t.hot);
      return fillIds(spec).length === 1 && regions.length === 1 && !accent ? ["the figure is one region with no accent; add a second region, dots or a hot label"] : [];
    },
  },
  {
    id: "palette", level: "fail", stage: "page", about: "every colour on the sheet is one of the theme's tokens, or in a field's rows one of the field's own",
    run: ({ spec, page }) => {
      const allowed = new Set(Object.values(tokensOf(spec)).map(rgb));
      const own = Object.fromEntries(Object.entries(fieldTokensOf(spec)).map(([id, tokens]) => [`region ${id}`, new Set(Object.values(tokens).map(rgb))]));
      const bad = [...page.texts, ...page.boxes].filter((t) => !allowed.has(t.color) && !own[t.where]?.has(t.color));
      return [...new Set(bad.map((t) => `${t.where} uses ${t.color}, not a ${spec.ground ?? spec.theme} token`))];
    },
  },
  {
    id: "hot-tagged", level: "fail", stage: "page", about: "the accent colour is used only where data-hot marks it",
    run: ({ spec, page }) => {
      const hot = rgb(tokensOf(spec).hot);
      const bad = [...page.texts, ...page.boxes].filter((t) => t.color === hot && !t.hot);
      return [...new Set(bad.map((t) => `${t.where} is in the accent colour without data-hot`))];
    },
  },
  {
    id: "copy", level: "fail", stage: "page", about: "no jargon, file paths or AI tells in the visible words",
    run: ({ spec, page }) => {
      const frame = frameOf(spec);
      const texts = [
        ...page.blocks.filter((b) => b.owner !== "render" && ROLES[frame]?.[b.role]?.prints !== "name").map((b) => [b.name, b.text]),
        ...page.rows.map((r) => [`region ${r.region}`, r.word]),
        ...page.dots.map((d) => [`region ${d.region}`, d.word]),
      ];
      const allow = spec.product?.name ? [spec.product.name] : [];
      return [...new Set(texts.flatMap(([name, text]) => textProblems(text, { allow }).map((p) => `${name}: ${p}`)))];
    },
  },
  {
    id: "notes", level: "fail", stage: "page", frames: POSTERS, about: "swiss: the footer shows the spec's notes; loose and signal: 0 to 2 paragraphs and exactly one legend",
    run: ({ spec, page }) => {
      const n = (pred) => page.blocks.filter(pred).length;
      if (frameOf(spec) === "swiss") {
        const shown = n((b) => b.name === "note");
        return shown === spec.notes.length ? [] : [`the footer shows ${shown} notes; the spec has ${spec.notes.length}`];
      }
      const R = ROLES[frameOf(spec)] || ROLES.loose;
      const [lo, hi] = R.paragraph.count;
      const paragraphs = n((b) => b.role === "paragraph");
      const legends = n((b) => b.role === "legend");
      return paragraphs >= lo && paragraphs <= hi && legends === 1 ? [] : [`the poster shows ${paragraphs} paragraphs and ${legends} legends; use ${lo} to ${hi} paragraphs and exactly one legend`];
    },
  },
  {
    id: "band", level: "fail", stage: "page", frames: ["swiss"], about: "the footer counts match facts.json",
    run: ({ facts, page }) => {
      const want = bandLine(bandCounts(facts));
      const got = page.blocks.find((b) => b.name === "counts")?.text ?? "";
      return got === want ? [] : [`the footer counts read "${got}" but facts.json gives "${want}"`];
    },
  },
  {
    id: "still", level: "fail", stage: "page", about: "the PNG and PDF show the finished poster: no row hidden and every mark at its full width, whatever motion the spec has",
    run: ({ spec, page }) => {
      if (page.cover) return page.cover.shown === page.cover.still ? [] : [`the cover's canvas shows frame ${page.cover.shown}, not its still, frame ${page.cover.still}; the PNG and PDF must show the still, so render again without changing the page`];
      if (page.plate) return page.plate.shown === page.plate.still ? [] : [`the plate's canvas shows frame ${page.plate.shown}, not its still, frame ${page.plate.still}; the PNG and PDF must show the still, so render again without changing the page`];
      const hidden = page.rows.filter((r) => r.opacity === 0).length;
      const marks = spec.figure.texts.filter((t) => t.role === "mark");
      const short = marks.filter((t) => (page.blocks.find((b) => b.name === t.id)?.rect.right ?? 0) - t.x < t.w - 1).map((t) => t.id);
      return [
        ...(hidden ? [`${hidden} rows are hidden in the still; the still must be the motion's last frame`] : []),
        ...short.map((id) => `mark ${id} is drawn short of its width in the still; the still must be the motion's last frame`),
      ];
    },
  },
  {
    id: "record", level: "fail", stage: "page", frames: ["loose", "signal", "cover", "plate"], about: "the record line is drawn once, with the commit and the date (a cover's or plate's record: its day, commit and counts)",
    run: ({ spec, facts, page }) => {
      const lines = page.blocks.filter((b) => b.name === "record");
      const frame = frameOf(spec);
      if (frame === "cover" || frame === "plate") {
        if (!spec.product.commit) return ["the record has no commit, which compose wrote; vyo sketch prints the exact value, or run git -C <repo> log -1 --format=%h and set it as \"commit\" in product"];
        const want = (frame === "plate" ? plateOf(spec, facts) : coverOf(spec, facts)).record.join(" ");
        return lines.length === 1 && lines[0].text === want ? [] : [`the ${frame}'s record reads "${lines.map((l) => l.text).join(" | ")}"; it should read "${want}"`];
      }
      if (lines.length !== 1) return [`the poster shows ${lines.length} record lines; it needs exactly one`];
      if (!spec.product.commit) return ["the record line has no commit; set product.commit to the short hash (vyo compose --repo fills it)"];
      const want = `${recordText(spec.product)}.`;
      return lines[0].text === want ? [] : [`the record line reads "${lines[0].text}"; it should read "${want}"`];
    },
  },
  {
    id: "headline-lines", level: "warn", stage: "page", frames: ["swiss"], about: "the headline fits in two lines",
    run: ({ page }) => {
      const h = page.blocks.find((b) => b.role === "headline");
      return h && h.lines > 2 ? [`the headline runs to ${h.lines} lines; two read best`] : [];
    },
  },
  {
    id: "luminous-source", level: "fail", stage: "spec", frames: ["luminous"], about: "each cited label source exists in the scan",
    run: ({ spec, facts }) => {
      const labels = spec.figure?.regions?.find((r) => r?.kind === "luminous")?.microType;
      if (!Array.isArray(labels)) return [];
      return labels.flatMap((label, i) => {
        if (typeof label?.source !== "string" || Object.hasOwn(facts?.files ?? {}, label.source)) return [];
        return [`microType[${i}].source: "${label.source}" is absent from the scan. Use a file listed in facts.files.`];
      });
    },
  },
  {
    id: "luminous-jargon", level: "fail", stage: "spec", frames: ["luminous"], about: "no code jargon in the luminous headline, legend, concept, or microType phrases",
    run: ({ spec }) => {
      const out = [];
      const checkStr = (where, s) => {
        if (typeof s !== "string" || !s.trim() || s.trim().startsWith("…")) return;
        const hits = isJargon(s);
        if (hits.length) out.push(`${where}: jargon: ${hits.map((j) => `"${j}"`).join(", ")} in "${s}"`);
      };
      checkStr("headline", spec.headline);
      const legend = spec.figure?.texts?.find((t) => t?.role === "legend")?.text;
      checkStr("legend", legend);
      const region = spec.figure?.regions?.find((r) => r?.kind === "luminous");
      checkStr("subject.concept", region?.subject?.concept);
      (region?.microType ?? []).forEach((m, i) => checkStr(`microType[${i}]`, m?.text));
      return out;
    },
  },
  {
    id: "luminous-subject", level: "warn", stage: "spec", frames: ["luminous"], about: "a luminous subject SVG uses soft-lighting primitives (gradients, blur, or opacity) instead of flat solid fills",
    run: ({ spec }) => {
      // Animated Contour draws the outline of each face, so a flat face is as good as a shaded one.
      if (luminousEngine(spec) === "contour") return [];
      const svg = spec.figure?.regions?.find((r) => r?.kind === "luminous")?.subject?.svg;
      if (typeof svg !== "string" || !svg.trim() || svg.trim().startsWith("…")) return [];
      const hasSoft = /<(linearGradient|radialGradient|feGaussianBlur)\b|\b(opacity|fill-opacity|stop-opacity)\s*=/i.test(svg);
      return hasSoft
        ? []
        : ["subject.svg has no <radialGradient>, <linearGradient>, <feGaussianBlur>, or opacity; flat solid fills quantize into clip-art on the 7px mosaic — add soft gradients, blurred glow layers, and shadow cavities"];
    },
  },
  {
    id: "luminous-tonal", level: "warn", stage: "page", frames: ["luminous"], about: "the rasterized luminous subject has continuous tonal richness (at least 4 active luminance bins and >= 18% mid-tone pixels)",
    run: ({ page }) => {
      const tr = page.luminous?.tonalRichness;
      if (!tr) return [];
      if (tr.activeBins < 4 || tr.midToneRatio < 0.18) {
        return [`subject.svg reads as flat clip-art (${tr.activeBins} active luminance bins, ${pct(tr.midToneRatio)} mid-tones; needs >= 4 bins and >= 18% mid-tones); add <radialGradient>/<linearGradient>, <feGaussianBlur> halos, and carved shadow cavities`];
      }
      return [];
    },
  },
  {
    id: "luminous-accent", level: "warn", stage: "page", frames: ["luminous"], about: "the focal crimson/vermilion accent covers 3% to 45% of lit mosaic cells; in an animated Contour some faces are red and some are not",
    run: ({ spec, page }) => {
      const m = page.luminous;
      const engine = luminousEngine(spec);
      if (m && engine === "contour") {
        if (m.redFaces === 0) return ["no part of the drawing is red, so the loop has nothing to end on; paint the part where the action happens red in subject.svg"];
        if (m.redFaces === m.faces) return ["every part of the drawing is red, so none stands out; keep one part red and paint the rest of the object blue in subject.svg"];
      }
      if (!m || engine !== "core") return [];
      if (m.accentShare < 0.03) return [`accent covers only ${pct(m.accentShare)} of lit cells (under 3%); add a brighter crimson/vermilion focal heart in subject.svg so the accent reads at thumbnail size`];
      if (m.accentShare > 0.45) return [`accent covers ${pct(m.accentShare)} of lit cells (over 45%); restrain crimson/vermilion to one focal heart so cool strata remain dominant`];
      return [];
    },
  },
  {
    id: "luminous-sanctuary", level: "fail", stage: "page", frames: ["luminous"], about: "zero bright mosaic cells collide with the rendered frameless headline, header, or legend",
    run: ({ page }) => {
      const n = page.luminous?.sanctuaryCollisions ?? 0;
      return n > 0
        ? [`${n} bright mosaic cell${n === 1 ? "" : "s"} collided with the frameless typography sanctuary; keep subject.svg calm inside the sanctuary or adjust subject.sanctuary`]
        : [];
    },
  },
  {
    id: "luminous-copy", level: "fail", stage: "page", frames: ["luminous"], about: "the header, headline and legend of a core style are inside the sheet, and the headline and legend print whole",
    run: ({ spec, page }) => {
      const copy = page.luminous?.copy;
      if (!copy) return [];
      const whole = (s) => String(s ?? "").trim().split(/\s+/).join(" ");
      const wanted = { headline: spec.headline, legend: spec.figure.texts.find((t) => t.role === "legend")?.text };
      return [
        ...copy.filter((c) => !inside(c.rect, page.sheet)).map((c) => `the ${c.name} runs off the sheet (${offEdge(c.rect, page.sheet)}); shorten it, or move subject.sanctuary to give it room`),
        ...Object.entries(wanted).flatMap(([name, text]) => {
          const printed = copy.find((c) => c.name === name)?.text ?? "";
          return printed === whole(text) ? [] : [`the ${name} is cut: it prints "${printed}", not the spec's whole text; this is an engine fault, report it`];
        }),
      ];
    },
  },
  {
    id: "tiles-data", level: "fail", stage: "spec", frames: ["tiles"], about: "the data file compose wrote matches the scan and the spec: the same files, lines, unit and passage, with nothing in the passage that looks like a secret",
    run: dataFindings,
  },
  {
    id: "tiles-fit", level: "fail", stage: "spec", frames: ["tiles"], about: "the object's tile area can be filled with exactly one square per unit, and the passage is long enough for its text",
    run: fitFindings,
  },
  {
    id: "tiles-exact", level: "fail", stage: "spec", frames: ["tiles"], about: "one tile per unit, none overlapping, no hole, no two touching tiles in one colour, and a bigger tile never holds fewer lines",
    run: exactFindings,
  },
  {
    id: "tiles-type", level: "fail", stage: "spec", frames: ["tiles"], about: "the headline fits between the margins, and the name has room beside the caption and the headline",
    run: typeFindings,
  },
  {
    id: "tiles-object", level: "warn", stage: "spec", frames: ["tiles"], about: "the object fills its field, shows both text and tiles, and is not mostly one-cell tiles",
    run: objectFindings,
  },
  {
    id: "tiles-drawn", level: "fail", stage: "page", frames: ["tiles"], about: "the page shows the same number of tiles as the caption, none overlapping, every letter, no Vyo orange, and type inside the margins and clear of the art",
    run: drawnFindings,
  },
];

/** Run one stage of the table. Returns `{ id, level, message }` for every finding. */
export function runChecks(stage, input) {
  const found = [];
  const frame = frameOf(input.spec);
  for (const c of CHECKS.filter((x) => x.stage === stage && (!x.frames || x.frames.includes(frame)))) {
    found.push(...c.run(input).map((message) => ({ id: c.id, level: c.level, message })));
    if (c.id === "spec" && found.length) break;
  }
  return found;
}
