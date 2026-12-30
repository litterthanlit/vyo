# Collage, strengthened

The same style as `site/assets/img/hypher-collage.webp`: cut fragments in electric blue on black, one burning fold, an ivory Newsreader name. The brief asks for the original made simpler and stronger, not redesigned.

```bash
node render.mjs hypher   # out/collage-hypher.png
node render.mjs redis    # out/collage-redis.png
node render.mjs hypher mid   # out/collage-hypher-mid.png; also raw, or any number from 0 to 1
python3 sheet.py         # out/collage-before-after.png, out/collage-grit.png
```

`subjects.mjs` holds the drawings, `collage.js` cuts and paints. The same scan always gives the same print.

**What the scan drives.** Each piece of the base layer is one source file, and a file with more lines gets a bigger piece. On Hypher the red fold is made of the 28 files in `hypher-web/shared`, where the handoff note lives. On Redis the red collar is the five files that expire, evict and free keys. The smaller patches and chips on top are seeded by the scan's hash and stand for nothing.

**How a face works.** A face is four corners with its own coordinates: `s` along it, `t` across it. When two corners meet, as at the glider's nose, every cut runs to that point. Each face has one colour ramp and a light level at each corner. `gather` says which sides attract small pieces. The two sides of a face are cut on the ruler; only the far end steps.

**Grit.** One dial, 0 to 1. `clean` is 0 and prints exactly the file above, `mid` is 0.32, `raw` is 1. `grit.js` pastes on top of the clean print, so the faces and their light stay.
- Scraps: overlapping sheets, strips and chips, many crossing the creases. Turning the dial up adds more of them and sets more square to the sheet, as in the original. Files with more imports in and out gather more scraps, so quiet files stay calm paper. The Redis scan has no imports, so there it is the file's length.
- Holes: notches along every outline, small on the leading edges and deep on the trailing ones (`edges` in `subjects.mjs`).
- Loose pieces: each one is a file taken off its face, and a longer file makes a bigger piece. Bigger ones hang near the edge, small ones carry. `keep` is the box they may not enter, where the words are.
- Hot colours: lime, magenta, yellow, white and scraps of the fold, thinning out with distance from it. The fold also glows.
- Above 0 the Redis bow is a true ring instead of eight straight sides.

**Motion, later.** Nothing here moves yet. The loose pieces are data too (`build().shed`, with their file), so shedding is a matter of moving them out in order. `cut()` returns every piece as data (`face`, `layer`, `rect` in face coordinates, colour, pattern) and `paint()` only draws that list, so an effect can change the list between frames.
- Flight: move a face's four corners and its pieces follow with the right perspective. To break up, delay each piece by `rect.s1`, so the far end lets go first and the nose last, and move it along its own `s`.
- Dissolve: raise `s` past 1 and shrink the piece, starting with `leaving` and then the highest `s1`. The Redis tooth shows the first moment.
- `paint()` clips pieces to their face. A piece in flight must skip that clip, as the `leaving` layer does.
- The black creases are drawn after a face, so fade them before its pieces separate.
