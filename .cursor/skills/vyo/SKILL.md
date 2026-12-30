---
name: vyo
description: >-
  Use when the user asks to explain the app, walk through how it works for a
  client, PM or stakeholder, create a non-technical overview, demystify the
  codebase for someone who does not code, help someone sell or talk about their
  product, visualize the repo as a poster or cover, or draw the codebase.
  Find what the project does and draw one plain object for it, part real
  source, part colour tiles, one per file. Vyo prints it as a clean poster.
  Animated Collage, Contour and other styles are there on request.
---

# vyo

**Lead with a tile poster.** Follow "Make a tile poster" unless the user or the project context asks for another style. For a moving poster follow "Make an animated Collage" or "Make an animated Contour".

Run commands from the target repo. `<repo>` is the app's directory, `<name>` its folder name, and `<facts>` is `<repo>/vyo/<name>-facts.json`.

## Set up once

Use `npx vyo` when the project has `@litterthanlit/vyo` installed. Otherwise use `npx -y @litterthanlit/vyo` wherever this file says `npx vyo`. No project dependency is required.

Render tries Playwright’s Chromium and then Google Chrome. If both fail, follow the install command it prints. A GIF also needs `ffmpeg` on the path. Tile posters are stills, so they need neither `ffmpeg` nor `--gif`.

**Findings.** Use `sketch --strict` to return a failing exit code for every ✗ finding while keeping the preview. A `✗` line fails the poster and a `!` line weakens it; each names the one change to make, so make it, then run the same command again.

## Make a tile poster

One bold object says what the project does. Part of it is the project's own source, one character to a cell. The rest is colour tiles, one per file. Two short lines and a name sit under it.

Run from the target repo. Use the actual folder name for `<name>`.

```bash
npx vyo scan . --out vyo/<name>-facts.json
npx vyo show vyo/<name>-facts.json
npx vyo compose vyo/<name>-facts.json --repo . --out vyo/<name>-poster.json
```

1. **Find what the project does.** Read the README. Follow one input through the source to its result and check it against a test or an example. Write down what a person gets, in words they would use.
2. **Choose one plain object.** Someone who does not code must be able to name it from across a room: a map pin, an envelope, a padlock. It should do in real life what the project does in software. If the object would suit any other project as well, look again. Avoid gears, clouds, plugs, brackets and the project's logo.
3. **Decide where text becomes tiles.** Let the change carry the meaning. On the map pin, code goes in at the point and map tiles come out at the head. On the padlock, readable text goes round the shackle and is scrambled in the body. Put the seam where the work happens.
4. **Draw it.** In `object.layers` write closed SVG paths on a field 36 wide and 40 tall, with y down and the object standing on y 40. Layers paint in order: `text` prints source, `tiles` becomes tiles, `cut` removes. A layer with `"clip": true` repaints only what is already there.
   - Fill the field from y 2 down to y 40. Above y 2 the object touches the top of the sheet. Use thick parts, at least 4 units across, and straight or gently curved edges. Cells are square, so fine detail is lost.
   - Give tiles about half of the object or more. Cut holes and gaps wide, 3 units or more.
   - `dissolve` breaks up the seam: 0 is a clean edge, 1 or 2 a few loose cells, 4 a lot. Leave `columns` out and Vyo picks the grid.
   - Describe the object and the change in `object.note`, in one plain sentence.
5. **Write the headline.** At most 8 plain words over two lines, saying what the project does: "Puts a map / on any website." No technical terms. Set `product.name` as the project's own docs write it.
6. **Choose the passage.** Compose guesses. Find the lines that do the project's main job and print those:
   ```bash
   npx vyo compose vyo/<name>-facts.json --repo . --out vyo/<name>-poster.json --keep --passage src/send.js --start "export function send"
   ```
   `--keep` reads the source again and leaves your words and drawing alone. Vyo refuses a passage that looks like it holds a password or a key.
7. **Set the colours.** `ground` is `paper`, `straw` or `pink`. The first colours in `palette` go to the biggest folders.
8. **Sketch.** Make the change each line names and run it again until no `✗` is left and you can explain each `!`.
   ```bash
   npx vyo sketch vyo/<name>-poster.json --strict
   ```
   Open `<name>-poster-sketch.png`. It shows the art without the words. If you cannot name the object at once, redraw it.
9. **Render and look.**
   ```bash
   npx vyo render vyo/<name>-poster.json
   ```
   Open `<name>-poster-thumb.png`, which is 320px wide, and cover the headline. Can you still name the object? Then open the full PNG and read the first line of the source. Fix and render again if either fails.

Render writes HTML, a 2160×2700 PNG, the thumbnail, an SVG and a PDF. Follow "Reply in chat" when delivering.

**What one tile is.** Compose picks the unit that gives 24 to 260 tiles, and the caption says which. Keep the caption true: it must start `{count} files`, or whatever the unit is.

| `--unit` | One tile is | Compose picks it when |
|---|---|---|
| `file` | One source file | There are 24 to 260 files |
| `function` | One named function. Plain JavaScript and Python only | There are few files |
| `block` | A run of lines with no blank line in it | There are few files and functions cannot be counted |
| `line` | One line that is not blank. Bigger tile, longer line | The project is tiny |
| `folder` | One folder with everything in it | There are over 260 files |
| `group` | Up to N neighbouring files | There are over 260 files and folders do not divide them well |

With fewer than 17 tiles only a plain shape can be filled. Draw the tile area as one square, or as a simple rectangle, and put the detail in the text part.

**Worked examples.** Read the one whose idea is closest to yours, then draw your own object. Never reuse an object or its paths.

| Spec | Object | The change |
|---|---|---|
| [Leaflet](tiles/leaflet.json) | Map pin | Code at the point becomes map tiles at the head |
| [Nodemailer](tiles/nodemailer.json) | Envelope | The flap is being read, the body is ready to send |
| [Passlib](tiles/passlib.json) | Padlock | Text on the shackle is scrambled in the body |
| [Tone.js](tiles/tone.json) | Two joined notes | The first note is code, the second is sound |
| [Express](tiles/express.json) | Road that forks | The request comes up the road and its route lights up |

## Make an animated Collage

Run from the target repo. Use the actual folder name for `<name>`.

```bash
npx vyo scan . --out vyo/<name>-facts.json
npx vyo show vyo/<name>-facts.json
npx vyo compose vyo/<name>-facts.json --frame luminous --style collage --repo . --out vyo/<name>-collage.json
```

1. **Find a real action.** Read the README, follow one input through the source and verify the outcome in a test or example. Write a sentence someone can act out. Separate example values from product defaults. Keep the source paths for your reply.
2. **Design the object.** Sketch two ideas mentally. Pick the object whose shape changes at the exact moment the code makes a decision. A handoff note can travel along the fold of a paper plane. What would physically move, disappear or meet in this repo? If swapping in a different product name still works, look deeper.
3. **Study the drawings beside this skill.** Read [Hypher](collage/hypher.json) and the example closest to the action. Keep the new scan's facts and metadata. Write fresh paths. Select the motion that explains the behavior.

| Action | `motion.effect` | How to draw for it |
|---|---|---|
| Send or hand off | `flight` | Point toward the upper right. Use a bright leading face, a shaded underside and a narrow red crease that leads to the tip. |
| Expire or consume | `dissolve` | Erosion starts at the bottom. Put the expendable part there. [Redis](collage/redis.json) loses its teeth first. |
| Join two sides | `join` | The two sides move apart along the long axis of the drawing. Make the central connection red so it disappears and locks back in. See [Git](collage/git.json). |
| Route or select | `trace` | A pulse travels upward. Draw an unbroken red path from bottom to destination and keep the unused paths cool. See [Express](collage/express.json). |

4. **Fill the JSON.** Keep `style: "collage"`, `palette: "prism"` and start with `"motion": {"kind":"collage","effect":"flight","seconds":8}`. Change the effect above and use 4–12 whole seconds. Set `figure.regions[0].accent` to a relevant scanned area. Describe the interpretation in `subject.concept`. Put the drawing in `subject.svg` as a string.
   - Use a black rectangle behind one large silhouette in `viewBox="0 0 840 1190"`. Aim for 700–800 units across its longest dimension. The renderer centers it above a fixed caption. Omit sanctuary and refraction overrides. Leave `microType` empty.
   - Cut generous holes and gaps. Shade broad planes with gradients from ice through cyan and blue to indigo. Use pure red on one meaningful seam or moving part, wide enough to survive at thumbnail size. Vyo generates the texture. Keep lettering, fine lines, chips, scripts and animation out of the SVG.
   - Set the short product name, a one-line headline describing the action and a brief legend in `figure.texts[0].text` explaining what changes. Keep the caption readable while the drawing moves.
5. **Inspect before sharing.** Run the commands below. Look at the thumbnail with the title covered. Can you name the object and locate the active part? If edges merge, widen the gaps. If a face disappears, lighten its gradient. Watch a full loop and check the direction, the moment of change and the return. Fix the drawing and render again when an action is unclear.

```bash
npx vyo sketch vyo/<name>-collage.json --strict
npx vyo render vyo/<name>-collage.json
```

Share the standalone animated HTML and a PNG preview. Click or press Space on the focused poster to pause. Reduced motion starts paused. Add `--gif` to render for MP4 and GIF with ffmpeg. For the original static Collage layout remove `motion` and follow the sanctuary guidance below. For other styles compose a fresh scaffold with the desired style. Follow “Reply in chat” when delivering.

## Make an animated Contour

Contour draws the object as thin glowing lines on black. Each face is its own hill of lines. In the loop the lines sink away, the faces draw back one after another and the red part comes last.

```bash
npx vyo compose vyo/<name>-facts.json --frame luminous --style contour --repo . --out vyo/<name>-contour.json
```

Follow the Collage steps above with these differences:

- Keep `"style": "contour"`, `"palette": "prism"` and `"motion": {"kind":"contour","seconds":8}`. Contour has one motion, so it takes no `effect`. Use 4–12 whole seconds.
- Draw a few broad cool faces with clear black gaps between them and one red part. The gaps keep the faces apart at thumbnail size. A narrow sliver has no room for lines.
- Check the PNG and the thumbnail. Every face should read as a separate hill and the red part should be the first thing you see.

**Turn a Collage into a Contour.** Copy its spec, set `style` to `contour`, `palette` to `prism` and `motion` as above. The drawing and the words stay as they are.

Then run `sketch --strict` and `render` on the new spec as for Collage. Working out the lines takes a few seconds. The HTML keeps them, so it opens at once. For the still Contour with printed labels, compose with `--palette crimson` or another core palette and follow “Make a luminous poster”.

## Pick an art direction

Keep the chosen medium when revising an existing poster. With no look flags compose starts a tile poster. Before tiles, it started a Collage: that now needs `--frame luminous --style collage`.

| Art direction | Command | Best for |
|---|---|---|
| **Tile poster** | `compose <facts> --repo <repo>` | The default. One plain object, part source and part tiles, that says what the project does |
| **Animated Collage** | `compose --frame luminous --style collage` | One action in a looping cutout illustration |
| **Animated Contour** | `compose --frame luminous --style contour` | One object with clear faces, in looping lines |
| **Luminous Print** | `compose --frame luminous --style obsidian\|optics --palette crimson\|pine\|abyss`, or `--style alabaster\|riso\|contour --palette vermilion\|cobalt` (still `contour` also takes the dark three) | Bespoke visual explanation of *whatever* the repo is: author ONE soft-lit SVG metaphor (radial/linear gradients, Gaussian blur glow, shadow cavities, one glowing focal accent heart), and vyo refracts it through real codebase LOC/import strata into any of **5 print styles** (`obsidian`, `alabaster`, `optics`, `riso`, `contour`) with zone-anchored plain-language micro-type and frameless typography |
| **Data-as-Art Vector Plate** | `compose --frame plate --plate topo\|blueprint --layout editorial\|blueprint\|macro\|classic --ground obsidian\|carbon\|abyss\|graphite\|bone` | Album-cover / gallery print driven straight from the codebase: marching-squares topographic elevation maps (`topo`) or octilinear PCB circuit schematics wired from real imports (`blueprint`), with `pulse`/`signal` looping GIFs |
| **Studio-Lit 3D Cover** | `compose --frame cover --finish studio\|halftone\|wireframe\|type --layout editorial\|classic\|blueprint\|macro --ground obsidian\|carbon\|abyss\|graphite\|bone` | Sculpted 3D product object cut by real line shares: continuous-tone studio lighting (`studio`: softbox key + Fresnel rim + distance-field AO + film grain), precision 22.5° `halftone` dot-matrix, smoked-glass `wireframe` contours, or classic 6px Commit Mono `type` relief across 22 ready silhouettes or traced PNG masks |
| **Zine / Turntable Cover** *(opt-in looks)* | `compose --frame cover --look xerox\|spin --ground bone\|obsidian\|carbon\|<legacy>` | Expressive `xerox` 2-plate photocopy treatment (`copier` loop) or 360° kinetic `spin` turntable in `type` finish |
| **Editorial Shape Poster** | `compose --field shape --style relief\|rings\|symbols [--frame signal]` | Custom drawn silhouette (`ops`), ready object (`like`), or traced PNG logo (`mask`) with serif (`loose`) or brutalist (`signal`) typography |
| **Architectural Field** | `compose --field seismic\|orbit\|slabs\|river\|... [--frame loose\|signal]` | Full-sheet typographic fields driven by LOC, files, and imports across 15 field engines |

**Primary recommended palettes (`--ground` for plates/covers):** Start from the 5 refined studio & archival gallery palettes — **`obsidian`** (near-black `#09090B` + cyan), **`carbon`** (warm charcoal `#111113` + copper), **`abyss`** (deep midnight `#070D1A` + blue), **`graphite`** (slate dark `#14171C` + violet), and **`bone`** (archival warm paper `#EFECE6` + ultramarine). Legacy grounds (`navy`, `charcoal`, `forest`, `paper`, `cobalt`, `xerox`, `riso`, `blood`, `acid`) remain available as opt-in grounds for backward compatibility.

All plates and covers support 4 gallery `--layout`s (`classic`, `editorial`, `blueprint`, `macro`) and 3 `--format`s (`poster` `840×1190` default, `square` `960×960` album cover, `og` `1280×640` landscape Open Graph card). To showcase 2–4 plates or covers side by side in one gallery contact sheet (and optional synchronized GIF), run `npx vyo series <spec1> <spec2> [...] --out <base> [--gif]`.

## Make a luminous poster

A luminous poster lets you draw **whatever the repo actually is** — one evocative, soft-lit visual metaphor — and refracts it through the codebase's real file sizes and cross-area imports across **5 signature print styles** and **5 curated palettes**, paired with Vyo's frameless typography and zone-anchored plain-language micro-type. Follow these steps in order; you need nothing else in this file except "Reply in chat".

**5 core print styles (`--style`):**
- **`obsidian`** — deep velvety dark `7px` optical mosaic (`120×170`) with glowing chromatic strata.
- **`alabaster`** — crisp daylight `7px` mineral-slate & vermilion/cobalt screenprint mosaic.
- **`optics`** — full-resolution continuous darkroom refraction with horizontal slice cuts, kinetic trails, cyan-paired chromatic dispersion, specular halation, and fine 35mm monochrome film grain.
- **`riso`** — 3-plate tactile risograph on warm archival washi paper (`#F6F3EB`) with codebase-driven horizontal plate misregistration, optical `multiply` overprint, and 2-octave cotton-fiber ink grain.
- **`contour`** — sculpted Marching Squares topographic elevation iso-lines (works on both dark carbon and warm bone grounds) with glowing accent contours, codebase fault-line ticks, and cartographic label breaks. Compose this still print with a core `--palette` or `--theme alabaster`. Without either, compose starts the animated Contour.

**2 editorial treatments (`--style`):**
- **`raster`** *(opt-in, default palette `straw`)* — two-ink vertical-stroke print (`#152347` deep indigo on `#EFE2BE` warm straw) built from 93 evenly spaced strokes (`18px` physical pitch = `3.0px` at `280px` thumbnail for zero moiré), unprinted straw highlights, and quiet `Newsreader` serif typography in the sanctuary pocket. Omit `microType` or leave it empty. Labels are unsupported.
- **`collage`** *(remove motion for the classic print, default palette `prism`)* — dense, colorful micro-textured cutout fragments separated by deep black space (`#050507`) whose own crisp rectangular edges sculpt the subject silhouette, paired with quiet warm-ivory `Newsreader` serif typography. Omit `microType` or leave it empty. Labels are unsupported.

**Curated palettes (`--palette`):**
- Core dark grounds: **`crimson`** (`#090A0D` + crimson, default for dark styles), **`pine`** (`#0A1311` + molten amber), **`abyss`** (`#070C18` + electric cyan).
- Core light grounds: **`vermilion`** (`#F2F3F6` / warm `#F6F3EB` + vermilion, default for light styles), **`cobalt`** (`#EFECE6` / warm `#F4F1EA` + Klein cobalt).
- Obsidian and Optics take `crimson`, `pine` and `abyss`. The still Contour takes all five core palettes. Alabaster and Riso accept all five too, but print a dark one in vermilion. Without `--style`, `--palette vermilion` or `cobalt` composes Alabaster. The animated Contour takes only prism. Raster also supports straw and prism. Collage supports prism, crimson, pine and abyss.
- Opt-in editorial grounds: **`straw`** (`#EFE2BE` warm straw + `#152347` deep indigo, default for `raster`), **`prism`** (`#050507` deep black + warm ivory type & full-spectrum cutouts, default for `collage` and the animated Contour).

**Auto dark/light SVG normalization:** You only need to author **one** tonally rich `subject.svg` (whether painted on `#000000` or `#FFFFFF`). The engine automatically detects the SVG's source polarity, extracts continuous normalized channels, preserves your typography sanctuary pocket, and renders natively across all styles without redrawing. For batch sets (`npx vyo series`), Vyo shares one Chromium instance and reuses subject preprocessing across styles of the same drawing.

1. Scan the repo:
   ```bash
   npx vyo scan <repo> --out <facts>
   ```
   For libraries, databases, or CLI tools with no web routes, run `npx vyo show <facts>` to inspect `LEAF AREAS` and `LARGEST SOURCE FILES` before reading source.
2. Compose the scaffold (pick `--style` and optional `--palette`; `--theme obsidian|alabaster` also remains supported for backward compatibility):
   ```bash
   npx vyo compose <facts> --frame luminous --style obsidian --palette crimson --repo <repo> --out <repo>/vyo/<name>-obsidian.json
   ```
   Compose prints every codebase area with its share of the code (`*` strong accent candidate, `-` surrounding code) and writes placeholders for `product.name`, `headline`, `legend`, `accent`, `subject.concept`, `subject.svg`, and (for core styles) `microType`.
3. Read the README and trace one real action in the source. What arrives, what decides or changes, and what comes out? Write the behavior down in one plain sentence and explicitly separate **source facts**, **concrete example values** (identify any example number as an example), and **visual interpretation**. Verify the result against a test or example. Distinguish the product’s job from behavior supplied by an example app. A scan can miss a route or service.
   - Imagine two objects whose physical behavior explains that action. Choose the one that makes the decision visible without a caption. Test the silhouette with the title hidden: can a stranger name the object and describe what happens to it? If swapping the repo name would still make sense, revisit the code. Draw new paths for this repo. Never pick a stock silhouette or copy a gallery subject.
   - Make one object dominate the sheet. Use an edge, joint, aperture, fracture, or change of direction to show where the action happens. Let the accent follow the chosen path. Leave a natural negative-space pocket for the typography. Keep text, panels, arrows, badges, keys, ornamental metrics, fabricated dimensions, and UI cards out of the SVG.
   - Pick the medium for the form. Use Obsidian for luminous masses, Alabaster for clear negative space, Optics for light and motion, Riso for overlapping shapes, Contour for depth, opt-in `raster` for portrait-scale two-ink tonal engraving, or opt-in `collage` for dense chromatic clusters separated by deep black space. For a comparison, reuse the exact same SVG. Change only style, palette, corresponding theme and legend. Keep the default delivery to one strong print.
4. Author `subject.svg` (`viewBox="0 0 840 1190"`, max 64 KB, no `<script>` or external URLs):
   - Paint with **continuous soft light**, NOT flat solid fills: use `<radialGradient>`, `<linearGradient>`, `<feGaussianBlur>` glow halos, translucent overlapping forms, and **carved dark shadow valleys** (`#000000` blurred paths on dark SVGs; crisp `#FFFFFF` ridge slits on light SVGs) so every print style has rich mid-tones, chiaroscuro, and specular crests to grab onto.
   - For core styles, give the product's focal accent part **one glowing red/vermilion/crimson heart** (`#E52D38` / `#CC262F`) surrounded by cool glacier-cyan, sapphire, cobalt, or twilight-amethyst (on dark SVGs) or ice-mist and deep mineral slate (on light SVGs) — aiming for ~5–25% of lit area in the accent. For `collage`, sculpt bold distinct clusters separated by crisp black voids.
   - For `raster`, draw for the 93 strokes across the sheet. Use broad dark masses, open paper cutouts and crisp edges. Keep gradients inside the object. If a glowing drawing turns to haze at thumbnail size, redraw its silhouette and enlarge the part that explains the action. Reserve a clear pocket for a short title and one concrete example.
   - Leave the **typography sanctuary** calm and open: left-middle (`x 0..396, y 392..742`) on dark-authored SVGs, or top-left (`x 0..540, y 0..252`) on light-authored SVGs (or specify a custom `subject.sanctuary` `{ x, y, w, h }`).
   - Optionally supply `subject.refractMaskSvg` (white = preserve razor-crisp form, black = full codebase strata refraction) — prefer a smooth full-width vertical or diagonal `<linearGradient>` band rather than small shapes so refraction transitions cleanly across the wake — or omit it to let the engine auto-derive a smooth spatial mask from your lighting gradients.
5. Set `product.name`, a plain headline about the outcome (≤72 characters), a short legend (≤140 characters — naming what the palette color marks for core styles, or one plain sentence explaining what happens in the drawing for `raster`/`collage`), the `accent` area and `subject.concept`. Use the real product area for the accent, even when an example supplies the story.
   - For core styles, write 18–28 short labels in `microType`. Give each one a `text` (≤28 characters), normalized `u` and `v` coordinates, and a `style` of `core`, `part` or `whisper`. Let a reader follow a concrete input through the focal point to a specific result. Avoid decorative filler. (For `raster` and `collage`, leave `microType: []` so the object and quiet serif pocket carry the poster.)
   - For the key claims add a `source` to the label. Use the exact repo-relative path in `facts.files` that you read. Vyo checks that it exists and leaves it out of the print and HTML. You verify what it does.
6. Sketch and visually inspect before full render:
   ```bash
   npx vyo sketch <repo>/vyo/<name>-obsidian.json
   ```
   Open `<name>-obsidian-sketch.png`. Verify 0.5-second recognizability, rich chiaroscuro (`luminous-tonal`), balanced focal heart (`luminous-accent` on core styles), clean sanctuary (`luminous-sanctuary`), whole copy on the sheet (`luminous-copy` on core styles), and zero jargon (`luminous-jargon`). Iterate if needed.
7. Render the final `1680×2380` PNG, `280px` thumbnail, and PDF (luminous output files derive their stem from the spec filename, so multiple styles can sit in the same folder without overwriting each other):
   ```bash
   npx vyo render <repo>/vyo/<name>-obsidian.json
   ```
   Open both the full PNG and `-thumb.png` to check for moiré, crushed shadows, accidental tangencies, orphan lines, and fragile lettering at gallery and thumbnail scale, then show the finished print inline with PNG and PDF links. Explain how the highlighted feature works in one sentence and link the supporting code. Identify example-specific details.

## Make a plate (Data-as-Art)

A plate turns the codebase's real file slices, line counts, and import graph into pure high-resolution vector art on a gallery layout. Follow these steps in order; you need nothing else in this file except "Reply in chat".

1. `npx vyo scan <repo> --out <facts>`
2. Choose a plate kind and compose the scaffold:
   ```bash
   npx vyo compose <facts> --frame plate --plate <topo|blueprint> --layout <editorial|blueprint|macro|classic> --ground <obsidian|carbon|abyss|graphite|bone> [--format poster|square|og] --repo <repo> --out <repo>/vyo/<name>-poster.json
   ```
   - `topo`: marching-squares topographic elevation map rising around each area's lines and import passes (`motion: { kind: "pulse" }`).
   - `blueprint`: octilinear PCB / circuit schematic with proportional part chambers and chamfered import traces (`motion: { kind: "signal" }`). Pairs especially well with `--layout blueprint`.
   Compose auto-splits any part over 40% of the code, sets the matching `motion`, writes the legend pattern, and prints every part (`*` good accent candidate, `-` surrounding code).
3. Read the repo's README. Open the spec compose wrote and replace every value that starts with `…`:
   - `product.name`: the name customers see, as the README writes it.
   - `headline`: one plain sentence, at most 72 characters, on what the product does for a person.
   - `accent`: the id of the part the product is about (never a part marked `-`).
   - `names`: every part, lowercase, at most 24 characters, saying what it does for a person ("sign-in", "the plan"). Never a folder, file, or company name.
   - The legend's `text`: delete the leading `…`, put the product's name for `<product>` and the accent's plain name for `<the accent's plain name>`, keeping the colour word for your `ground` (`cyan`, `copper`, `blue`, `violet`, `ultramarine`, etc.) and the plate's measure words.
4. `npx vyo sketch <repo>/vyo/<name>-poster.json`. Act on every finding, open `<name>-sketch.png`, and re-run sketch until clean.
5. `npx vyo render <repo>/vyo/<name>-poster.json --gif`. It writes the PNG, thumbnail, PDF, looping GIF, and MP4, and runs `plate-parts` and every page check. Act on any finding and render again.
6. Reply as "Reply in chat" says, with the PNG, PDF, and GIF.

## Make a cover (Sculptural 3D)

A cover builds one bold 3D object, cut into layers by the codebase's real line counts, with the part the product is about in the accent colour.

1. `npx vyo scan <repo> --out <facts>`
2. Compose the scaffold (defaulting to a refined gallery palette and choosing your finish and layout):
   ```bash
   npx vyo compose <facts> --frame cover --finish <studio|halftone|wireframe|type> --layout <editorial|classic|blueprint|macro> --ground <obsidian|carbon|abyss|graphite|bone> [--look living|xerox|spin] [--format poster|square|og] [--crop center|bleed-right|macro] --repo <repo> --out <repo>/vyo/<name>-poster.json
   ```
   - **Finishes (`--finish`):** `studio` (continuous-tone studio lighting with softbox key, Fresnel rim, distance-field AO, accent bloom, film grain & subtle 5px micro-type shimmer), `halftone` (precision 22.5° dot-matrix with accent bloom), `wireframe` (smoked-glass Fresnel body with 3D latitude/longitude/elevation hairlines), or `type` (default; classic 6px Commit Mono typographic relief, also used by `--look xerox` and `--look spin`).
   - **Layouts (`--layout`):** `editorial` (Swiss gallery grid with top-left title, archival record & part breakdown), `classic` (top metadata columns + bottom display name), `blueprint` (drafting perimeter frame + bottom-right title block), or `macro` (full-bleed monumental crop with translucent corner plaques).
   Compose splits any part over 40% of the code into its folders or files, picks a matching object from the 22 ready silhouettes, sets the strata and motion (`turn` for `living`/`spin`, `copier` for `xerox`), and writes the legend pattern. It prints every part with its share of the code (`*` strong accent on this object, `-` surrounding code).
3. Read the repo's README. Open the spec compose wrote and edit it in place: replace each value that starts with `…`, and change nothing else. Never write the spec from scratch; it holds the commit, the date and the splits.
   - `product.name`: the name customers see, as the README writes it.
   - `headline`: one plain sentence, at most 72 characters, on what the product does for a person.
   - `accent`: the id of the part the product is about, the code that does the product's main job. Never a part marked `-`. A `*` only says the part will look good; if the part the product is about has none, choose it anyway, and the sketch says how to make it show.
   - `names`: every part, lowercase, at most 24 characters, saying what it does for a person ("sign-in", "the plan"). Never a folder, file or company name.
   - The legend's `text`: delete the leading `…`, and put the product's name for `<product>` and the accent's plain name for `<the accent's plain name>`. Match the accent colour word (`cyan`, `copper`, `blue`, `violet`, `ultramarine`, or legacy `orange`/`pink`/`yellow`) that compose wrote for your chosen `ground`.
   - `shape`: compose picked one of the 22 objects and said why. Keep it, pick another from `npx vyo shapes` whose "for ..." fits the product better (and update the object's name in the legend), or trace a custom PNG with `{ "mask": "path/to/silhouette.png" }`.
   - Optional 3D solid override (`region.solid.kind`): `"dome"` (sculpted organic volume, default), `"extrude"` (crisp architectural slab with side walls — great for `plug`, `anvil`, `fast-forward`, `monolith`, `key`, `bolt`, and `spin`), or `"revolve"` (axisymmetric lathe — great for `flask`, `bulb`, `bell`, `pear`, `cup`).
4. Pick a curated `ground` palette (free hex colours are refused so contrast always hits):
   - **Primary studio & archival palettes (recommended defaults):** `obsidian` (`#09090B` + cyan), `carbon` (`#111113` + copper), `abyss` (`#070D1A` + blue), `graphite` (`#14171C` + violet), `bone` (`#EFECE6` + ultramarine).
   - **Legacy & opt-in palettes (backward compatibility):** `navy`, `charcoal`, `forest`, `paper`, `cobalt`, `xerox`, `riso`, `blood`, `acid`.
   Leave out `series` for a single cover; set it, like `"02/04"`, only for a numbered set (or let `vyo series` render a numbered grid of 2–4 covers/plates).
5. `npx vyo sketch <repo>/vyo/<name>-poster.json`. Act on every finding, then sketch again until none is left. Open the sketch PNG: say in one word what the object is; if the word is wrong, pick another object.
6. `npx vyo render <repo>/vyo/<name>-poster.json --gif`. It writes the PNG, thumbnail, PDF, looping GIF and MP4. Act on any finding and render again.
7. Reply as "Reply in chat" says, with the PNG and the GIF.

## Make the poster

1. Scan: `npx vyo scan <repo> --out <facts>`.
2. Summarise: `npx vyo show <facts>`.
3. List the parts: `npx vyo parts <facts>`. Each line has an id like `area:lib/plan`, its share of the lines, its files and its scanned name. A name followed by `!` needs a plain name.
4. Read `README*`, `docs/` and `project-context.md` beside this file if the owner wrote one. Write the product's name and its story in one sentence: what it does for a person. Every claim must point at the scan, the docs or the code.
5. Choose the look (see "Choose the look"): a drawn/traced shape or a generated/architectural field (`seismic`, `orbit`, `river`, `slabs`, etc.), the frame (`loose` or `signal`) and the theme. Choose the accent part: the part the story is about. Run `parts <facts> --field <field>` again for the field you chose: a river splits the code into finer parts, a shape into at most 12 (a relief 14).
6. Write the scaffold:
   ```bash
   npx vyo compose <facts> --field shape --style relief --accent area:lib/plan --repo <repo> --out <repo>/vyo/<name>-poster.json
   ```
   Add `--frame signal` for the high-contrast grotesque frame and `--theme dark` for a dark sheet. `--style` alone means `--field shape`. With neither `--field` nor `--style`, compose picks a generated field you have not used lately and prints the pick. `--accent` refuses an id that `parts` did not list. `--repo` gives the record line its commit. Compose refuses to overwrite an existing spec, which may hold your words, unless you pass `--force`. For a generated field compose puts the label, headline, legend, a paragraph and the parts list into the corners the field leaves empty and prints them; for a shape it writes the texts with no coordinates, and the engine places them around the shape.
7. Replace every `…` value: the product name, the field's `fits`, the headline, the legend, the paragraph, the names, for a wave the `sentence`, and for a shape the `shape` (see "Draw the shape"). Render rejects any placeholder left.
8. Sketch: `npx vyo sketch <repo>/vyo/<name>-poster.json`. It prints the sheet, the text boxes and the corners, then runs every check that needs no browser, each line at the level render gives it. Act on every finding. If a corner is cramped, or two text boxes touch, move a block into a corner with room or delete the paragraph.
9. Render: `npx vyo render <repo>/vyo/<name>-poster.json`. For a GIF, add `motion` to the spec and pass `--gif`.
10. Act on every finding. Render exits 1 while a `✗` line is left.
11. Open the PNG at full size and `<repo>-poster-thumb.png`, the poster at 1/6 scale that `render` writes beside it. The accent part must stand out at thumbnail size, the legend must match what you see, and no name may read as code. If not, change the accent, a name or a block, and go back to step 8.
12. Reply in chat in the format below.

## Choose the look

A look is three choices: what draws the form, the frame around it, and the sheet.

**Draw a shape or generate a field.** Draw a `shape` when one object a stranger would name in a second stands for the product (a jar for a pantry, a paper plane for a hand-off, a prism for an engine), or the owner asks for a picture. Draw it from `ops`, pick one of the 22 ready silhouettes with `{ "like": "<name>" }`, or trace a PNG with `{ "mask": "<path>" }` (see "Draw the shape"). Its `style` sets the look over the silhouette:

- `relief`: the default. A lit volume in fine 6px type, each part a layer of its own name, the accent glowing. The object is the poster's pull, with quiet space around it.
- `symbols`: the silhouette in shaded clusters of `- : = + #`, like ASCII art, lit from the top left, the accent's rows in the accent colour. On charcoal in the signal frame with one orange accent it reads as fine grey marks with one hot band. The parts' names do not print, so add the parts list.
- `rings`: the names along the outline, ring inside ring. Only for a fat, round object.

Generate a field when no single object fits, or when the codebase's own architecture is the story. Pick the one whose form is the story; the `fits` check wants a word that starts with one of its keywords. `npx vyo shapes` lists all 15 fields with when each was last used; take one you have not used lately, and never default to wave.

- **seismic**: Joy Division–style stacked codebase ridgelines — each part's peak height encodes its lines, peak count its files, and peak sharpness its cross-area imports, with foreground ridges cleanly occluding background ridges. "pulse", "ridge", "wave", "signal", "peak".
- **orbit**: architectural dependency constellation — discs sized by lines, ranked into core/inner/outer orbits by real import centrality, connected by dotted cross-area import chords. "orbit", "centre", "center", "core", "link", "tie".
- **wave**: one band of rows bent down the page. Flow or a hand-off. "travel", "flow", "hand", "move".
- **terrain**: a peak per part, as tall as its code and as wide as its files. What is big. "big", "weight", "matters", "most".
- **river**: streams of digits merging into one channel from real cross-area imports. Many into one. "merge", "join", "many", "one".
- **radial**: a triangle of type from an apex. "spread", "out", "from", "centre", "center".
- **sphere**: type-built globes that flatten down the page. "curve", "round", "fold", "flat".
- **scatter**: separate clouds of type. "scatter", "speck", "cloud", "dust".
- **shatter**: a grid broken along a fault. "break", "grid", "split", "apart".
- **glyph**: one giant letter; set `letter`. "letter", "mark", "sign", "name".
- **bleed**: a form whose centre is off the sheet. "crop", "bleed", "edge", "off".
- **slabs**: stacked slabs with staggered ends. Layers. "stack", "slab", "bar", "layer".
- **spiral**: a coil. "spin", "coil", "spiral", "turn".
- **contour**: nested rings around a few hills. "contour", "level", "map", "ridge".

Every field from `scatter` to `contour`, plus `seismic` and `orbit`, takes `symbols: true`: the form drawn in sparse clusters of `- : = + #`, shaded by depth, like ASCII art. `seed` moves a generated field's composition; compose writes one, and `0` is the field's own form. A field preference in `project-context.md` wins.

**The frame.** `plate` renders pure high-resolution vector data art (`topo`, `blueprint`) on 4 gallery layouts (see "Make a plate"). `cover` builds a sculpted 3D object with selectable finishes (`studio`, `halftone`, `wireframe`, `type`) and 4 gallery layouts across `poster`/`square`/`og` (see "Make a cover"). `loose` (the default for fields) puts serif words in the room the field leaves, with a record line. `signal` is the high-contrast grotesque frame with archival `meta` and highlighter `mark`s (see "Signal frame"). `swiss` is a masthead over a footer of notes, for a repo with no git history. A shape draws in `loose`, `signal` or `cover`.

**The sheet.** `--theme light` (paper) or `dark` (navy, charcoal in the signal frame) for poster frames; `--ground` (preferring `obsidian`, `carbon`, `abyss`, `graphite`, `bone`) for plates and covers. One accent colour; a second colour has to justify itself.

## Draw the shape

**Fast path — trace a custom PNG silhouette in 3 lines:**
1. Find or export any high-contrast dark-on-white (or transparent) PNG logo, mascot, hardware outline, or icon (up to 4096px).
2. Write `"shape": { "mask": "path/to/icon.png" }` (or bundled `"wings"` / `"trace"`).
3. Run `vyo sketch` and `vyo render` — every finish (`studio`, `halftone`, `wireframe`, `type`), look (`living`, `xerox`, `spin`, `relief`, `rings`, `symbols`), and solid (`dome`, `extrude`, `revolve`) works on traced masks identically to `ops`.

Or pick/draw a silhouette:
1. Pick one object a stranger would name in a second, tied to the story. Never a heart, a plain circle or a box. Simple reads: a 3-op flask was legible at once, an 11-op locomotive half legible.
2. If one of the 22 objects in `npx vyo shapes` fits (classic: `stopwatch`, `flask`, `plane`, `pear`, `key`, `bell`, `cup`, `bolt`, `lighthouse`, `kite`, `bulb`, `lantern`; industrial/graphic: `prism`, `plug`, `anvil`, `turbine`, `radar`, `disc`, `monolith`, `tuning-fork`, `fast-forward`, `compass`), write `"shape": { "like": "<name>" }` and skip to step 6. Otherwise name the one feature that makes it that object, like the jar's lid and shoulders. Draw it in 3 to 6 ops in a 100-unit box, y down, with that feature large, about as tall as it is wide or taller. Leave out small repeated details such as wheels or windows: they merge at thumbnail size. Keep a post or stem short: a long thin limb takes the object's height and reads as a pole with a small head. `compose --field shape` prints the format.
3. A traced PNG shape takes `fit` (except on a cover) and no `ops` or `rotate`.
4. Leave `fit` out: the engine fits the shape inside the sheet and centres it in the room the words leave. Set `fit` only to bleed it off an edge on purpose. Leave `x` and `y` out of the text blocks too: the engine places them in the room the shape leaves. Pin a block with `x` and `y` only for a reason, like a hole cut for the legend or a `mark` laid over it.
5. If `shape-dominant` says to split a part, add the `"split"` it gives to the region and run `parts <facts> --field shape --style <style> --split <its id>`. Its folders become parts, or its files when it has no folders; if it was the accent, put the accent on the one the story is about.
6. Set the `style` (see "Choose the look"). Rings want a fat, round object with a hole cut where the legend should sit, and `"echo": 6` adds faded outlines; a thin or spiky shape starves them, so take relief, or fatten it until `shape-rings` is quiet.
7. Sketch, then open `<name>-sketch.png`; it shows the shading of the form. Say in one word what you see. If that word is not the object, redraw it simpler. Act on every finding.
8. Render and look at the thumbnail again.

A relief needs no hints: the default is a rounded volume lit from the top left. Add one only for a feature the outline cannot show, and sketch again after each:

- `"face": "lit"` or `"dim"` on an add makes it a flat facet toward or away from the light, like a paper plane's wing and keel.
- `{ "crease": kind, ... }` folds the surface along that kind's outline, or along a capsule's or arc's centre line, like a lid's ridges. It never changes the silhouette.
- Region `bevel` (0 to 1, default 0.7) is how much of the form is rounded: 0.2 for a flat top, 1 for a dome.
- Region `strata` turns the layers: `{ "by": "angle", "angle": 135 }` across a diagonal form, `{ "by": "depth" }` for shells from the outline in.

## The words

- **Headline.** One plain sentence about the outcome for the user, at most 72 characters. It is the only large type.
- **Legend.** Required. One or two sentences, at most 180 characters, that say what the picture encodes. Name the accent part by its plain name and the measure: "code" or "lines" for most fields, plus "files" or "wide" for a terrain, "merge", "join" or "flow" for a river, "link", "orbit", "tie", "connect", "wire" or "import" for an orbit, and "code" plus "type", "size" or "bigger" for a shape ("area" for rings; a relief or symbols: "as big as its code"). Example: "Every peak is a part of Pantry, as tall as its code and as wide as its files. The orange peak is the plan."
- **Fits.** On the field region, at most 160 characters, never drawn. Say why this field matches the product's story, with the field's keyword. Example: "Pantry merges many saved recipes into one week, so every part of its code joins one river."
- **Paragraphs.** 0 to 2, each at most 2 sentences and 220 characters. Each does a job the picture cannot: how it works, what stays private, what runs on its own, or proof.
- **Parts list.** `parts: true` prints the parts' plain names in tree order. Keep it when the field prints no names, as a river or a symbols fill does.
- **Plain names.** Name every part in `names`, not only the flagged ones, in lowercase, and never with the product's own name; say what each does for a person: "server", "sign-in", "the plan". Never the vendor, the folder or the code name. Give parts that share a scanned name a name each. A product or tool the user uses today, like Claude Code or Cursor, may appear. A vendor the user never touches, like a database, may not.
- **The record line is the engine's.** Render writes the name, commit and date at the bottom or up the left edge. Never type a commit, a date or a count.

Follow [plain-language-rules.md](plain-language-rules.md).

## Spec fields

**Tile poster.** Compose fills everything but the words, the drawing and, if it guessed badly, the passage.

| Field | What it is |
|---|---|
| `headline` | A list of one or two lines, at most 8 words together |
| `ground`, `palette` | `paper`, `straw` or `pink`; then 4 or more of `pine`, `abyss`, `pink`, `crimson`, `lilac`, `straw`, `cobalt`, `bone`, `mint`, `paper` |
| `seed` | Optional whole number. Another seed gives another arrangement of the same tiles |
| region `unit`, `data` | What one tile is, and the data file beside the spec. Compose writes both. Change the unit with `--keep --unit <unit>` |
| region `object` | `note`, then `layers` of `{ as, path, clip? }`, or `mask` rows of `T`, `#` and `.` with `columns`. Optional `columns` from 9 to 54 and `dissolve` from 0 to 4 |
| region `passage` | `file` and `from`, its first words. Optional `swell`, 0 to 12, is how far from the seam punctuation turns into solid shapes. Optional `open`, 0 to 1, is the share of words that lose their black |
| `figure.texts` | Exactly one `caption`, starting `{count} files` or the unit in use |
| `source` | Optional credit for someone else's project: `package`, `registry`, `version`, `licence`, `credit`. It is not printed |

**Other frames.**

`compose` fills `version`, `facts`, `product`, `frame`, and `theme` (`light` or `dark`), or `ground` on a cover or plate.

| Field | What it is |
|---|---|
| `product.name` | The customer-facing name, capitalised as the product's docs write it. `product-name` warns while it is the folder name; keep it if the docs write it that way |
| `product.commit` | The short hash. `compose --repo` fills it, and the record line needs it |
| `headline` | At most 72 characters |
| region `plate` | Plate frame only (`kind: "plate"`): `topo` or `blueprint`. Exactly one per figure; takes optional `accent`, `names`, `split`, `minShare`, `maxParts`, `seed` |
| region `field` | `shape`, `seismic`, `orbit`, `wave`, `terrain`, `river`, `radial`, `sphere`, `scatter`, `shatter`, `glyph`, `bleed`, `slabs`, `spiral` or `contour`. One field per figure |
| region `fits` | Field posters only: why this field matches the story, with its keyword, at most 160 characters (refused on plates) |
| region `accent` | The accent part's id from `vyo parts` |
| region `names` | Part id to plain name, at most 24 characters each |
| region `sentence` | Wave only, at most 40 characters, set in every 5th row |
| region `shape` | Shape only: `{ like }`, one of 22 ready silhouettes from `vyo shapes`; `{ ops, rotate?, fit? }`, one you draw; or `{ mask, fit? }`, one traced from a PNG (see "Draw the shape") |
| region `style`, `echo` | Shape only: `relief` (default), `rings` or `symbols`; `echo` 0 to 12 faded outlines, rings only |
| region `bevel`, `strata` | Relief only, optional: how rounded the form is, and which way its layers run. A cover's `strata` is `"outline"` (the default), `"down"` or `"diagonal"` |
| `ground`, `layout`, `format`, `series` | Cover and plate: `ground` prefers the 5 primary gallery palettes (`obsidian`, `carbon`, `abyss`, `graphite`, `bone`) and also supports 9 legacy grounds (`navy`, `charcoal`, `forest`, `paper`, `cobalt`, `xerox`, `riso`, `blood`, `acid`); `layout` is `classic`, `editorial`, `blueprint` or `macro`; `format` is `poster` (default, 840×1190), `square` (960×960) or `og` (1280×640); `series` like `"02/04"` prints in the header tag for a numbered set |
| `finish`, `look`, `crop` | Cover only: `finish` is `type` (default), `studio`, `halftone`, or `wireframe`; `look` is `living` (default), `xerox` or `spin`; `crop` is `center` (default), `bleed-right` or `macro` |
| region `solid`, `turn` | Cover only, optional: `solid` `{ kind?: "dome" \| "extrude" \| "revolve", bevel?, depth?, tilt?, groove? }`, `turn` `{ yaw?, pitch?, lean? }` |
| region `split` | Shape and plate, optional: 1 to 4 part ids whose folders (or files when they have no folders) become parts, for a part that is most of the code |
| region `seed` | Generated fields and plates: whole number 0 to 2147483647. 0 keeps a field's own form. Compose writes a non-zero seed |
| region `letter` | Glyph only: one character, A–Z or 0–9. Compose uses the first character of the repo name |
| region `symbols` | `scatter` to `contour`, plus `seismic` and `orbit`: `true` draws the form in shaded `- : = + #` with gaps, instead of part names |
| `figure.texts` | Loose/signal: exactly one `label` and `headline`, one `legend`, 0 to 2 `paragraph`, 0 or 1 `list`, 0 or 1 `rule` (signal adds `meta`, `display`, `mark`). Cover and plate: exactly one `legend` with no coordinates |
| `motion` | Optional, for `--gif`: `{ kind: "nodes" \| "resolve" \| "wipe", frames: 8 to 36, fps: 6 to 24 }` on posters; `{ kind: "turn" }` (living/spin) or `{ kind: "copier" }` (xerox) on covers; `{ kind: "pulse" }` (topo) or `{ kind: "signal" }` (blueprint) on plates |
| `record` | Loose/signal only, optional: `bottom` or `left`, to force the record line's side |

A loose, signal, cover, or plate spec has no `notes`, `notBuilt`, `hot` or `figure.fits`. [examples.md](examples.md) has specs in full. The package's `tools/README.md` lists every check.

## Signal frame

Charcoal or cream, one signal colour (lime `#C8FF00` unless the spec's `accent` says otherwise), a bundled Inter Display Black (`900`) grotesque headline with wide halo knockout, metadata as drawing material. `compose --frame signal`, with a drawn shape (`--style`) or a generated/architectural field (`seismic`, `orbit`, `slabs`, etc.). Two looks it was made for: charcoal with `"accent": "#FF5A1F"` and a `symbols` shape; and the brutalist sheet, paper with lime, a `slabs` or `seismic` field posed with a `seed`, a `meta` line, the stepped list and marks. Its `list` is a stepped list of bold capitals; set `size` up to 44 for the brutalist sheet. Extra roles: `meta` (one archival line, at most 80 characters, no sequential "01/02/03" markers), `display` (a huge word, at most 8 characters), and `mark` (a block of the signal colour laid over type like a highlighter: no text, needs `x`, `y`, `w` and `h`, at most 3). Around a shape the engine places the words, so sketch first, read where it put each block on the `texts:` line, and lay the marks over those boxes; a mark never moves a block. On cream the accent part's rows are highlighted the same way, so the legend says "highlighted". Keep a quiet zone: not every area should hold type.

## Motion & series

`motion` on the spec, then `npx vyo render <spec> --gif`, writes a GIF and an MP4 beside the PNG.
- **Plates:** `pulse` (breathing wave on `topo`) and `signal` (travelling signal pulses along import traces on `blueprint`) run 48-frame loops at 24 fps.
- **Covers:** `turn` swings `living` for 7 seconds (168 frames @ 24fps -> 12fps GIF) or rotates `spin` a full 360° (96 frames @ 12fps); `copier` pulses a `xerox` cover through photocopier generation grain and micro-jitter (32 frames @ 10fps).
- **Posters:** `nodes` travels dots along hairline `routes`, `resolve` fades rows in from the top, `wipe` grows `mark`s.

Motion reveals the structure; the still must work on its own, and the `still` check holds it to that.

To build a side-by-side contact sheet of 2–4 plates or covers (e.g., multiple repos, or four art directions of one repo):

```bash
npx vyo series spec1.json spec2.json spec3.json spec4.json --out vyo/series [--gif]
```

Worked posters and GIFs are in `examples/posters/` in the vyo repository, not in the npm package (listed at the end of [examples.md](examples.md)).

## Where output goes

Render writes `<name>-poster.html`, `.png`, `-thumb.png` and `.pdf` beside the spec or into `--out <dir>`. Keep every file in `<repo>/vyo/`, and suggest adding it to `.gitignore`. `recent-shapes.json` there is compose's log of the generated fields it picked, so the next pick differs.

## Reply in chat

1. One sentence on what the app does.
2. For a tile poster: the object and why it fits, what one tile is, and how many there are. For other styles: the art direction (plate kind / cover finish & look / field & style, layout, and ground) and the accent part, quoting the `fits` sentence (if present).
3. The caption or legend, quoted.
4. The absolute paths of the PNG and the PDF, plus the GIF and MP4 for animated exports.
5. Gaps: what the code has but a user cannot use yet, any part name you could not make plain, and a request for the real name if no doc gave one.

## Edge cases

- **Empty scan.** A tile poster needs source, so compose refuses. `compose --field` refuses with `no parts to draw`. Draw your own silhouette (below) and say the poster has no counts. With no docs either, make no poster. If the repo's code lives inside a hidden folder (such as `.cursor/`), `vyo scan` skips dot-folders; scan that subfolder directly instead.
- **Libraries, CLIs and non-web repos.** `vyo show` may report no web routes, tables or jobs; that is normal for a library, CLI, Go, Rust or Python package. `vyo parts` still lists every code area by lines of code, and field posters and covers draw from those parts.
- **One huge part on a cover.** A cover requires an accent part of at most 40% of the code (`cover-accent`). `compose --frame cover` splits large parts automatically; if a repo still has no product part at or under 40% (for example a single-file tool), make a poster (`--field shape` or a generated field) instead of a cover.
- **No git history.** Tile posters need none. On other posters the record line has no commit and `record` fails. Use the swiss frame, whose footer works without one.
- **No docs.** Keep the folder name, accept the `product-name` warning, and ask for the real name. Never invent one.
- **No screens.** Say "there is no user interface in this repository" and describe what the service does for its callers.
- **Not built yet.** The loose and signal frames have no place for it. List it in the reply, or use the swiss frame's `notBuilt` if the owner wants it on the poster.
- **Several apps.** Scan the root. Name the product, not a folder. Put the accent on the part the product is about.
- **`project-context.md`.** Its name, audience, story, frame preference, field preference, accent part, picture and not-built list win over what you inferred.

## Swiss frame

Use it when the owner asks for a masthead and footer, or the repo has no git history. `compose --field <f> --frame swiss` writes a masthead, headline and aside over the field, and a footer with the counts, 2 or 3 `notes` and `notBuilt`. The field still takes `fits`. The aside does the legend's job, unchecked. A shape does not draw here. [examples.md](examples.md) has `wave-swiss`.

## Draw your own silhouette

Use this only when the scan is empty, so there are no parts to cut a shape field into. A picture the owner asks for, like "draw it as a jar", is a shape field. This path is swiss only. Start with `compose --from <preset>` (`npx vyo presets` lists them), then reshape the geometry until `preset-copy` is gone. [examples.md](examples.md), under "Drawing your own silhouette", has the method, four presets and three invented figures.
