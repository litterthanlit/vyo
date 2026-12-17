# Reproduce the animated posters

The [skill](../../.cursor/skills/vyo/SKILL.md) includes the four drawings and motion settings. Replay them with the matching scans from the repository root. Chromium renders the standalone HTML and stills. Add `--gif` for GIF and MP4 with ffmpeg.

```bash
skill=.cursor/skills/vyo
for name in redis git express hypher; do
  facts=docs/collage/$name-facts.json
  if [ "$name" = hypher ]; then facts=explorations/2026-11-07-abstract-fields/hypher-facts.json; fi
  node "$skill/tools/vyo.mjs" render "$skill/collage/$name.json" --facts "$facts" --out vyo
done
```

| Drawing | Source behavior | Visual interpretation |
|---|---|---|
| [Hypher](../../.cursor/skills/vyo/collage/hypher.json) | The saved scan includes `hypher-web/shared/handoffNote.ts`. | A folded note flies to the next agent. |
| [Redis](../../.cursor/skills/vyo/collage/redis.json) | [EXPIRE](https://github.com/redis/redis/blob/d64e92b/src/expire.c) gives a key a deadline. Sixty seconds is an example. | Teeth dissolve first. The replay starts a fresh example. |
| [Git](../../.cursor/skills/vyo/collage/git.json) | [A merge with two parents](https://github.com/git/git/blob/2b8f67c/builtin/merge.c) keeps both histories reachable. | Two links meet at a red joint. |
| [Express](../../.cursor/skills/vyo/collage/express.json) | [The route separation example](https://github.com/expressjs/express/blob/43fca52/examples/route-separation/index.js) routes /users and /posts to different handlers. | The pulse follows just the selected branch. |

The drawings and words are authored by the agent. The scan seeds the cutouts. The red shapes define where the action happens. Use a fresh scan and drawing when explaining a new project.
