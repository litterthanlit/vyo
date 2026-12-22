# vyo

<p align="center"><img src="https://raw.githubusercontent.com/litterthanlit/vyo/main/site/assets/img/hypher-loop.webp" width="380" alt="Hypher’s folded note flies away and reforms from thousands of colorful cutouts."></p>

**Your agent reads the repo, then draws it as a poster.**

**Animated Collage leads Vyo 0.5.0, and animated Contour is new.** Your agent traces one action in the source and draws an object that explains it. Vyo turns the drawing into moving cutouts with a fixed caption. Open the standalone HTML to play or pause it. PNG and PDF capture the complete object. Add `--gif` to `vyo render` for MP4 and GIF with ffmpeg.

Run `vyo init` again after upgrading to refresh the agent instructions and install four worked examples. Bare `vyo compose <facts.json>` starts an eight-second loop. Choose `flight`, `dissolve`, `join` or `trace` in the spec. Existing Collage specs without motion keep their original print layout. Raster and all five optical styles remain available with `--frame luminous --style <style>`.

**Contour moves too.** `vyo compose <facts.json> --frame luminous --style contour` starts a loop of thin lines that draw the object face by face, with its red part last. To turn a Collage into a Contour, set `style` to `contour`, `palette` to `prism` and `motion` to `{"kind":"contour","seconds":8}`. Add `--palette crimson` or another core palette to compose for the still Contour.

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

The agent follows the skill, runs `vyo scan`, `vyo compose --frame luminous`, `vyo sketch` and `vyo render`, and writes a 2× PNG, a thumbnail and a print-ready PDF into `vyo/` at the repository root.

To steer the story, copy `project-context.example.md` from the skill folder to `project-context.md` beside it and fill in the product's name, audience and focus.

## What it reads

- Nothing leaves your machine. `vyo scan` makes no network calls and calls no model.
- Your code is never executed. The scan reads source files as text. Vyo uses `git` to list files and read the latest commit, with the repository's hooks, signature programs and fetches switched off.
- Dotfiles such as `.env`, hidden folders, tests, `node_modules` and build output at a project root are skipped.

## Languages

JavaScript, TypeScript, Python and Agent Skills `.md` repositories get full structural detection (screens, requests, saved records and skill layouts). Go, Ruby, Rust, PHP, Java, Kotlin, Swift, C#, C and C++, Dart, Scala, Elixir, Lua and Zig are scanned and drawn by size and imports.

## Requirements

Node.js 20 or later (Playwright needs it), and Chromium for `render`, `sketch` (luminous) and `check`.

## Licence

MIT. The bundled fonts — Commit Mono, Newsreader and Inter (subset) — are under the SIL Open Font License 1.1. See `fonts/LICENSE.md`.
