# vyo

<p align="center"><img src="https://raw.githubusercontent.com/litterthanlit/vyo/main/docs/tiles/leaflet.webp" width="260" alt="A map pin. Its point is lines of source and its head is 83 coloured tiles. Headline: Puts a map on any website."> <img src="https://raw.githubusercontent.com/litterthanlit/vyo/main/docs/tiles/nodemailer.webp" width="260" alt="An envelope. Its flap is lines of source and its body is 33 coloured tiles. Headline: Sends email from your code."> <img src="https://raw.githubusercontent.com/litterthanlit/vyo/main/docs/tiles/passlib.webp" width="260" alt="A padlock. Its shackle is lines of source and its body is 65 coloured tiles. Headline: Scrambles passwords so nobody can read them."></p>

**Your agent reads the repo, then draws it as a poster.**

**Tile posters are the default.** Your agent finds what the project does and draws one plain object for it. Part of the object is the project's own source, one character to a cell. The rest is colour tiles, one per file. A bigger tile has more lines, a folder keeps its colours, and the caption gives the true count.

Five worked examples ship in [`tiles/`](tiles/README.md), with their sources and licences.

`vyo compose <facts.json> --repo .` now starts a tile poster. Before 0.6.0, it started an animated Collage. To get that now, run `vyo compose <facts.json> --frame luminous --style collage --repo .`. Every other style is reached by the same flags as before, and existing specs render as they did. After upgrading, run `vyo init` again to refresh the agent's instructions and add the worked examples.

## Other styles

**Animated Collage.** `vyo compose <facts.json> --frame luminous --style collage` starts an eight-second loop of moving cutouts. Choose `flight`, `dissolve`, `join` or `trace` in the spec, and add `--gif` to `vyo render` for MP4 and GIF with ffmpeg.

**Animated Contour.** `vyo compose <facts.json> --frame luminous --style contour` starts a loop of thin lines that draw the object face by face, with its red part last. To turn a Collage into a Contour, set `style` to `contour`, `palette` to `prism` and `motion` to `{"kind":"contour","seconds":8}`. Add `--palette crimson` or another core palette to compose for the still Contour.

- **Print styles (`--style`):** `obsidian` (7px dark luminous mosaic), `alabaster` (7px daylight museum screenprint), `optics` (continuous darkroom refraction with RGB fringe and 35mm grain), `riso` (3-plate multiply risograph on warm washi paper), and `contour` (24-level Marching Squares topographic iso-lines).
- **Curated palettes (`--palette`):** `crimson`, `pine`, `abyss` (dark grounds) and `vermilion`, `cobalt` (light grounds). `obsidian` and `optics` take the dark three, `alabaster` and `riso` print the light two, and the still `contour` takes all five.
- **One drawing, five mediums:** Author one soft-lit SVG once; vyo auto-detects polarity and renders natively across all five styles.
- **Automated checks:** `luminous-tonal`, `luminous-accent`, `luminous-sanctuary`, `luminous-copy` and `luminous-jargon` inspect every rendered sheet so flat clip-art, blown-out highlights, code jargon, file paths, placeholders, artwork colliding with typography, or copy running off the sheet fail with exact fix instructions.

Legacy frames (`plate`, `cover`, `loose`, `signal`, `swiss`) and `vyo series` remain fully supported.

## Install

Run these commands in the repository you want to explain:

```bash
npm install --save-dev @litterthanlit/vyo
npx vyo init
```

1. The first command adds the CLI and bundled fonts.
2. `npx vyo init` copies the skill into `.cursor/skills/vyo/` and `.claude/skills/vyo/`. When the repository already has one of those folders, it writes only that one. Pass `--cursor` or `--claude` to choose, `--codex` to also add a short block to `AGENTS.md` that points Codex at the skill, and `--dir <repo>` to install into another folder. Running it again overwrites the same files.

To try vyo without adding it to the project, run `npx -y @litterthanlit/vyo init` and have your agent run `npx -y @litterthanlit/vyo` wherever the skill says `npx vyo`.

## Make a poster

Say this to your agent:

> "Analyze this repo and explain what it does as a vyo poster."

Or pick a medium directly: *"Make a riso or contour poster for this codebase."*

The agent follows the skill, runs the commands below and writes the poster into `vyo/` at the repository root: HTML, a 2160×2700 PNG, a thumbnail, an SVG and a PDF.

```bash
npx vyo scan . --out vyo/<name>-facts.json
npx vyo compose vyo/<name>-facts.json --repo . --out vyo/<name>-poster.json
# draw the object and write the headline in vyo/<name>-poster.json, then
npx vyo sketch vyo/<name>-poster.json --strict
npx vyo render vyo/<name>-poster.json
```

To steer the story, copy `project-context.example.md` from the skill folder to `project-context.md` beside it and fill in the product's name, audience and focus.

## What it reads

- Nothing leaves your machine. `vyo scan` makes no network calls and calls no model.
- A tile poster prints lines of your source. Vyo picks a passage with nothing that looks like a password or a key, but look at the print before you share it.
- Your code is never executed. The scan reads source files as text. Vyo uses `git` to list files and read the latest commit, with the repository's hooks, signature programs and fetches switched off.
- Dotfiles such as `.env`, hidden folders, tests, `node_modules` and build output at a project root are skipped.

## Languages

JavaScript, TypeScript, Python and Agent Skills `.md` repositories get full structural detection (screens, requests, saved records and skill layouts). Go, Ruby, Rust, PHP, Java, Kotlin, Swift, C#, C and C++, Dart, Scala, Elixir, Lua and Zig are scanned and drawn by size and imports.

## Requirements

Node.js 20 or later (Playwright needs it), and Chromium for `render`, `check` and the luminous `sketch`. Sketching a tile poster needs no browser.

## Licence

MIT. The bundled fonts — Commit Mono, Newsreader and Inter (subset) — are under the SIL Open Font License 1.1. See `fonts/LICENSE.md`.
