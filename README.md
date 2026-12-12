# vyo

Turn a codebase into a poster or an animated cover. Your coding agent reads the project and draws an object that explains it, like a pear for a recipe planner. Vyo fills the object with the names of the parts, sized by their share of the code.

<table align="center">
  <tr>
    <td align="center" valign="top"><a href="docs/posters/cover-pantry.gif"><img src="docs/posters/cover-pantry-web.png" width="200" alt="A cream cover headed by a small record and the line 'A week of dinners, planned in one go from the recipes you already cook.' A pear drawn as a lit volume in small type, banded top to bottom by parts of the code; the band for the plan is highlighted in orange near its base. 'Pantry' is set large at the foot."></a></td>
    <td align="center" valign="top"><a href="docs/posters/cover-hypher.gif"><img src="docs/posters/cover-hypher-web.png" width="200" alt="A navy cover with the line 'Switch agents without starting over: the work travels in a handoff note.' A paper plane in small type, a lit wing over a dim keel, cut in diagonal bands; the band for the handoff note glows orange across the wing. 'Hypher' is set large at the foot."></a></td>
    <td align="center" valign="top"><a href="docs/posters/cover-flask.gif"><img src="docs/posters/cover-flask-web.png" width="200" alt="A charcoal cover with the line 'A web app from one small file, grown only as far as you need it.' A round-bellied flask with a cap and a debossed label, drawn in small type and banded top to bottom; the request core settles in orange at its base. 'Flask' is set large at the foot."></a></td>
    <td align="center" valign="top"><a href="docs/posters/cover-express.gif"><img src="docs/posters/cover-express-web.png" width="200" alt="A forest-green cover with the line 'Fast, minimal web servers for Node: a router and little else.' A stopwatch in small type whose outer shell, the example apps, is orange all round, with the framework and the other parts banded inside it. 'Express' is set large at the foot."></a></td>
  </tr>
</table>

<p align="center">Four covers on one template. Each object turns slowly under a fixed lamp: click a cover for its loop. Every band is a part of the code, as big as its share of the lines, and the orange one is the part the product is about. Flask and Express are the open-source projects; Pantry is a recipe planner kept as a test fixture; Hypher hands work from one coding agent to the next.</p>

The same engine draws posters in other looks:

<table align="center">
  <tr>
    <td align="center" valign="top"><img src="docs/posters/rings-pantry-dark-web.png" width="280" alt="A dark poster headed 'A week of dinners, planned in one go.' A jar outline is filled with rings inside rings. Each ring is lines of small type naming one part of the code. The orange rings are the plan. Faint outlines echo the jar around it."></td>
    <td align="center" valign="top"><img src="docs/posters/relief-pantry-dark-web.png" width="280" alt="A dark poster headed 'A week of dinners, planned in one go.' A jar rendered as a lit, rounded volume in dense small type. Each layer is the name of one part of the code. The layer for the plan glows orange near the bottom."></td>
  </tr>
  <tr>
    <td align="center" valign="top"><img src="docs/posters/rings-hypher-dark-web.png" width="280" alt="A dark poster headed 'Switch agents without starting over.' A large paper-plane shape is filled with rings of small type, one ring per part of the code. The orange outer rings read 'handoff note'. The core is drawn in level lines."></td>
    <td align="center" valign="top"><img src="docs/posters/relief-hypher-dark-web.png" width="280" alt="A dark poster headed 'Switch agents without starting over.' A paper plane with lit, folded wings, drawn in dense small type. Each band is the name of one part of the code. A band named 'handoff note' glows orange across the wing."></td>
  </tr>
</table>

<p align="center">The same two products in two of the looks. Pantry is a recipe planner kept as a test fixture. Hypher is a tool for handing work from one coding agent to the next.</p>

## The looks

A shape poster has one `style`. You pick it, or your agent does. The shape is drawn from a few ops, or traced from a PNG.

- **relief**, the default, draws the outline as a lit, sculpted volume in dense small type. The object itself is the pull.
- **rings** sets the names along the outline, ring inside ring. It suits a fat, round object.
- **symbols** draws the outline in shaded clusters of `- : = + #`, like ASCII art.

The **cover** frame, at the top of this page, takes one of twelve ready objects (or one you draw), turns it in a seven-second loop, and puts the part the product is about on its outer shell in orange, on a navy, forest, charcoal or paper ground.

Any of them sits in the default frame shown here or in the high-contrast `signal` frame: a charcoal or paper ground, one signal colour, a grotesque headline, metadata and highlighter marks. vyo also generates fields when no one object fits the product, such as a wave, a terrain, a river, a coil or one giant letter, and `vyo render --gif` animates a poster.

## Install and make a poster

From the project you want to explain, run this once with Node.js 20 or later.

```bash
npx -y @litterthanlit/vyo init
```

This installs the instructions for Cursor or Claude Code. Add `--codex` to point Codex at them through `AGENTS.md`. To keep Vyo as a project dependency, install it with `npm install --save-dev @litterthanlit/vyo` and run `npx vyo init`.

Vyo tries Playwright’s Chromium, then Google Chrome. If neither launches, follow the install command Vyo prints. You can also set `VYO_CHROMIUM` to a browser executable. Animated exports require `ffmpeg` on your PATH.

Then say this to your agent:

> Explain this app as a poster. Draw it as a shape.

or, for a cover with its loop:

> Make a cover for this app.

The agent follows the skill and replies with the paths of a PNG and a PDF, and for a cover a GIF and MP4, in `vyo/` at the project root.

## How it works

1. `vyo scan` reads the code with no network and no model. Two scans of the same tree give the same file.
2. Your agent names each part in plain words and chooses the part the product is about. For a shape, it draws the silhouette from a few simple pieces.
3. `vyo sketch` shows the layout in a quick picture before the full render, so the agent can fix the shape first.
4. `vyo render` draws the poster to HTML, PNG and PDF.
5. Checks run on what was drawn. They reject jargon, file paths, placeholder text and text that collides with the picture, and each failure says what to change.

## What it reads

- Nothing leaves your machine. The scan makes no network calls and calls no model.
- Your code is never executed. The scan reads source files as text. The scanner uses `git` with hooks switched off to list tracked and unignored files. Compose reads the latest commit for the poster.
- The poster excludes dotfiles, hidden folders, tests, installed packages and build output at a project root. The scanner counts excluded source lines for its summary.

## Languages

JavaScript, TypeScript and Python get full detection: screens, requests and saved records. Go, Ruby, Rust, PHP, Java, Kotlin, Swift, C#, C and C++, Dart, Scala, Elixir, Lua and Zig are drawn by size.

## More

- [The skill folder](.cursor/skills/vyo/) holds `SKILL.md`, the plain-language rules and the examples.
- [tools/README.md](.cursor/skills/vyo/tools/README.md) lists every command, the spec, and every check.
- [Package README](.cursor/skills/vyo/README.md) is the page shown on npm.

## Licence

MIT. See [LICENSE](LICENSE). The bundled fonts, Commit Mono, Newsreader and Inter, are under the SIL Open Font License 1.1. See [fonts/LICENSE.md](.cursor/skills/vyo/fonts/LICENSE.md).
