# vyo

**Your agent reads the repo, then draws it as a poster.**

**Tile posters are the default.** Your agent finds what the project does and draws one plain object for it. Part of the object is the project's own source, one character to a cell. The rest is colour tiles, one per file. A bigger tile has more lines, a folder keeps its colours, and the caption gives the true count.

<table align="center">
  <tr>
    <td align="center" valign="top">
      <img src="docs/tiles/leaflet.webp" width="270" alt="A map pin. Its point is lines of source and its head is 83 coloured tiles. Headline: Puts a map on any website."><br>
      <sub><strong>Leaflet</strong> &middot; 83 files</sub>
    </td>
    <td align="center" valign="top">
      <img src="docs/tiles/nodemailer.webp" width="270" alt="An envelope. Its flap is lines of source and its body is 33 coloured tiles. Headline: Sends email from your code."><br>
      <sub><strong>Nodemailer</strong> &middot; 33 files</sub>
    </td>
    <td align="center" valign="top">
      <img src="docs/tiles/passlib.webp" width="270" alt="A padlock. Its shackle is lines of source and its body is 65 coloured tiles. Headline: Scrambles passwords so nobody can read them."><br>
      <sub><strong>Passlib</strong> &middot; 65 files</sub>
    </td>
  </tr>
</table>
<table align="center">
  <tr>
    <td align="center" valign="top">
      <img src="docs/tiles/tone.webp" width="270" alt="Two joined music notes, one of source and one of 185 coloured tiles. Headline: Plays music in the browser."><br>
      <sub><strong>Tone.js</strong> &middot; 185 files</sub>
    </td>
    <td align="center" valign="top">
      <img src="docs/tiles/express.webp" width="270" alt="A road that forks into two arrows, one lit with 114 coloured tiles. Headline: Sends every request to the right place."><br>
      <sub><strong>Express</strong> &middot; 114 named functions</sub>
    </td>
  </tr>
</table>

The five are worked examples: [each spec, its data and its licence](.cursor/skills/vyo/tiles/) ship with the skill.

`vyo compose <facts.json> --repo .` now starts a tile poster. Before 0.6.0, it started an animated Collage. To get that now, run `vyo compose <facts.json> --frame luminous --style collage --repo .`. Every other style is reached by the same flags as before, and existing specs render as they did. After upgrading, run `vyo init` again to refresh the agent's instructions and add the worked examples.

## Animated Collage and Contour

Your agent traces one action in the source and draws an object that explains it. Vyo turns the drawing into moving cutouts with a fixed caption. Open the standalone HTML to play or pause it. PNG and PDF capture the complete object. Add `--gif` to `vyo render` for MP4 and GIF with ffmpeg.

Compose with `--frame luminous --style collage`, then choose `flight`, `dissolve`, `join` or `trace` in the spec. Collage specs without motion keep the print layout.

**Contour moves too.** `vyo compose <facts.json> --frame luminous --style contour` starts a loop of thin lines that draw the object face by face, with its red part last. To turn a Collage into a Contour, set `style` to `contour`, `palette` to `prism` and `motion` to `{"kind":"contour","seconds":8}`. Add `--palette crimson` or another core palette to compose for the still Contour.

<table align="center">
  <tr>
    <td align="center" valign="top">
      <img src="site/assets/img/hypher-loop.webp" width="210" alt="Hypher’s folded note flies away and reforms from thousands of colorful cutouts."><br>
      <sub><strong>Hypher</strong> &middot; <code>collage &middot; flight</code></sub>
    </td>
    <td align="center" valign="top">
      <img src="site/assets/img/shader-lab-optics-960.webp" width="210" alt="Shader Lab optics poster: a swirling GLSL caustic glass vortex with a glowing crimson inner refraction ring over continuous darkroom strata."><br>
      <sub><strong>Shader Lab</strong> &middot; <code>optics &middot; crimson</code></sub>
    </td>
    <td align="center" valign="top">
      <img src="site/assets/img/anatomy-contour-960.webp" width="210" alt="Anatomy contour poster: an exploded isometric cutaway dial and glowing crimson escapement rendered in 24 elevation iso-lines on pitch black."><br>
      <sub><strong>Anatomy</strong> &middot; <code>contour &middot; crimson</code></sub>
    </td>
    <td align="center" valign="top">
      <img src="site/assets/img/vyo-riso-960.webp" width="210" alt="vyo riso poster: a translucent 3D glass prism splitting source files into a Klein-cobalt and charcoal 3-plate risograph overprint on warm washi paper."><br>
      <sub><strong>vyo</strong> &middot; <code>riso &middot; cobalt</code></sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="site/assets/img/hypher-contour-loop.webp" width="210" alt="A paper plane drawn in thin blue contour lines with a red fold. The lines sink away, then the wings draw back one after another and the red fold comes last."><br>
      <sub><strong>Hypher</strong> &middot; <code>contour &middot; prism</code></sub>
    </td>
    <td align="center" valign="top">
      <img src="site/assets/img/redis-contour-480.webp" width="210" alt="A key drawn in nested blue contour lines on black, with a red collar between its ring and its teeth."><br>
      <sub><strong>Redis</strong> &middot; <code>contour &middot; prism</code></sub>
    </td>
    <td align="center" valign="top">
      <img src="site/assets/img/git-contour-480.webp" width="210" alt="Two interlocked chain links drawn in blue contour lines on black, red where they cross."><br>
      <sub><strong>Git</strong> &middot; <code>contour &middot; prism</code></sub>
    </td>
    <td align="center" valign="top">
      <img src="site/assets/img/express-contour-480.webp" width="210" alt="A road that forks into two arrows, drawn in blue contour lines on black, with a red route running up the left branch."><br>
      <sub><strong>Express</strong> &middot; <code>contour &middot; prism</code></sub>
    </td>
  </tr>
</table>

[Reproduce the Hypher, Redis, Git and Express animations from their scans and drawings.](docs/collage/)

### One agent drawing → 5 print styles

Switch mediums without redrawing a single path. Every print below is rendered from the exact same 7.1 KB soft-lit Hypher SVG and real codebase scan (305 files · 47,116 lines · 531 imports):

<table align="center">
  <tr>
    <td align="center" valign="top">
      <img src="site/assets/img/hypher-obsidian-480.webp" width="160" alt="Hypher rendered in obsidian style: 7px luminous mosaic with HDR refraction on pitch black."><br>
      <sub><code>obsidian</code></sub>
    </td>
    <td align="center" valign="top">
      <img src="site/assets/img/hypher-alabaster-480.webp" width="160" alt="Hypher rendered in alabaster style: 7px daylight museum screenprint on archival paper."><br>
      <sub><code>alabaster</code></sub>
    </td>
    <td align="center" valign="top">
      <img src="site/assets/img/hypher-optics-480.webp" width="160" alt="Hypher rendered in optics style: continuous darkroom refraction with RGB fringe and 35mm film grain."><br>
      <sub><code>optics</code></sub>
    </td>
    <td align="center" valign="top">
      <img src="site/assets/img/hypher-riso-480.webp" width="160" alt="Hypher rendered in riso style: 3-plate multiply risograph overprint with drum slip and warm washi grain."><br>
      <sub><code>riso</code></sub>
    </td>
    <td align="center" valign="top">
      <img src="site/assets/img/hypher-contour-480.webp" width="160" alt="Hypher rendered in contour style: 24-level Marching Squares elevation iso-lines with glowing accent contours."><br>
      <sub><code>contour</code></sub>
    </td>
  </tr>
</table>

### How the drawing explains Express

In the [Express routing example](https://github.com/expressjs/express/blob/43fca52/examples/route-separation/index.js), a request for `/user/1` returns Tobi’s profile. The plug represents the request. The glowing socket marks the matching route, and the lit cable follows the reply. The other cables stay dark.

![The same Express drawing printed in Optics, Obsidian, Alabaster, Riso and Contour](docs/express/express-five-prints.png)

The [Optics spec](docs/express/express-optics.json) includes the drawing and source references for its labels. To reproduce the print with the saved scan, run `node .cursor/skills/vyo/tools/vyo.mjs render docs/express/express-optics.json` from the repository root.

## The other styles

**Luminous Prints (`--frame luminous`, optical styles)** pair one agent-authored soft-lit SVG metaphor with codebase-driven refraction, frameless typography, and zone-anchored plain-language micro-type across **5 optical print styles**:

- **`obsidian`** — deep pitch-black `7px` luminous optical mosaic (`120×170`) with HDR codebase strata refraction and glowing focal beads.
- **`alabaster`** — crisp daylight `7px` museum screenprint with automatic light/dark tonal translation on archival paper.
- **`optics`** — full-resolution continuous darkroom refraction with horizontal slice cuts, kinetic trails, cyan-paired chromatic dispersion, specular halation, and fine 35mm film grain.
- **`riso`** — 3-plate tactile risograph on warm archival washi paper (`#F6F3EB`) with codebase-driven plate misregistration, optical `multiply` overprint, and cotton-fiber ink grain.
- **`contour`** — 24-level Marching Squares topographic elevation iso-lines with glowing accent contours, codebase fault-line ticks, and cartographic label breaks.

There are **5 curated palettes (`--palette`)**: `crimson`, `pine`, and `abyss` on dark grounds; `vermilion` and `cobalt` on light grounds. `obsidian` and `optics` take the dark three, `alabaster` and `riso` print the light two, and the still `contour` takes all five. Author one SVG once — the engine auto-detects polarity and translates it across all five mediums without redrawing.

**Legacy frames remain supported:** Data-as-Art Vector Plates (`--frame plate`: `topo`, `blueprint`), Sculptural 3D Covers (`--frame cover`: `studio`, `halftone`, `wireframe`, `type`, plus `xerox`/`spin` looks and `vyo render --gif`), Editorial Shape & Field Posters (`--frame loose`, `--frame signal`, `--frame swiss`), and multi-poster contact sheets (`vyo series`).

## Install and make a poster

From the project you want to explain, run this once with Node.js 20 or later.

```bash
npx -y @litterthanlit/vyo init
```

The command installs the skill for Cursor and Claude. For Codex, run `npx -y @litterthanlit/vyo init --codex`. To use an existing Chrome or Chromium installation, set `VYO_CHROMIUM` to its executable path.

Then say this to your agent:

> "Analyze this repo and explain what it does as a vyo poster."

That gives you a tile poster. Or ask for a specific print style:

> "Make a riso or contour poster for this codebase."

The agent follows the skill and writes the poster into `vyo/` at the project root: a PNG, a thumbnail, a standalone HTML file and a PDF. A tile poster is 2160×2700 and adds an SVG.

To run the steps yourself:

```bash
npx -y @litterthanlit/vyo scan . --out vyo/<name>-facts.json
npx -y @litterthanlit/vyo compose vyo/<name>-facts.json --repo . --out vyo/<name>-poster.json
# draw the object and write the headline in vyo/<name>-poster.json, then
npx -y @litterthanlit/vyo sketch vyo/<name>-poster.json --strict
npx -y @litterthanlit/vyo render vyo/<name>-poster.json
```

## How it works

1. **`vyo scan`** reads the codebase as text into `facts.json` (files, lines, and cross-area imports) with no network and no model. Two scans of the same tree give the exact same file.
2. **`vyo compose`** writes a scaffold spec. For a tile poster it reads the source once and saves, in a file beside the spec, one entry per tile and one passage of code. Your agent writes the headline and draws the object. For the other styles it scaffolds a spec for the `--frame` and `--style` you name.
3. **`vyo sketch`** draws a fast preview and runs the checks that need no browser, so the agent can look and fix before the full render.
4. **`vyo render`** writes the HTML, PNG, thumbnail and PDF in headless Chromium.
5. **Automated checks** measure the finished sheet. A tile poster fails if a tile is missing, doubled or overlapping, if two touching tiles share a colour, if type leaves its margins or meets the art, or if the headline runs past 8 words or uses a technical term. Any `✗` finding exits 1 and names the change to make.

## What it reads

- Nothing leaves your machine. The scan makes no network calls and calls no model.
- A tile poster prints lines of your source and names the project. The saved data file also lists file paths. Vyo picks a passage with nothing that looks like a password or a key, but look at the print before you share it.
- Your code is never executed. The scan reads source files as text. Vyo uses `git` to list files and read the latest commit, with the repository's hooks, signature programs and fetches switched off.
- The poster excludes dotfiles, hidden folders, tests, installed packages and build output at a project root. The scanner counts excluded source lines for its summary.

## Languages

JavaScript, TypeScript, Python and Agent Skills `.md` repositories get full structural detection (screens, requests, saved records, and skill layouts). Go, Ruby, Rust, PHP, Java, Kotlin, Swift, C#, C and C++, Dart, Scala, Elixir, Lua and Zig are scanned and drawn by size and imports.

## More

- [The skill folder](.cursor/skills/vyo/) holds `SKILL.md`, the plain-language rules and the examples.
- [tools/README.md](.cursor/skills/vyo/tools/README.md) lists every command, the spec, and every check.
- [Package README](.cursor/skills/vyo/README.md) is the page shown on npm.

## Licence

MIT. See [LICENSE](LICENSE). The bundled fonts, Commit Mono, Newsreader and Inter, are under the SIL Open Font License 1.1. See [fonts/LICENSE.md](.cursor/skills/vyo/fonts/LICENSE.md).
